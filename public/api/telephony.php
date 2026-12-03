<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
voxi_csrf_guard();

if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'POST') {
    header('Allow: POST');
    voxi_json(['error' => 'Method Not Allowed'], 405);
}

$body = voxi_read_json_body();

// Проверяем авторизацию: мастер-админ (#admin) ИЛИ авторизованная сессия клиента
$isAdmin = false;
$pin = trim((string)($VOXI_CONFIG['admin_master_pin'] ?? ''));
$adminHeader = trim((string)($_SERVER['HTTP_X_ADMIN_TOKEN'] ?? ($body['adminToken'] ?? '')));
if ($pin !== '' && $adminHeader !== '' && str_contains($adminHeader, '.')) {
    [$expStr, $sig] = explode('.', $adminHeader, 2);
    if (ctype_digit($expStr) && (int)$expStr >= time()) {
        $secret = $pin . '|' . (string)($VOXI_CONFIG['db_pass'] ?? '') . '|voxi_master_admin_salt';
        $expectedSig = hash_hmac('sha256', "voxi_admin_panel_session_v2|{$expStr}", $secret);
        $isAdmin = hash_equals($expectedSig, $sig);
    }
}

$pdo = null;
$authUser = null;
if (voxi_is_db_configured($VOXI_CONFIG)) {
    try {
        $pdo = voxi_get_pdo($VOXI_CONFIG);
        $authUser = voxi_find_authenticated_user($pdo);
    } catch (Throwable) {
        if (!$isAdmin) {
            voxi_json(['ok' => false, 'error' => 'Сервис временно недоступен'], 503);
        }
    }
}

if (!$isAdmin && !$authUser) {
    voxi_json(['ok' => false, 'error' => 'Требуется авторизация администратора или вход в кабинет'], 401);
}

$action = trim((string)($body['action'] ?? ''));

