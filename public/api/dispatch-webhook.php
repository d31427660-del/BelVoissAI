<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
voxi_csrf_guard();

if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'POST') {
    header('Allow: POST');
    voxi_json(['error' => 'Method Not Allowed'], 405);
}

$body = voxi_read_json_body();
voxi_enforce_rate_limit('dispatch_webhook', 8, 60);

$isAdmin = voxi_verify_admin_request($VOXI_CONFIG, $body, false);
if (!$isAdmin) {
    voxi_json(['ok' => false, 'error' => 'Тестирование вебхуков и SMS-шлюзов доступно только администратору платформы'], 403);
}

$action = trim((string)($body['action'] ?? ''));
$webhookUrl = trim((string)($body['webhookUrl'] ?? ''));
$secretKey = trim((string)($body['secretKey'] ?? ''));
$sendFormat = (string)($body['sendFormat'] ?? 'json_standard');
$lead = isset($body['lead']) && is_array($body['lead']) ? $body['lead'] : [];
$isTest = !empty($body['isTest']);

if ($action === 'caller_notification') {
    $channel = trim((string)($body['channel'] ?? 'sms'));
    $provider = trim((string)($body['provider'] ?? 'sms_by'));
    $recipientRaw = trim((string)($body['recipient'] ?? ''));
    $recipientDigits = preg_replace('/\D+/', '', $recipientRaw) ?? '';
    $messageText = trim((string)($body['message'] ?? ''));
    $senderName = trim((string)($body['senderName'] ?? 'Voxi'));
    $apiKey = trim((string)($body['apiKey'] ?? ''));
    $apiLogin = trim((string)($body['apiLogin'] ?? ''));

    if ($recipientDigits === '' || strlen($recipientDigits) < 9 || $messageText === '') {
        voxi_json(['ok' => false, 'deliveryStatus' => 'failed', 'error' => 'Укажите корректный номер получателя (+375...) и текст сообщения'], 400);
    }

    // 1. SMS.by API v1 (строго по собственному API-токену клиента, без расхода токена платформы)
    if ($provider === 'sms_by') {
        $token = $apiKey;
        if ($token === '') {
            voxi_json(['ok' => false, 'deliveryStatus' => 'failed', 'error' => 'Укажите собственный API-токен SMS.by клиента (токен платформы для визиток не используется)'], 400);
        }
        $qs = http_build_query([
            'token' => $token,
            'message' => $messageText,
            'phone' => $recipientDigits,
        ]);
        $ch = curl_init("https://app.sms.by/api/v1/sendQuickSMS?{$qs}");
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT_MS => 6500]);
        $resp = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        unset($ch);
        $decoded = is_string($resp) ? json_decode($resp, true) : null;
        if ($code >= 200 && $code < 300 && empty($decoded['error'])) {
            voxi_json(['ok' => true, 'deliveryStatus' => 'sent', 'provider' => 'sms_by', 'channel' => 'sms', 'recipient' => $recipientRaw, 'providerResponse' => $decoded], 200);
        }
        voxi_json(['ok' => false, 'deliveryStatus' => 'failed', 'error' => (string)($decoded['error'] ?? "Ошибка SMS.by (HTTP {$code})")], 502);
    }

    // 2. RocketSMS.by API (строго по собственным учётным данным клиента)
    if ($provider === 'rocketsms') {
        $user = $apiLogin;
        $pass = $apiKey;
        if ($user === '' || $pass === '') {
            voxi_json(['ok' => false, 'deliveryStatus' => 'failed', 'error' => 'Укажите собственный логин и пароль/ключ RocketSMS.by клиента'], 400);
        }
        $postFields = http_build_query([
            'username' => $user,
            'password' => $pass,
            'phone' => $recipientDigits,
            'text' => $messageText,
            'sender' => $senderName,
        ]);
        $ch = curl_init('https://api.rocketsms.by/simple/send');
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT_MS => 6500,
            CURLOPT_POSTFIELDS => $postFields,
        ]);
        $resp = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        unset($ch);
        $decoded = is_string($resp) ? json_decode($resp, true) : null;
        if ($code >= 200 && $code < 300 && empty($decoded['error'])) {
            voxi_json(['ok' => true, 'deliveryStatus' => 'sent', 'provider' => 'rocketsms', 'channel' => 'sms', 'recipient' => $recipientRaw, 'providerResponse' => $decoded], 200);
        }
        voxi_json(['ok' => false, 'deliveryStatus' => 'failed', 'error' => (string)($decoded['error'] ?? "Ошибка RocketSMS (HTTP {$code})")], 502);
    }

    voxi_json(['ok' => false, 'deliveryStatus' => 'failed', 'error' => 'Поддерживаются только SMS.by и RocketSMS.by по собственным ключам клиента'], 400);
}

