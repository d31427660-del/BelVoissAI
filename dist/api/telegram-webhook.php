<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

// Токен бота читается исключительно из защищённой серверной конфигурации (.env / config.php)
$botToken = trim((string)($VOXI_CONFIG['telegram_bot_token'] ?? ''));
$webhookSecret = trim((string)($VOXI_CONFIG['telegram_webhook_secret'] ?? ''));
$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));

/**
 * Проверка авторизации администратора для сервисных действий check / setup:
 * - строго POST (PIN/токен никогда не передаются в URL query string и не попадают в логи Apache);
 * - жёсткий rate-limit 5 попыток / мин (защита от перебора ADMIN_MASTER_PIN);
 * - поддержка X-Admin-Token (HMAC сессии админки), X-Admin-Pin или JSON body { pin / adminToken }.
 */
function voxi_require_telegram_admin_auth(array $cfg, string $method): void
{
    if ($method !== 'POST') {
        header('Allow: POST');
        voxi_json(['ok' => false, 'error' => 'Method Not Allowed: use POST with X-Admin-Token or JSON body'], 405);
    }
    voxi_enforce_rate_limit('admin_login', 5, 60);

    $masterPin = trim((string)($cfg['admin_master_pin'] ?? ''));
    if ($masterPin === '') {
        voxi_json(['ok' => false, 'error' => 'ADMIN_MASTER_PIN не настроен на сервере'], 503);
    }

    $body = voxi_read_json_body();

    // Токен сессии админки: "<exp>.<hmac>" (v2, 12 часов) — как в db.php / telephony.php / calendar.php
    $providedToken = trim((string)($_SERVER['HTTP_X_ADMIN_TOKEN'] ?? ($body['adminToken'] ?? '')));
    if ($providedToken !== '' && str_contains($providedToken, '.')) {
        [$expStr, $sig] = explode('.', $providedToken, 2);
        if (ctype_digit($expStr) && (int)$expStr >= time()) {
            $secret = $masterPin . '|' . (string)($cfg['db_pass'] ?? '') . '|voxi_master_admin_salt';
            $expectedSig = hash_hmac('sha256', "voxi_admin_panel_session_v2|{$expStr}", $secret);
            if (hash_equals($expectedSig, $sig)) {
                return;
            }
        }
    }

    $providedPin = trim((string)($_SERVER['HTTP_X_ADMIN_PIN'] ?? ($body['pin'] ?? '')));
    if ($providedPin !== '' && hash_equals($masterPin, $providedPin)) {
        return;
    }

    voxi_json(['ok' => false, 'error' => 'Неверный PIN-код или токен администратора'], 401);
}

// --- 1. Проверка статуса вебхука (только для администратора, POST + rate-limit) ---
if (isset($_GET['action']) && $_GET['action'] === 'check') {
    voxi_require_telegram_admin_auth($VOXI_CONFIG, $method);
    if ($botToken === '') {
        voxi_json(['ok' => false, 'error' => 'TELEGRAM_BOT_TOKEN не задан в .env'], 400);
    }
    $ch = curl_init("https://api.telegram.org/bot{$botToken}/getWebhookInfo");
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 10,
    ]);
    $rawRes = curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    unset($ch);
    $parsed = json_decode((string)$rawRes, true) ?: [];
    voxi_json([
        'ok' => true,
        'httpCode' => $httpCode,
        'webhookInfo' => $parsed['result'] ?? $parsed,
    ]);
}

// --- 2. Регистрация вебхука в Telegram (Setup, только POST + rate-limit) ---
if (isset($_GET['action']) && $_GET['action'] === 'setup') {
    voxi_require_telegram_admin_auth($VOXI_CONFIG, $method);
    if ($botToken === '') {
        voxi_json(['ok' => false, 'error' => 'TELEGRAM_BOT_TOKEN не задан в .env'], 503);
    }

    $siteUrl = rtrim((string)($VOXI_CONFIG['public_site_url'] ?? 'https://voxi.by'), '/');
    $webhookUrl = "{$siteUrl}/api/telegram-webhook.php";

    $postData = [
        'url' => $webhookUrl,
        'allowed_updates' => ['message', 'callback_query', 'my_chat_member'],
        'drop_pending_updates' => true,
    ];
    if ($webhookSecret !== '') {
        $postData['secret_token'] = $webhookSecret;
    }

    $ch = curl_init("https://api.telegram.org/bot{$botToken}/setWebhook");
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_POSTFIELDS => json_encode($postData),
    ]);
    $rawRes = curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    unset($ch);

    $parsed = json_decode((string)$rawRes, true) ?: [];
    voxi_json([
        'ok' => !empty($parsed['ok']),
        'webhookUrl' => $webhookUrl,
        'telegramResponse' => $parsed,
    ], $httpCode >= 200 && $httpCode < 300 ? 200 : 500);
}

