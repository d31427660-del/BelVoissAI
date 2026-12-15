<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
voxi_csrf_guard();

if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'POST') {
    header('Allow: POST');
    voxi_json(['error' => 'Method Not Allowed'], 405);
}

$body = voxi_read_json_body();

$isAdmin = voxi_verify_admin_request($VOXI_CONFIG, $body, false);
if (!$isAdmin) {
    if (!voxi_is_db_configured($VOXI_CONFIG)) {
        voxi_json(['ok' => false, 'error' => 'Сервис временно недоступен'], 503);
    }
    try {
        $pdo = voxi_get_pdo($VOXI_CONFIG);
        $authUser = voxi_find_authenticated_user($pdo);
    } catch (Throwable) {
        voxi_json(['ok' => false, 'error' => 'Сервис временно недоступен'], 503);
    }
    if (!$authUser) {
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация в личном кабинете'], 401);
    }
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

    // 1. SMS.by API v1
    if ($provider === 'sms_by') {
        $token = $apiKey !== '' ? $apiKey : (function_exists('voxi_env') ? voxi_env(['SMS_BY_TOKEN'], '') : (string)(getenv('SMS_BY_TOKEN') ?: ''));
        if ($token === '') {
            voxi_json(['ok' => false, 'deliveryStatus' => 'failed', 'error' => 'Не указан API-токен SMS.by'], 400);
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
            voxi_json(['ok' => true, 'deliveryStatus' => 'sent', 'provider' => 'sms_by', 'channel' => $channel, 'recipient' => $recipientRaw, 'providerResponse' => $decoded], 200);
        }
        voxi_json(['ok' => false, 'deliveryStatus' => 'failed', 'error' => (string)($decoded['error'] ?? "Ошибка SMS.by (HTTP {$code})")], 502);
    }

    // 2. RocketSMS.by API
    if ($provider === 'rocketsms') {
        $user = $apiLogin !== '' ? $apiLogin : (function_exists('voxi_env') ? voxi_env(['ROCKETSMS_USERNAME'], '') : (string)(getenv('ROCKETSMS_USERNAME') ?: ''));
        $pass = $apiKey !== '' ? $apiKey : (function_exists('voxi_env') ? voxi_env(['ROCKETSMS_PASSWORD'], '') : (string)(getenv('ROCKETSMS_PASSWORD') ?: ''));
        if ($user === '' || $pass === '') {
            voxi_json(['ok' => false, 'deliveryStatus' => 'failed', 'error' => 'Укажите логин и пароль/ключ RocketSMS.by'], 400);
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
            voxi_json(['ok' => true, 'deliveryStatus' => 'sent', 'provider' => 'rocketsms', 'channel' => $channel, 'recipient' => $recipientRaw, 'providerResponse' => $decoded], 200);
        }
        voxi_json(['ok' => false, 'deliveryStatus' => 'failed', 'error' => (string)($decoded['error'] ?? "Ошибка RocketSMS (HTTP {$code})")], 502);
    }

    // 3. Viber Business / Custom Webhook URL
    $viberUrl = $webhookUrl !== '' ? $webhookUrl : (function_exists('voxi_env') ? voxi_env(['VIBER_WEBHOOK_URL'], '') : (string)(getenv('VIBER_WEBHOOK_URL') ?: ''));
    if ($viberUrl === '' || !preg_match('/^https?:\/\//i', $viberUrl)) {
        voxi_json(['ok' => false, 'deliveryStatus' => 'failed', 'error' => 'Укажите Webhook URL для Viber Business / шлюза уведомлений'], 400);
    }
    $viberSafe = voxi_resolve_safe_webhook($viberUrl);
    if ($viberSafe['error'] !== null) {
        voxi_json(['ok' => false, 'deliveryStatus' => 'failed', 'error' => $viberSafe['error']], 400);
    }
    $headers = ['Content-Type: application/json'];
    if ($apiKey !== '') {
        $headers[] = "Authorization: Bearer {$apiKey}";
    }
    $ch = curl_init($viberUrl);
    $viberOpts = [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
        CURLOPT_TIMEOUT_MS => 6500,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_POSTFIELDS => json_encode([
            'channel' => $channel,
            'recipient' => $recipientRaw,
            'phone' => $recipientDigits,
            'senderName' => $senderName,
            'message' => $messageText,
            'source' => 'Voxi.by',
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
    ];
    if (!empty($viberSafe['resolve'])) {
        $viberOpts[CURLOPT_RESOLVE] = $viberSafe['resolve'];
    }
    curl_setopt_array($ch, $viberOpts);
    $resp = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    unset($ch);
    if ($resp !== false && $code >= 200 && $code < 300) {
        voxi_json(['ok' => true, 'deliveryStatus' => 'sent', 'provider' => $provider, 'channel' => $channel, 'recipient' => $recipientRaw], 200);
    }
    voxi_json(['ok' => false, 'deliveryStatus' => 'failed', 'error' => "Ошибка шлюза Viber/Webhook (HTTP {$code})"], 502);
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