if ($webhookUrl === '' || !preg_match('/^https?:\/\//i', $webhookUrl)) {
    voxi_json(['error' => 'Укажите корректный URL-адрес обработчика (начинающийся с https:// или http://)'], 400);
}

$whSafe = voxi_resolve_safe_webhook($webhookUrl);
if ($whSafe['error'] !== null) {
    voxi_json(['error' => $whSafe['error']], 400);
}

$clientName = (string)($lead['clientName'] ?? 'Тестовый клиент');
$phone = (string)($lead['phone'] ?? '+375 (29) 682-14-99');
$service = (string)($lead['service'] ?? 'Консультация и запись на обслуживание');
$preferredDate = (string)($lead['preferredDate'] ?? 'Сегодня в 18:30');
$summary = (string)($lead['summary'] ?? 'Клиент обратился за консультацией по услугам, зафиксировано удобное время.');
$dealValueByn = (float)($lead['dealValueByn'] ?? 120);

if ($sendFormat === 'bitrix24') {
    $outboundPayload = [
        'fields' => [
            'TITLE' => "Звонок Voxi.by: {$clientName} ({$service})",
            'NAME' => $clientName,
            'PHONE' => [['VALUE' => $phone, 'VALUE_TYPE' => 'WORK']],
            'COMMENTS' => "Услуга: {$service}\nЖелаемое время: {$preferredDate}\n{$summary}",
            'OPPORTUNITY' => $dealValueByn,
            'CURRENCY_ID' => 'BYN',
            'SOURCE_ID' => 'CALL',
        ],
    ];
} elseif ($sendFormat === 'amocrm') {
    $outboundPayload = [[
        'name' => "Заявка со звонка: {$clientName} — {$service}",
        'price' => $dealValueByn,
        'custom_fields_values' => [
            ['field_name' => 'Телефон', 'values' => [['value' => $phone]]],
            ['field_name' => 'Услуга', 'values' => [['value' => $service]]],
            ['field_name' => 'Примечание', 'values' => [['value' => "{$summary} (Желаемое время: {$preferredDate})"]]],
        ],
    ]];
} else {
    $outboundPayload = [
        'event' => $isTest ? 'test.ping' : 'call.completed',
        'timestamp' => (string)($lead['timestamp'] ?? date('c')),
        'isTest' => $isTest,
        'caller' => ['name' => $clientName, 'phone' => $phone],
        'lead' => [
            'service' => $service,
            'preferredDate' => $preferredDate,
            'dealValueByn' => $dealValueByn,
            'urgency' => (string)($lead['urgency'] ?? 'normal'),
        ],
        'summary' => $summary,
        'transcript' => $lead['transcript'] ?? [],
        'source' => 'Voxi.by Telephony Bot',
    ];
}

$headers = [
    'Content-Type: application/json',
    'User-Agent: Voxi-Webhook-Dispatcher/1.0',
];
if ($secretKey !== '') {
    $headers[] = "X-Voxi-Secret: {$secretKey}";
}

$ch = curl_init($webhookUrl);
$whOpts = [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_FOLLOWLOCATION => false,
    CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
    CURLOPT_TIMEOUT_MS => 6500,
    CURLOPT_HTTPHEADER => $headers,
    CURLOPT_POSTFIELDS => json_encode($outboundPayload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
];
if (!empty($whSafe['resolve'])) {
    $whOpts[CURLOPT_RESOLVE] = $whSafe['resolve'];
}
curl_setopt_array($ch, $whOpts);

$respText = curl_exec($ch);
$curlErr = curl_error($ch);
$httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
unset($ch);

if ($respText === false) {
    voxi_json([
        'ok' => false,
        'error' => $curlErr !== '' ? $curlErr : 'Сетевая ошибка при отправке вебхука',
    ], 200);
}

voxi_json([
    'ok' => $httpCode >= 200 && $httpCode < 300,
    'status' => $httpCode,
    'statusText' => $httpCode >= 200 && $httpCode < 300 ? 'OK' : "HTTP {$httpCode}",
    'responseText' => mb_substr((string)$respText, 0, 300),
], 200);