// --- 2. Проверка метода входящего вебхука (Telegram всегда шлёт POST) ---
if ($method !== 'POST') {
    header('Allow: POST');
    voxi_json(['error' => 'Method Not Allowed. This endpoint receives Telegram Bot Webhooks.'], 405);
}

// Проверка секретного токена вебхука Telegram, если он настроен
if ($webhookSecret !== '') {
    $incomingSecret = (string)($_SERVER['HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN'] ?? '');
    if ($incomingSecret === '' || !hash_equals($webhookSecret, $incomingSecret)) {
        voxi_json(['error' => 'Unauthorized telegram webhook secret'], 401);
    }
}

if ($botToken === '') {
    // Тихо отвечаем 200, чтобы Telegram не спамил ретраями
    voxi_json(['ok' => false, 'error' => 'TELEGRAM_BOT_TOKEN not configured'], 200);
}

$update = voxi_read_json_body();
if (!is_array($update) || empty($update)) {
    voxi_json(['ok' => true, 'ignored' => 'empty_payload'], 200);
}

// Функция быстрой отправки сообщения в Telegram
function voxi_tg_reply(string $botToken, string|int $chatId, string $htmlText, ?array $replyMarkup = null): void
{
    $payload = [
        'chat_id' => $chatId,
        'text' => $htmlText,
        'parse_mode' => 'HTML',
        'disable_web_page_preview' => false,
    ];
    if ($replyMarkup !== null) {
        $payload['reply_markup'] = $replyMarkup;
    }

    $ch = curl_init("https://api.telegram.org/bot{$botToken}/sendMessage");
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 8,
        CURLOPT_CONNECTTIMEOUT => 4,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
    ]);
    $res = curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    unset($ch);

    if ($httpCode !== 200) {
        error_log("[voxi_tg] sendMessage failed (HTTP {$httpCode}): err={$err} res={$res}");
    }
}

$sampleLeadText = "🔔 <b>Пример карточки лида со звонка Voxi.by</b>\n\n"
    . "🏢 Компания: <b>Автошкола «Драйв-Минск»</b>\n"
    . "👤 Клиент: <b>Алексей Смирнов</b>\n"
    . "📱 Телефон: <code>+375 (29) 682-14-99</code>\n"
    . "🛠 Запрос: <b>Категория «B» (вечерняя группа)</b>\n"
    . "🕒 Запись в календарь: <b>Среда, 18:30 (ул. Тимирязева, 65)</b>\n"
    . "⏱ Длительность звонка: <b>1 мин 25 сек</b> (1.42 мин × 0.65 BYN/мин = 0.92 BYN)\n"
    . "💰 Оценка сделки: <b>1 250 BYN</b>\n\n"
    . "📝 <b>Резюме диалога от нейросети:</b>\n"
    . "<i>Клиент уточнил условия рассрочки на 3 этапа и график вождения. Слот в онлайн-календаре забронирован на среду в 18:30. Клиенту автоматически отправлена SMS-визитка с картой проезда.</i>\n\n"
    . "✅ <i>Связь с Telegram работает стабильно!</i>";

// Обработка нажатия inline-кнопки (callback_query приходит без $update['message'])
$callbackQuery = $update['callback_query'] ?? null;
if (is_array($callbackQuery)) {
    $cbId = (string)($callbackQuery['id'] ?? '');
    $cbData = (string)($callbackQuery['data'] ?? '');
    $cbChatId = $callbackQuery['message']['chat']['id'] ?? null;

    if ($cbId !== '') {
        $chCb = curl_init("https://api.telegram.org/bot{$botToken}/answerCallbackQuery");
        curl_setopt_array($chCb, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 4,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
            CURLOPT_POSTFIELDS => json_encode(['callback_query_id' => $cbId], JSON_UNESCAPED_UNICODE),
        ]);
        @curl_exec($chCb);
        unset($chCb);
    }

    if ($cbData === 'sample_lead' && $cbChatId !== null) {
        voxi_tg_reply($botToken, $cbChatId, $sampleLeadText);
    }
    voxi_json(['ok' => true], 200);
}

