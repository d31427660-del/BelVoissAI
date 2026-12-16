<?php
/**
 * Voxi.by — Конфигурация подключения к БД MySQL в ISPmanager (hoster.by)
 *
 * Переменные читаются автоматически из:
 * 1. .env файла (в корне сайта или рядом с www)
 * 2. getenv(), $_ENV, $_SERVER
 * 3. Настроек в ISPmanager / окружения хостинга
 *
 * Все таблицы создаются АВТОМАТИЧЕСКИ при первом открытии сайта!
 */

if (!defined('VOXI_API_BOOT')) {
    http_response_code(403);
    exit('Forbidden');
}

$fnEnv = function_exists('voxi_env') ? 'voxi_env' : null;

return [
    // --- 1. База данных MySQL / MariaDB (ISPmanager) ---
    'db_host' => $fnEnv ? voxi_env(['DB_HOST', 'MYSQL_HOST'], '127.0.0.1') : (getenv('DB_HOST') ?: '127.0.0.1'),
    'db_port' => $fnEnv ? voxi_env(['DB_PORT', 'MYSQL_PORT'], '3306') : (getenv('DB_PORT') ?: '3306'),
    'db_name' => $fnEnv ? voxi_env(['DB_NAME', 'DB_DATABASE', 'MYSQL_DATABASE'], 'voxitest') : (getenv('DB_NAME') ?: 'voxitest'),
    'db_user' => $fnEnv ? voxi_env(['DB_USER', 'DB_USERNAME', 'MYSQL_USER'], 'voxiadmin') : (getenv('DB_USER') ?: 'voxiadmin'),
    'db_pass' => $fnEnv ? voxi_env(['DB_PASS', 'DB_PASSWORD', 'MYSQL_PASSWORD', 'DB_PWD'], '') : (getenv('DB_PASS') ?: ''),

    // --- 2. Yandex AI Studio (Realtime API + YandexGPT Lite + SpeechKit TTS) ---
    'yandex_api_key'        => $fnEnv ? voxi_env(['YANDEX_GPT_API_KEY', 'YANDEX_API_KEY']) : (getenv('YANDEX_GPT_API_KEY') ?: (getenv('YANDEX_API_KEY') ?: '')),
    'yandex_iam_token'      => $fnEnv ? voxi_env(['YANDEX_IAM_TOKEN']) : (getenv('YANDEX_IAM_TOKEN') ?: ''),
    'yandex_folder_id'      => $fnEnv ? voxi_env(['YANDEX_FOLDER_ID']) : (getenv('YANDEX_FOLDER_ID') ?: ''),
    'yandex_realtime_model' => $fnEnv ? voxi_env(['YANDEX_REALTIME_MODEL'], 'speech-realtime-250923') : (getenv('YANDEX_REALTIME_MODEL') ?: 'speech-realtime-250923'),

    // --- 3. Платёжный шлюз bePaid (ЕРИП + карты РБ в BYN) ---
    'bepaid_api_url'         => $fnEnv ? voxi_env(['BEPAID_API_URL'], 'https://api.bepaid.by') : (getenv('BEPAID_API_URL') ?: 'https://api.bepaid.by'),
    'bepaid_checkout_url'    => $fnEnv ? voxi_env(['BEPAID_CHECKOUT_URL'], 'https://checkout.bepaid.by') : (getenv('BEPAID_CHECKOUT_URL') ?: 'https://checkout.bepaid.by'),
    'bepaid_shop_id'         => $fnEnv ? voxi_env(['BEPAID_SHOP_ID']) : (getenv('BEPAID_SHOP_ID') ?: ''),
    'bepaid_secret_key'      => $fnEnv ? voxi_env(['BEPAID_SECRET_KEY']) : (getenv('BEPAID_SECRET_KEY') ?: ''),
    'bepaid_public_key'      => $fnEnv ? voxi_env(['BEPAID_PUBLIC_KEY']) : (getenv('BEPAID_PUBLIC_KEY') ?: ''),
    'bepaid_test_mode'       => ($fnEnv ? voxi_env(['BEPAID_TEST_MODE'], 'true') : (getenv('BEPAID_TEST_MODE') ?: 'true')) !== 'false',
    'bepaid_erip_service_no' => $fnEnv ? voxi_env(['BEPAID_ERIP_SERVICE_NO'], '99999999') : (getenv('BEPAID_ERIP_SERVICE_NO') ?: '99999999'),
    'public_site_url'        => $fnEnv ? voxi_env(['PUBLIC_SITE_URL']) : (getenv('PUBLIC_SITE_URL') ?: ''),

    // --- 4. Уведомления администратора в Telegram и доступ в #admin ---
    'admin_master_pin'        => $fnEnv ? voxi_env(['ADMIN_MASTER_PIN', 'VOXI_ADMIN_PIN'], '') : (getenv('ADMIN_MASTER_PIN') ?: (getenv('VOXI_ADMIN_PIN') ?: '')),
    'telegram_bot_token'      => $fnEnv ? voxi_env(['TELEGRAM_BOT_TOKEN', 'VOXI_TELEGRAM_BOT_TOKEN'], '') : (getenv('TELEGRAM_BOT_TOKEN') ?: (getenv('VOXI_TELEGRAM_BOT_TOKEN') ?: '')),
    'telegram_admin_chat_id'  => $fnEnv ? voxi_env(['TELEGRAM_ADMIN_CHAT_ID', 'VOXI_ADMIN_CHAT_ID'], '') : (getenv('TELEGRAM_ADMIN_CHAT_ID') ?: (getenv('VOXI_ADMIN_CHAT_ID') ?: '')),
    'telegram_webhook_secret' => $fnEnv ? voxi_env(['TELEGRAM_WEBHOOK_SECRET'], '') : (getenv('TELEGRAM_WEBHOOK_SECRET') ?: ''),

    // --- 5. Облачный SIP-шлюз Voximplant.ru и защита /api/voice-webhook ---
    'fallback_tts_url'          => $fnEnv ? voxi_env(['FALLBACK_TTS_URL'], '') : (getenv('FALLBACK_TTS_URL') ?: ''),
    'voximplant_api_url'        => $fnEnv ? voxi_env(['VOXIMPLANT_API_URL'], 'https://api.voximplant.com/platform_api') : (getenv('VOXIMPLANT_API_URL') ?: 'https://api.voximplant.com/platform_api'),
    'voximplant_account_id'     => $fnEnv ? voxi_env(['VOXIMPLANT_ACCOUNT_ID'], '') : (getenv('VOXIMPLANT_ACCOUNT_ID') ?: ''),
    'voximplant_application_id' => $fnEnv ? voxi_env(['VOXIMPLANT_APPLICATION_ID'], '') : (getenv('VOXIMPLANT_APPLICATION_ID') ?: ''),
    'voximplant_rule_id'        => $fnEnv ? voxi_env(['VOXIMPLANT_RULE_ID'], '') : (getenv('VOXIMPLANT_RULE_ID') ?: ''),
    'voximplant_api_key'        => $fnEnv ? voxi_env(['VOXIMPLANT_API_KEY'], '') : (getenv('VOXIMPLANT_API_KEY') ?: ''),
    'voximplant_key_id'         => $fnEnv ? voxi_env(['VOXIMPLANT_KEY_ID'], '') : (getenv('VOXIMPLANT_KEY_ID') ?: ''),
    'voximplant_private_key'    => $fnEnv ? voxi_env(['VOXIMPLANT_PRIVATE_KEY'], '') : (getenv('VOXIMPLANT_PRIVATE_KEY') ?: ''),
    'voice_webhook_secret'      => $fnEnv ? voxi_env(['VOXI_VOICE_WEBHOOK_SECRET', 'VOICE_WEBHOOK_SECRET'], '') : (getenv('VOXI_VOICE_WEBHOOK_SECRET') ?: (getenv('VOICE_WEBHOOK_SECRET') ?: '')),

    // --- 6. SMTP-почта (восстановление пароля и уведомления) ---
    'smtp_host'       => $fnEnv ? voxi_env(['SMTP_HOST', 'MAIL_HOST'], '') : (getenv('SMTP_HOST') ?: ''),
    'smtp_port'       => (int)($fnEnv ? voxi_env(['SMTP_PORT', 'MAIL_PORT'], '465') : (getenv('SMTP_PORT') ?: '465')),
    'smtp_user'       => $fnEnv ? voxi_env(['SMTP_USER', 'SMTP_USERNAME', 'MAIL_USERNAME'], '') : (getenv('SMTP_USER') ?: ''),
    'smtp_pass'       => $fnEnv ? voxi_env(['SMTP_PASS', 'SMTP_PASSWORD', 'MAIL_PASSWORD'], '') : (getenv('SMTP_PASS') ?: ''),
    'smtp_from'       => $fnEnv ? voxi_env(['SMTP_FROM', 'MAIL_FROM_ADDRESS'], '') : (getenv('SMTP_FROM') ?: ''),
    'smtp_encryption' => strtolower((string)($fnEnv ? voxi_env(['SMTP_ENCRYPTION', 'MAIL_ENCRYPTION'], 'ssl') : (getenv('SMTP_ENCRYPTION') ?: 'ssl'))),

    // --- 7. Google Calendar Service Account (JWT RS256, без истечения через 1 час) ---
    'google_service_account_json' => $fnEnv ? voxi_env(['GOOGLE_SERVICE_ACCOUNT_JSON'], '') : (getenv('GOOGLE_SERVICE_ACCOUNT_JSON') ?: ''),

    // --- 8. SMS-шлюзы РБ (SMS.by / RocketSMS.by) и зарегистрированное альфа-имя ---
    'sms_by_token'        => $fnEnv ? voxi_env(['SMS_BY_TOKEN'], '') : (getenv('SMS_BY_TOKEN') ?: ''),
    'sms_by_alphaname_id' => $fnEnv ? voxi_env(['SMS_BY_ALPHANAME_ID'], '') : (getenv('SMS_BY_ALPHANAME_ID') ?: ''),
    'rocketsms_username'  => $fnEnv ? voxi_env(['ROCKETSMS_USERNAME'], '') : (getenv('ROCKETSMS_USERNAME') ?: ''),
    'rocketsms_password'  => $fnEnv ? voxi_env(['ROCKETSMS_PASSWORD'], '') : (getenv('ROCKETSMS_PASSWORD') ?: ''),
    'sms_sender_name'     => $fnEnv ? voxi_env(['SMS_SENDER_NAME', 'SMS_ALPHANAME'], 'Voxi.by') : (getenv('SMS_SENDER_NAME') ?: 'Voxi.by'),
];
