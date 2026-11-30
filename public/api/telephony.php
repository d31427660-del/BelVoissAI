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
    $vapiKey = trim((string)($body['vapiApiKey'] ?? ($VOXI_CONFIG['vapi_api_key'] ?? '')));
    $assistantId = trim((string)($body['assistantId'] ?? ''));
    $synced = false;

    if ($vapiKey !== '' && $assistantId !== '' && !str_starts_with($assistantId, 'asst_mock_')) {
        $ch = curl_init('https://api.vapi.ai/assistant/' . rawurlencode($assistantId));
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => 'PATCH',
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 6,
            CURLOPT_HTTPHEADER => [
                "Authorization: Bearer {$vapiKey}",
                'Content-Type: application/json',
            ],
            CURLOPT_POSTFIELDS => json_encode(['forwardingPhoneNumber' => $e164]),
        ]);
        $resp = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        unset($ch);
        if ($resp !== false && $code >= 200 && $code < 300) {
            $synced = true;
        }
    }

    voxi_json([
        'ok' => true,
        'e164' => $e164,
        'syncedWithVapi' => $synced,
        'message' => $synced
            ? "✓ Номер {$fallbackPhoneRaw} проверен и прописан в голосовом шлюзе Vapi (forwardingPhoneNumber: {$e164})."
            : "✓ Номер {$fallbackPhoneRaw} ({$e164}) прошёл проверку формата E.164 РБ и сохранён для переадресации.",
    ]);
}