$message = $update['message'] ?? null;
if (!is_array($message) || empty($message['chat'])) {
    // Статусы участников и прочие события — подтверждаем 200 OK
    voxi_json(['ok' => true], 200);
}

$chat = $message['chat'];
$chatId = $chat['id'] ?? null;
$chatType = (string)($chat['type'] ?? 'private');
$chatTitle = (string)($chat['title'] ?? 'Рабочая группа');
$from = $message['from'] ?? [];
$userName = trim((string)($from['first_name'] ?? 'пользователь'));
$rawText = trim((string)($message['text'] ?? ''));

if ($chatId === null) {
    voxi_json(['ok' => true], 200);
}

// --- Обработка команд ---
$cmd = mb_strtolower(explode(' ', $rawText)[0] ?? '');
// Поддержка команд вида /start@bot_username
$cmd = explode('@', $cmd)[0];

if ($cmd === '/start' || $cmd === '/id') {
    if ($chatType === 'private') {
        $reply = "👋 <b>Здравствуйте, " . htmlspecialchars($userName, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . "!</b>\n\n"
               . "Я официальный бот платформы голосовых ИИ-ассистентов <b>Voxi.by</b> в Беларуси 🇧🇾.\n"
               . "Я мгновенно присылаю карточки клиентов, согласованные записи в календарь и аудиозаписи звонков прямо в ваш Telegram.\n\n"
               . "🆔 <b>Ваш Chat ID:</b> <code>{$chatId}</code>\n"
               . "<i>(нажмите на номер, чтобы скопировать)</i>\n\n"
               . "📋 <b>Как подключить уведомления (под ключ, 0 BYN):</b>\n"
               . "1. Скопируйте ваш <b>Chat ID</b> выше.\n"
               . "2. Отправьте его вашему инженеру Voxi.by — <a href=\"https://t.me/voxi_manager\">@voxi_manager</a>. Мы сами впишем его в настройки вашей линии и пришлём тестовую карточку.\n"
               . "3. После этого каждый перехваченный звонок будет приходить сюда карточкой лида.\n\n"
               . "👥 <i>Хотите получать заявки в группу с коллегами? Добавьте меня в рабочую группу и отправьте команду <code>/id</code>.</i>";

        $keyboard = [
            'inline_keyboard' => [
                [
                    ['text' => '💬 Написать инженеру', 'url' => 'https://t.me/voxi_manager'],
                    ['text' => '🌐 Кабинет', 'url' => 'https://voxi.by/dashboard'],
                    ['text' => '🔔 Отправить пример лида', 'callback_data' => 'sample_lead'],
                ]
            ]
        ];

        voxi_tg_reply($botToken, $chatId, $reply, $keyboard);
    } else {
        // Команда в группе или супергруппе
        $reply = "👥 <b>Рабочая группа подключена к Voxi.by!</b>\n\n"
               . "🏢 Группа: <b>" . htmlspecialchars($chatTitle, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . "</b>\n"
               . "🆔 <b>ID этой группы:</b> <code>{$chatId}</code>\n"
               . "<i>(нажмите на номер, чтобы скопировать)</i>\n\n"
               . "Отправьте этот номер инженеру Voxi.by (<a href=\"https://t.me/voxi_manager\">@voxi_manager</a>) — мы подключим группу, и все новые звонки и заявки будут приходить сюда всей команде!";

        voxi_tg_reply($botToken, $chatId, $reply);
    }
} elseif ($cmd === '/test') {
    voxi_tg_reply($botToken, $chatId, $sampleLeadText);
} elseif ($cmd === '/help') {
    $helpText = "ℹ️ <b>Справка Voxi.by Telegram Bot</b>\n\n"
              . "• <code>/start</code> или <code>/id</code> — узнать Chat ID для подключения уведомлений (передайте его инженеру Voxi.by)\n"
              . "• <code>/test</code> — посмотреть образец карточки входящего лида\n"
              . "• <code>/help</code> — это справочное сообщение\n\n"
              . "Вопросы по подключению и телефонии: @voxi_manager или <a href=\"https://voxi.by\">voxi.by</a>";

    voxi_tg_reply($botToken, $chatId, $helpText);
}

// Завершаем обработку вебхука с кодом 200 OK
voxi_json(['ok' => true], 200);