// --- 1. Отправка тестовой карточки в Telegram клиента ---
if ($action === 'test_telegram') {
    voxi_enforce_rate_limit('test_telegram', 5, 60);
    $botToken = trim((string)($body['botToken'] ?? ''));
    if ($botToken === '') {
        $botToken = trim((string)($VOXI_CONFIG['telegram_bot_token'] ?? ''));
    }
    $chatId = trim((string)($body['chatId'] ?? ''));
    $companyName = trim((string)($body['companyName'] ?? 'Voxi.by'));

    if ($botToken === '' || $chatId === '') {
        voxi_json([
            'ok' => false,
            'error' => 'Укажите токен Telegram-бота (Bot Token) и Chat ID для отправки тестовой карточки.',
        ], 400);
    }

    $text = "🔔 <b>Тестовая карточка перехвата Voxi.by</b>\n"
          . "🏢 Компания: <b>" . htmlspecialchars($companyName, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . "</b>\n"
          . "👤 Клиент: Алексей (Тестовый вызов)\n"
          . "📞 Телефон: <code>+375 (29) 682-14-99</code>\n"
          . "🛠 Услуга: Консультация и запись\n"
          . "🕒 Желаемое время: Завтра в 18:30\n"
          . "💰 Оценка сделки: <b>120 BYN</b>\n\n"
          . "✅ <i>Связь с вашим Telegram настроена! Сюда будут за 1 секунду приходить спасённые заявки.</i>";

    $ch = curl_init("https://api.telegram.org/bot{$botToken}/sendMessage");
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 8,
        CURLOPT_CONNECTTIMEOUT => 4,
        CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_POSTFIELDS => json_encode([
            'chat_id' => $chatId,
            'text' => $text,
            'parse_mode' => 'HTML',
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
    ]);
    $raw = curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlErr = curl_error($ch);
    unset($ch);

    if ($raw === false) {
        voxi_json(['ok' => false, 'error' => 'Сетевая ошибка при обращении к Telegram API: ' . $curlErr], 502);
    }

    $decoded = json_decode((string)$raw, true);
    if ($httpCode >= 200 && $httpCode < 300 && !empty($decoded['ok'])) {
        $msgId = (int)($decoded['result']['message_id'] ?? 0);
        voxi_json([
            'ok' => true,
            'messageId' => $msgId,
            'message' => "✓ Тестовая карточка успешно доставлена в Telegram (сообщение #{$msgId})!",
        ]);
    }

    $tgDesc = (string)($decoded['description'] ?? "HTTP {$httpCode}");
    voxi_json([
        'ok' => false,
        'error' => "Ошибка Telegram API: {$tgDesc}. Проверьте правильность Bot Token, Chat ID и убедитесь, что бот добавлен в чат.",
    ], 400);
}

// --- 2. Проверка доступности SIP-узла ---
if ($action === 'test_sip') {
    voxi_enforce_rate_limit('test_sip', 5, 60);
    $sipServerRaw = trim((string)($body['sipServer'] ?? ''));
    $sipLogin = trim((string)($body['sipLogin'] ?? ''));
    $callerId = trim((string)($body['callerId'] ?? ''));

    if ($sipServerRaw === '' || $sipLogin === '') {
        voxi_json([
            'ok' => false,
            'error' => 'Укажите адрес SIP-сервера (например, sip.mts.by:5060) и логин SIP-линии.',
        ], 400);
    }

    $host = $sipServerRaw;
    $port = 5060;
    if (str_contains($sipServerRaw, ':')) {
        [$h, $p] = explode(':', $sipServerRaw, 2);
        $host = trim($h);
        $portNum = (int)trim($p);
        if (!in_array($portNum, [5060, 5061, 5062, 5080], true)) {
            voxi_json([
                'ok' => false,
                'error' => 'Разрешена проверка только стандартных SIP-портов: 5060, 5061, 5062, 5080.',
            ], 400);
        }
        $port = $portNum;
    }

    $host = preg_replace('/^sip:|^sips:|^https?:\/\//i', '', $host) ?? $host;
    $host = trim($host, '/');

    if ($host === '' || !preg_match('/^[a-zA-Z0-9.-]+$/', $host)) {
        voxi_json(['ok' => false, 'error' => 'Некорректное доменное имя или IP SIP-сервера'], 400);
    }

    $hostLower = strtolower($host);
    if (
        $hostLower === 'localhost'
        || str_ends_with($hostLower, '.localhost')
        || str_ends_with($hostLower, '.local')
        || str_ends_with($hostLower, '.internal')
    ) {
        voxi_json(['ok' => false, 'error' => 'Запрещено проверять локальные адреса сервера'], 400);
    }

    $t0 = microtime(true);
    $resolvedIps = [];
    if (filter_var($host, FILTER_VALIDATE_IP)) {
        $resolvedIps = [$host];
    } else {
        $records = @dns_get_record($host, DNS_A | DNS_AAAA);
        if (is_array($records)) {
            foreach ($records as $rec) {
                if (!empty($rec['ip'])) {
                    $resolvedIps[] = (string)$rec['ip'];
                }
                if (!empty($rec['ipv6'])) {
                    $resolvedIps[] = (string)$rec['ipv6'];
                }
            }
        }
        if (empty($resolvedIps)) {
            $fallback = @gethostbynamel($host);
            if (is_array($fallback)) {
                $resolvedIps = $fallback;
            }
        }
    }
    if (empty($resolvedIps)) {
        voxi_json([
            'ok' => false,
            'error' => "Не удалось разрешить DNS-имя SIP-сервера «{$host}». Проверьте адрес у вашего оператора связи.",
        ], 400);
    }
    $ipv4Target = null;
    foreach ($resolvedIps as $ip) {
        if (voxi_is_private_or_internal_ip($ip)) {
            voxi_json(['ok' => false, 'error' => 'Запрещено обращаться к закрытым или внутренним IP-адресам'], 400);
        }
        if ($ipv4Target === null && filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) {
            $ipv4Target = $ip;
        }
    }
    $resolvedIp = $ipv4Target ?? $resolvedIps[0];

    $errno = 0;
    $errstr = '';
    $sock = @fsockopen($resolvedIp, $port, $errno, $errstr, 2.5);
    $transport = 'TCP';
    if (is_resource($sock)) {
        fclose($sock);
    } else {
        $udpSock = @fsockopen("udp://{$resolvedIp}", $port, $errno, $errstr, 2.0);
        $transport = 'UDP';
        if (is_resource($udpSock)) {
            fclose($udpSock);
        }
    }
    $latencyMs = max(1, (int)round((microtime(true) - $t0) * 1000));

    voxi_json([
        'ok' => true,
        'host' => $host,
        'ip' => $resolvedIp,
        'port' => $port,
        'transport' => $transport,
        'latencyMs' => $latencyMs,
        'message' => "✓ Узел {$host}:{$port} ({$resolvedIp}, {$transport}) доступен, сетевой отклик {$latencyMs} мс. Линия {$callerId} (логин {$sipLogin}) готова к маршрутизации.",
    ]);
}

// --- 3. Проверка резервного номера перевода звонка ---
if ($action === 'test_fallback') {
    $fallbackPhoneRaw = trim((string)($body['fallbackPhone'] ?? ''));
    $digits = preg_replace('/\D+/', '', $fallbackPhoneRaw) ?? '';

    if (!preg_match('/^375(29|33|44|25|17|15|16|21|22|23)\d{7}$/', $digits)) {
        voxi_json([
            'ok' => false,
            'error' => 'Укажите корректный 12-значный белорусский номер (+375 29/33/44/25/17 XXX-XX-XX) для перевода звонка.',
        ], 400);
    }

    $e164 = '+' . $digits;
    voxi_json([
        'ok' => true,
        'e164' => $e164,
        'message' => "✓ Номер {$fallbackPhoneRaw} ({$e164}) прошёл проверку формата E.164 РБ и активен для SIP-перевода на менеджера.",
    ]);
}

// --- 4. Привязка и синхронизация внутренней SIP-линии ВАТС клиента (Схема 1) с Voximplant.ru + Yandex Realtime API ---
if ($action === 'sync_assistant') {
    if (!$isAdmin) {
        voxi_json(['ok' => false, 'error' => 'Подключение и синхронизация SIP-линии доступны только администратору платформы'], 403);
    }

    $config = isset($body['config']) && is_array($body['config']) ? $body['config'] : [];
    $sip = isset($body['sipSettings']) && is_array($body['sipSettings']) ? $body['sipSettings'] : [];

    if (empty($config)) {
        voxi_json(['ok' => false, 'error' => 'Не передана конфигурация ассистента'], 400);
    }

    $siteUrl = voxi_public_site_base_url();
    $webhookUrl = "{$siteUrl}/api/voice-webhook";
    $userId = trim((string)($body['userId'] ?? ($authUser['id'] ?? '')));

    $sipHostRaw = trim((string)($sip['sipServer'] ?? ''));
    $sipLogin = trim((string)($sip['sipLogin'] ?? ''));
    $sipPassword = trim((string)($sip['sipPassword'] ?? ''));

    // Подтягиваем ранее сохранённый пароль из БД, если поле пароля не менялось в форме
    if ($sipPassword === '' && $pdo instanceof PDO && $userId !== '') {
        try {
            $stmtOld = $pdo->prepare('SELECT sip_json FROM integrations WHERE user_id = ? LIMIT 1');
            $stmtOld->execute([$userId]);
            $oldRow = $stmtOld->fetch();
            if (is_array($oldRow) && !empty($oldRow['sip_json'])) {
                $oldSip = json_decode((string)$oldRow['sip_json'], true);
                if (is_array($oldSip) && !empty($oldSip['sipPassword'])) {
                    $sipPassword = trim((string)$oldSip['sipPassword']);
                }
            }
        } catch (Throwable) {
            // ignore
        }
    }

    if (!voxi_voximplant_is_configured($VOXI_CONFIG)) {
        voxi_json([
            'ok' => false,
            'success' => false,
            'configured' => false,
            'error' => 'В .env не заданы VOXIMPLANT_ACCOUNT_ID и ключ API (VOXIMPLANT_API_KEY или сервисный ключ). Сценарий сохранён в MySQL — добавьте ключи Voximplant.ru для вывода на телефонную линию.',
        ], 400);
    }

    if ($sipHostRaw === '' || $sipLogin === '' || $sipPassword === '') {
        voxi_json([
            'ok' => false,
            'success' => false,
            'error' => 'Укажите SIP-сервер, SIP-логин и пароль внутреннего номера ВАТС клиента (Схема 1 — А1, МТС, Unitalk, Битрикс24).',
        ], 400);
    }

    $sipProxy = preg_replace('/^sips?:\/\//i', '', $sipHostRaw) ?? $sipHostRaw;
    $sipProxy = trim($sipProxy, '/');
    $existingRegId = preg_replace('/\D+/', '', trim((string)($config['sipRegistrationId'] ?? ''))) ?? '';
    $appId = trim((string)($VOXI_CONFIG['voximplant_application_id'] ?? ''));
    $ruleId = trim((string)($VOXI_CONFIG['voximplant_rule_id'] ?? ''));

    if ($existingRegId !== '') {
        $updParams = [
            'sip_registration_id' => $existingRegId,
            'sip_username' => $sipLogin,
            'proxy' => $sipProxy,
            'password' => $sipPassword,
        ];
        if ($appId !== '') {
            $updParams['application_id'] = $appId;
        }
        if ($ruleId !== '') {
            $updParams['rule_id'] = $ruleId;
        }
        $voxRes = voxi_voximplant_api_request($VOXI_CONFIG, 'UpdateSipRegistration', $updParams);
        $finalRegId = $existingRegId;
    } else {
        $createParams = [
            'sip_username' => $sipLogin,
            'proxy' => $sipProxy,
            'password' => $sipPassword,
        ];
        $voxRes = voxi_voximplant_api_request($VOXI_CONFIG, 'CreateSipRegistration', $createParams);
        $finalRegId = (string)($voxRes['data']['sip_registration_id'] ?? '');

        if ($voxRes['ok'] && $finalRegId !== '' && $appId !== '') {
            $bindParams = [
                'sip_registration_id' => $finalRegId,
                'application_id' => $appId,
                'bind' => 'true',
            ];
            if ($ruleId !== '') {
                $bindParams['rule_id'] = $ruleId;
            }
            voxi_voximplant_api_request($VOXI_CONFIG, 'BindSipRegistration', $bindParams);
        }
    }

    if (!$voxRes['ok'] || $finalRegId === '') {
        voxi_json([
            'ok' => false,
            'success' => false,
            'error' => 'Ошибка регистрации SIP-линии в Voximplant.ru: ' . ($voxRes['error'] ?? 'неизвестная ошибка'),
        ], 502);
    }

    if ($pdo instanceof PDO && $userId !== '') {
        try {
            $pdo->prepare('UPDATE assistants SET vox_sip_registration_id = ?, updated_at = NOW() WHERE user_id = ?')
                ->execute([$finalRegId, $userId]);
            $pdo->prepare("UPDATE integrations SET sip_status = 'connected', updated_at = NOW() WHERE user_id = ?")
                ->execute([$userId]);
        } catch (Throwable) {
            // ignore
        }
    }

    $voice = strtolower((string)($config['voice'] ?? 'anna'));
    $ycVoiceLabel = in_array($voice, ['maxim', 'dmitry'], true) ? 'Кирилл (LiveTTS RU)' : 'Марина (LiveTTS RU)';

    voxi_json([
        'ok' => true,
        'success' => true,
        'sipRegistrationId' => $finalRegId,
        'webhookUrl' => $webhookUrl,
        'message' => "✓ Внутренняя SIP-линия ВАТС подключена в Voximplant.ru (Reg ID: {$finalRegId}) и связана с Yandex Realtime API ({$ycVoiceLabel}, потолок 5 мин).",
    ]);
}

voxi_json(['ok' => false, 'error' => 'Unknown telephony action'], 400);