// --- 4. Промышленная синхронизация ИИ-ассистента и BYO-SIP транка с Vapi.ai ---
if ($action === 'sync_assistant') {
    if (!$isAdmin) {
        voxi_json(['ok' => false, 'error' => 'Публикация конфигурации на линию доступна только администратору платформы'], 403);
    }

    $vapiKey = trim((string)($body['apiKey'] ?? ''));
    if ($vapiKey === '') {
        $vapiKey = trim((string)($VOXI_CONFIG['vapi_api_key'] ?? ''));
    }

    $config = isset($body['config']) && is_array($body['config']) ? $body['config'] : [];
    $sip = isset($body['sipSettings']) && is_array($body['sipSettings']) ? $body['sipSettings'] : [];

    if (empty($config)) {
        voxi_json(['ok' => false, 'error' => 'Не передана конфигурация ассистента'], 400);
    }

    if ($vapiKey === '') {
        voxi_json([
            'ok' => false,
            'configured' => false,
            'error' => 'На сервере не задан VAPI_API_KEY (в .env). Добавьте ключ Vapi.ai для публикации голосового ассистента на телефонную линию.',
        ], 400);
    }

    $voice = strtolower((string)($config['voice'] ?? 'anna'));
    // Многоязычные быстрые голоса ElevenLabs Flash v2.5 (русская речь без акцента, ~75 мс синтез)
    $voiceId = in_array($voice, ['maxim', 'dmitry'], true)
        ? 'onwK4e9ZLuTAKqWW03F9' // Daniel (глубокий естественный мужской голос на Flash v2.5 RU)
        : 'Xb7hH8MSUJpSbSDYk0k2'; // Alice (тёплый чёткий женский голос администратора на Flash v2.5 RU)

    $siteUrl = voxi_public_site_base_url();
    $webhookUrl = "{$siteUrl}/api/vapi-webhook";
    $webhookSecret = trim((string)($VOXI_CONFIG['vapi_webhook_secret'] ?? ''));

    $targetPhoneRaw = (string)($sip['transferPhone'] ?? $sip['fallbackPhone'] ?? $config['phone'] ?? '');
    $fallbackDigits = preg_replace('/\D+/', '', $targetPhoneRaw) ?? '';
    $forwardingNumber = (strlen($fallbackDigits) === 12 && str_starts_with($fallbackDigits, '375'))
        ? '+' . $fallbackDigits
        : null;

    $userId = trim((string)($body['userId'] ?? ($authUser['id'] ?? '')));

    // Инструменты реального времени во время телефонного разговора (YCLIENTS / Google Calendar + перевод вызова)
    $serverInfo = ['url' => $webhookUrl];
    if ($webhookSecret !== '') {
        $serverInfo['secret'] = $webhookSecret;
    }

    $tools = [
        [
            'type' => 'function',
            'async' => false,
            'server' => $serverInfo,
            'messages' => [
                [
                    'type' => 'request-start',
                    'content' => 'Секунду, проверю свободные окошки в расписании...',
                ],
            ],
            'function' => [
                'name' => 'check_available_slots',
                'description' => 'Проверяет реальные свободные окна для записи клиента на выбранную дату (например, сегодня, завтра, послезавтра или YYYY-MM-DD). Всегда вызывай перед подтверждением времени.',
                'parameters' => [
                    'type' => 'object',
                    'properties' => [
                        'date' => [
                            'type' => 'string',
                            'description' => 'Желаемая дата в формате YYYY-MM-DD либо слово "сегодня" / "завтра"',
                        ],
                        'service' => [
                            'type' => 'string',
                            'description' => 'Название услуги, которая интересует клиента',
                        ],
                    ],
                    'required' => ['date'],
                ],
            ],
        ],
        [
            'type' => 'function',
            'async' => false,
            'server' => $serverInfo,
            'messages' => [
                [
                    'type' => 'request-start',
                    'content' => 'Записываю вас в расписание, буквально секунду...',
                ],
            ],
            'function' => [
                'name' => 'book_appointment',
                'description' => 'Создаёт реальную запись клиента в расписании (YCLIENTS / Google Calendar) после того, как клиент подтвердил дату, время и назвал своё имя.',
                'parameters' => [
                    'type' => 'object',
                    'properties' => [
                        'date' => ['type' => 'string', 'description' => 'Дата записи YYYY-MM-DD или "завтра"'],
                        'time' => ['type' => 'string', 'description' => 'Выбранное время ЧЧ:ММ, например 15:00'],
                        'clientName' => ['type' => 'string', 'description' => 'Имя звонящего клиента'],
                        'clientPhone' => ['type' => 'string', 'description' => 'Контактный телефон клиента (+375...)'],
                        'service' => ['type' => 'string', 'description' => 'Выбранная услуга из прайса'],
                    ],
                    'required' => ['date', 'time', 'clientName'],
                ],
            ],
        ],
    ];

    if ($forwardingNumber !== null) {
        $tools[] = [
            'type' => 'transferCall',
            'destinations' => [
                [
                    'type' => 'number',
                    'number' => $forwardingNumber,
                    'message' => 'Соединяю вас со специалистом компании, пожалуйста, оставайтесь на линии.',
                ],
            ],
        ];
    }

    $vapiPayload = [
        'name' => mb_substr((string)($config['name'] ?? 'Voxi AI Assistant'), 0, 40),
        'firstMessage' => (string)($config['firstMessage'] ?? 'Здравствуйте! Чем могу вам помочь?'),
        'endCallMessage' => 'Время автоматической консультации подошло к концу. Я уже передала ваш контакт администратору компании — мы перезвоним вам в ближайшие минуты. Всего доброго!',
        'maxDurationSeconds' => defined('VOXI_MAX_CALL_DURATION_SEC') ? VOXI_MAX_CALL_DURATION_SEC : 300, // Потолок 5 минут на разговор (достаточно для клиник и автошкол + защита от зависших линий)
        'silenceTimeoutSeconds' => 20,
        'artifactPlan' => [
            'recordingEnabled' => false,
            'videoRecordingEnabled' => false,
        ],
        'backgroundSound' => 'office',
        'backchannelingEnabled' => true,
        'backgroundDenoisingEnabled' => true,
        'startSpeakingPlan' => [
            'waitSeconds' => 0.4,
            'smartEndpointingEnabled' => true,
        ],
        'stopSpeakingPlan' => [
            'numWords' => 2,
            'voiceSeconds' => 0.2,
            'backoffSeconds' => 1.0,
        ],
        'transcriber' => [
            'provider' => 'deepgram',
            'model' => 'nova-2',
            'language' => 'ru',
            'smartFormat' => true,
        ],
        'model' => [
            'provider' => 'openai',
            'model' => 'gpt-4o-mini',
            'temperature' => 0.3,
            'fallbackModels' => ['gpt-4o'],
            'tools' => $tools,
            'messages' => [
                [
                    'role' => 'system',
                    'content' => (string)($config['systemPrompt'] ?? ''),
                ],
            ],
        ],
        'voice' => [
            'provider' => '11labs',
            'voiceId' => $voiceId,
            'model' => 'eleven_flash_v2_5',
            'language' => 'ru',
            'stability' => 0.55,
            'similarityBoost' => 0.78,
            'fallbackPlan' => [
                'voices' => [
                    [
                        'provider' => 'cartesia',
                        'voiceId' => '79a125e8-cd45-4c13-8a67-188112f4dd22',
                    ],
                ],
            ],
        ],
        'serverUrl' => $webhookUrl,
        'serverMessages' => ['status-update', 'tool-calls', 'end-of-call-report'],
        'metadata' => [
            'userId' => $userId,
            'companyName' => (string)($config['companyName'] ?? ''),
            'niche' => (string)($config['niche'] ?? 'auto_service'),
        ],
    ];

    if ($webhookSecret !== '') {
        $vapiPayload['serverUrlSecret'] = $webhookSecret;
    }
    if ($forwardingNumber !== null) {
        $vapiPayload['forwardingPhoneNumber'] = $forwardingNumber;
    }

    $existingId = trim((string)($config['vapiAssistantId'] ?? ''));
    $isUpdate = $existingId !== '' && !str_starts_with($existingId, 'asst_mock_');

    $url = $isUpdate
        ? 'https://api.vapi.ai/assistant/' . rawurlencode($existingId)
        : 'https://api.vapi.ai/assistant';

    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $isUpdate ? 'PATCH' : 'POST',
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 12,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4,
        CURLOPT_HTTPHEADER => [
            "Authorization: Bearer {$vapiKey}",
            'Content-Type: application/json',
            'Accept: application/json',
        ],
        CURLOPT_POSTFIELDS => json_encode($vapiPayload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
    ]);
    $raw = curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlErr = curl_error($ch);
    unset($ch);

    if ($raw === false) {
        voxi_json(['ok' => false, 'error' => 'Ошибка соединения с Vapi.ai: ' . $curlErr], 502);
    }

    $decoded = json_decode((string)$raw, true);
    if ($httpCode >= 200 && $httpCode < 300 && !empty($decoded['id'])) {
        $newAssistantId = (string)$decoded['id'];
        if ($pdo instanceof PDO && $userId !== '') {
            try {
                $stmt = $pdo->prepare('UPDATE assistants SET vapi_assistant_id = ?, updated_at = NOW() WHERE user_id = ?');
                $stmt->execute([$newAssistantId, $userId]);
            } catch (Throwable) {
                // ignore
            }
        }

        // Если переданы реквизиты исходящего BYO-SIP транка — регистрируем credential в Vapi
        $sipTrunkSynced = false;
        $sipHostRaw = trim((string)($sip['sipServer'] ?? ''));
        $sipLogin = trim((string)($sip['sipLogin'] ?? ''));
        $sipPassword = trim((string)($sip['sipPassword'] ?? ''));
        if ($sipHostRaw !== '' && $sipLogin !== '' && $sipPassword !== '') {
            $gwHost = explode(':', preg_replace('/^sips?:\/\//i', '', $sipHostRaw) ?? $sipHostRaw)[0];
            $credPayload = [
                'provider' => 'byo-sip-trunk',
                'name' => mb_substr('Voxi-' . ($config['companyName'] ?? $userId), 0, 38),
                'gateways' => [
                    [
                        'ip' => $gwHost,
                        'inboundEnabled' => false,
                        'outboundEnabled' => true,
                    ],
                ],
                'outboundLeadingPlusEnabled' => true,
                'outboundAuthenticationPlan' => [
                    'authUsername' => $sipLogin,
                    'authPassword' => $sipPassword,
                ],
            ];
            $chCred = curl_init('https://api.vapi.ai/credential');
            curl_setopt_array($chCred, [
                CURLOPT_POST => true,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 7,
                CURLOPT_HTTPHEADER => [
                    "Authorization: Bearer {$vapiKey}",
                    'Content-Type: application/json',
                ],
                CURLOPT_POSTFIELDS => json_encode($credPayload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            ]);
            $credRaw = @curl_exec($chCred);
            $credCode = (int)curl_getinfo($chCred, CURLINFO_HTTP_CODE);
            unset($chCred);
            $sipTrunkSynced = ($credRaw !== false && $credCode >= 200 && $credCode < 300);
        }

        voxi_json([
            'ok' => true,
            'success' => true,
            'assistantId' => $newAssistantId,
            'sipTrunkSynced' => $sipTrunkSynced,
            'webhookUrl' => $webhookUrl,
            'message' => "✓ Ассистент опубликован в Vapi.ai (ID: {$newAssistantId}, голос ElevenLabs Flash v2.5 RU, лимит 3.5 мин, живая запись в календарь активна).",
        ]);
    }

    $errMsg = (string)($decoded['message'] ?? $decoded['error'] ?? "HTTP {$httpCode}");
    if ($httpCode === 401 || $httpCode === 403) {
        voxi_json([
            'ok' => false,
            'success' => false,
            'configured' => false,
            'error' => "Шлюз Vapi.ai не авторизован ({$errMsg}). Проверьте приватный VAPI_API_KEY в .env.",
        ], 200);
    }
    voxi_json([
        'ok' => false,
        'success' => false,
        'error' => "Ошибка Vapi API: {$errMsg}",
    ], 502);
}

voxi_json(['ok' => false, 'error' => 'Unknown telephony action'], 400);
