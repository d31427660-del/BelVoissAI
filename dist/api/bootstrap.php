<?php
declare(strict_types=1);

define('VOXI_API_BOOT', true);
define('VOXI_FIXED_RATE_PER_MINUTE', 0.65);
define('VOXI_SOFT_WARNING_LIMIT_BYN', 80.00);
define('VOXI_FIXED_CREDIT_LIMIT_BYN', 100.00);
define('VOXI_FIXED_SUBSCRIPTION_BYN', 0.00);
define('VOXI_MIN_PAYMENT_BYN', 0.50);
define('VOXI_MAX_CALL_DURATION_SEC', 300);
ini_set('display_errors', '0');
error_reporting(E_ALL);
date_default_timezone_set('Europe/Minsk');
if (function_exists('header_remove')) {
    @header_remove('X-Powered-By');
}

$GLOBALS['VOXI_DOTENV'] = [];

/**
 * Получить переменную окружения из всех доступных источников
 * (включая распарсенный .env массив, $_ENV, $_SERVER, getenv)
 * Поддерживает список альтернативных ключей (псевдонимов)
 */
function voxi_env(string|array $keys, string $default = ''): string
{
    $keyList = is_array($keys) ? $keys : [$keys];

    foreach ($keyList as $k) {
        if (isset($GLOBALS['VOXI_DOTENV'][$k]) && (string)$GLOBALS['VOXI_DOTENV'][$k] !== '') {
            return (string)$GLOBALS['VOXI_DOTENV'][$k];
        }
    }
    foreach ($keyList as $k) {
        if (isset($_ENV[$k]) && (string)$_ENV[$k] !== '') {
            return (string)$_ENV[$k];
        }
    }
    foreach ($keyList as $k) {
        if (isset($_SERVER[$k]) && (string)$_SERVER[$k] !== '') {
            return (string)$_SERVER[$k];
        }
    }
    foreach ($keyList as $k) {
        $val = getenv($k);
        if ($val !== false && (string)$val !== '') {
            return (string)$val;
        }
    }
    return $default;
}

/**
 * Загрузка переменных из .env (проверяет DOCUMENT_ROOT, корень сайта и родительскую папку)
 */
function voxi_load_dotenv(): void
{
    $docRoot = rtrim((string)($_SERVER['DOCUMENT_ROOT'] ?? ''), '/\\');
    // Проверяем файлы от общих к частным (чтобы более близкий .env переопределял)
    $candidates = array_values(array_unique(array_filter([
        dirname(__DIR__, 2) . '/.env',
        dirname(__DIR__) . '/.env',
        $docRoot !== '' ? dirname($docRoot) . '/.env' : '',
        $docRoot !== '' ? "{$docRoot}/.env" : '',
        __DIR__ . '/.env',
    ])));
    $GLOBALS['VOXI_ENV_SEARCH_PATHS'] = $candidates;
    $GLOBALS['VOXI_ENV_LOADED_FILE'] = null;

    foreach ($candidates as $envFile) {
        if (!is_file($envFile) || !is_readable($envFile)) {
            continue;
        }
        $lines = @file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if (!is_array($lines)) {
            continue;
        }
        $GLOBALS['VOXI_ENV_LOADED_FILE'] = $envFile;
        foreach ($lines as $line) {
            $trimmed = trim($line);
            if ($trimmed === '' || str_starts_with($trimmed, '#')) {
                continue;
            }
            $eqPos = strpos($trimmed, '=');
            if ($eqPos === false) {
                continue;
            }
            $key = trim(substr($trimmed, 0, $eqPos));
            $val = trim(substr($trimmed, $eqPos + 1));
            if (
                (str_starts_with($val, '"') && str_ends_with($val, '"')) ||
                (str_starts_with($val, "'") && str_ends_with($val, "'"))
            ) {
                $val = substr($val, 1, -1);
            }
            if ($key !== '') {
                $GLOBALS['VOXI_DOTENV'][$key] = $val;
                @putenv("{$key}={$val}");
                $_ENV[$key] = $val;
                $_SERVER[$key] = $val;
            }
        }
    }
}

voxi_load_dotenv();
$VOXI_CONFIG = require __DIR__ . '/config.php';

function voxi_json(array $payload, int $status = 200): never
{
    if (function_exists('header_remove')) {
        @header_remove('X-Powered-By');
    }
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/**
 * Список доверенных хостов сайта (для проверки Origin / CSRF).
 */
function voxi_allowed_hosts(): array
{
    $cfg = $GLOBALS['VOXI_CONFIG'] ?? [];
    $publicHost = strtolower((string)(parse_url((string)($cfg['public_site_url'] ?? ''), PHP_URL_HOST) ?? ''));
    return array_values(array_filter(array_unique(['voxi.by', 'www.voxi.by', 'localhost', '127.0.0.1', $publicHost])));
}

/**
 * CSRF-защита для эндпоинтов, вызываемых из браузера (cookie-сессия):
 *  1) Origin / Referer (если присутствуют) обязаны принадлежать нашему сайту;
 *  2) обязателен заголовок X-Requested-With: XMLHttpRequest — кросс-сайтовая форма
 *     или <img>/<script> не может его выставить, а fetch с ним требует CORS-preflight,
 *     который мы не разрешаем.
 * Вебхуки платёжных/телефонных систем (server-to-server) эту функцию НЕ вызывают.
 */
function voxi_csrf_guard(bool $checkGetToo = false): void
{
    $method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    if (!$checkGetToo && in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
        return;
    }
    if ($checkGetToo && in_array($method, ['HEAD', 'OPTIONS'], true)) {
        return;
    }
    $secFetchSite = strtolower(trim((string)($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '')));
    if ($secFetchSite !== '' && !in_array($secFetchSite, ['same-origin', 'none'], true)) {
        voxi_json(['ok' => false, 'error' => 'Forbidden: cross-site request'], 403);
    }
    $source = trim((string)($_SERVER['HTTP_ORIGIN'] ?? ''));
    if ($source === '') {
        $source = trim((string)($_SERVER['HTTP_REFERER'] ?? ''));
    }
    if ($source === '') {
        voxi_json(['ok' => false, 'error' => 'Forbidden: missing origin header'], 403);
    }
    $host = strtolower((string)(parse_url($source, PHP_URL_HOST) ?? ''));
    if (!in_array($host, voxi_allowed_hosts(), true)) {
        voxi_json(['ok' => false, 'error' => 'Forbidden: cross-origin request'], 403);
    }
    if (strtolower(trim((string)($_SERVER['HTTP_X_REQUESTED_WITH'] ?? ''))) !== 'xmlhttprequest') {
        voxi_json(['ok' => false, 'error' => 'Forbidden: missing CSRF header'], 403);
    }
}

function voxi_read_json_body(): array
{
    $raw = file_get_contents('php://input');
    if (!is_string($raw) || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function voxi_uuid(): string
{
    $bytes = random_bytes(16);
    $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
    $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
}

function voxi_client_ip(): string
{
    $remote = trim((string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'));
    $remoteIp = filter_var($remote, FILTER_VALIDATE_IP) ? $remote : '0.0.0.0';

    // Доверяем X-Forwarded-For ТОЛЬКО если запрос пришёл от явно настроенного обратного прокси
    $trustedRaw = voxi_env(['TRUSTED_PROXY_IPS'], '');
    if ($trustedRaw !== '') {
        $trusted = array_map('trim', explode(',', $trustedRaw));
        if (in_array($remoteIp, $trusted, true)) {
            $forwarded = trim((string)($_SERVER['HTTP_X_FORWARDED_FOR'] ?? ''));
            if ($forwarded !== '') {
                $parts = explode(',', $forwarded);
                $candidate = trim((string)$parts[0]);
                if (filter_var($candidate, FILTER_VALIDATE_IP)) {
                    return $candidate;
                }
            }
        }
    }

    return $remoteIp;
}

function voxi_is_private_or_internal_ip(string $ip): bool
{
    $normalized = trim($ip, "[] \t\n\r\0\x0B");
    if ($normalized === '' || !filter_var($normalized, FILTER_VALIDATE_IP)) {
        return true;
    }
    // Проверяем IPv4-mapped IPv6 (например ::ffff:127.0.0.1 или ::ffff:169.254.169.254)
    $lower = strtolower($normalized);
    if (str_starts_with($lower, '::ffff:')) {
        $mapped = substr($lower, 7);
        if (filter_var($mapped, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) {
            $normalized = $mapped;
            $lower = $mapped;
        }
    }
    if (!filter_var($normalized, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
        return true;
    }
    if (
        str_starts_with($lower, '169.254.')
        || str_starts_with($lower, '127.')
        || str_starts_with($lower, '0.')
        || $lower === '::1'
        || $lower === '::'
        || str_starts_with($lower, 'fe80:')
        || str_starts_with($lower, 'fc')
        || str_starts_with($lower, 'fd')
    ) {
        return true;
    }
    return false;
}

/**
 * Проверка URL вебхука на SSRF (IPv4 A + IPv6 AAAA) и возврат пиннинга для CURLOPT_RESOLVE.
 *
 * @return array{error: ?string, resolve: list<string>}
 */
function voxi_resolve_safe_webhook(string $url): array
{
    $parts = parse_url($url);
    if (!$parts || empty($parts['host']) || empty($parts['scheme'])) {
        return ['error' => 'Некорректный адрес вебхука', 'resolve' => []];
    }
    $scheme = strtolower($parts['scheme']);
    if ($scheme !== 'https' && $scheme !== 'http') {
        return ['error' => 'Разрешены только https:// или http:// протоколы', 'resolve' => []];
    }
    $host = strtolower(trim($parts['host'], '[]'));
    if ($host === 'localhost' || str_ends_with($host, '.localhost') || str_ends_with($host, '.local') || str_ends_with($host, '.internal')) {
        return ['error' => 'Запрещено обращаться к локальным адресам', 'resolve' => []];
    }
    $port = isset($parts['port']) ? (int)$parts['port'] : ($scheme === 'https' ? 443 : 80);

    if (filter_var($host, FILTER_VALIDATE_IP)) {
        if (voxi_is_private_or_internal_ip($host)) {
            return ['error' => 'Запрещено обращаться к закрытым IP-адресам внутренней сети хостинга', 'resolve' => []];
        }
        return ['error' => null, 'resolve' => []];
    }

    $ips = [];
    $records = @dns_get_record($host, DNS_A | DNS_AAAA);
    if (is_array($records)) {
        foreach ($records as $rec) {
            if (!empty($rec['ip'])) {
                $ips[] = (string)$rec['ip'];
            }
            if (!empty($rec['ipv6'])) {
                $ips[] = (string)$rec['ipv6'];
            }
        }
    }
    if (empty($ips)) {
        $fallbackIps = @gethostbynamel($host);
        if (is_array($fallbackIps)) {
            $ips = $fallbackIps;
        }
    }
    $ips = array_values(array_unique($ips));
    if (empty($ips)) {
        return ['error' => 'Не удалось определить IP-адрес узла вебхука', 'resolve' => []];
    }

    $safeIpv4 = null;
    $safeFirst = null;
    foreach ($ips as $ip) {
        if (voxi_is_private_or_internal_ip($ip)) {
            return ['error' => 'Запрещено обращаться к закрытым IP-адресам внутренней сети хостинга', 'resolve' => []];
        }
        if ($safeFirst === null) {
            $safeFirst = $ip;
        }
        if ($safeIpv4 === null && filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) {
            $safeIpv4 = $ip;
        }
    }

    $pinnedIp = $safeIpv4 ?? $safeFirst;
    $resolve = $pinnedIp !== null ? ["{$host}:{$port}:{$pinnedIp}"] : [];
    return ['error' => null, 'resolve' => $resolve];
}

function voxi_validate_webhook_safety(string $url): ?string
{
    return voxi_resolve_safe_webhook($url)['error'];
}

function voxi_enforce_rate_limit(string $bucket, int $maxAttempts = 10, int $windowSec = 60): void
{
    $ip = voxi_client_ip();
    $keyHash = substr(hash('sha256', "{$bucket}|{$ip}"), 0, 24);
    $file = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . "voxi_rl_{$keyHash}.json";
    $now = time();

    $fp = @fopen($file, 'c+');
    if (!is_resource($fp)) {
        return;
    }

    @flock($fp, LOCK_EX);
    $raw = @stream_get_contents($fp);
    $state = is_string($raw) && $raw !== '' ? json_decode($raw, true) : null;

    if (!is_array($state) || (int)($state['resetAt'] ?? 0) <= $now) {
        $state = ['count' => 1, 'resetAt' => $now + $windowSec];
    } else {
        $state['count'] = (int)($state['count'] ?? 0) + 1;
    }

    @ftruncate($fp, 0);
    @rewind($fp);
    @fwrite($fp, (string)json_encode($state));
    @fflush($fp);
    @flock($fp, LOCK_UN);
    @fclose($fp);

    if ($state['count'] > $maxAttempts) {
        $retryAfter = max(1, (int)$state['resetAt'] - $now);
        header("Retry-After: {$retryAfter}");
        voxi_json([
            'ok' => false,
            'error' => "Слишком много попыток. Пожалуйста, подождите {$retryAfter} сек. перед повтором.",
        ], 429);
    }
}

function voxi_enforce_global_rate_limit(string $bucket, int $maxAttempts, int $windowSec = 3600): void
{
    $keyHash = substr(hash('sha256', $bucket), 0, 20);
    $file = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . "voxi_grl_{$keyHash}.json";
    $now = time();

    $fp = @fopen($file, 'c+');
    if (!is_resource($fp)) {
        return;
    }

    @flock($fp, LOCK_EX);
    $raw = @stream_get_contents($fp);
    $state = is_string($raw) && $raw !== '' ? json_decode($raw, true) : null;

    if (!is_array($state) || (int)($state['resetAt'] ?? 0) <= $now) {
        $state = ['count' => 1, 'resetAt' => $now + $windowSec];
    } else {
        $state['count'] = (int)($state['count'] ?? 0) + 1;
    }

    @ftruncate($fp, 0);
    @rewind($fp);
    @fwrite($fp, (string)json_encode($state));
    @fflush($fp);
    @flock($fp, LOCK_UN);
    @fclose($fp);

    if ($state['count'] > $maxAttempts) {
        $retryAfter = max(1, (int)$state['resetAt'] - $now);
        header("Retry-After: {$retryAfter}");
        voxi_json([
            'ok' => false,
            'error' => "Превышен общий лимит запросов сервиса. Повторите через {$retryAfter} сек.",
        ], 429);
    }
}

function voxi_is_db_configured(array $cfg): bool
{
    $dbName = trim((string)($cfg['db_name'] ?? ''));
    $dbUser = trim((string)($cfg['db_user'] ?? ''));
    $dbPass = (string)($cfg['db_pass'] ?? '');
    if ($dbName === '' || $dbUser === '' || str_contains($dbName, 'your_')) {
        return false;
    }
    if ($dbName === 'voxitest' && $dbUser === 'voxiadmin' && $dbPass === '') {
        $envDbName = voxi_env(['DB_NAME', 'DB_DATABASE', 'MYSQL_DATABASE'], '');
        $envDbPass = voxi_env(['DB_PASS', 'DB_PASSWORD', 'MYSQL_PASSWORD', 'DB_PWD'], '');
        if ($envDbName === '' && $envDbPass === '') {
            return false;
        }
    }
    return true;
}

function voxi_ensure_column(PDO $pdo, string $table, string $column, string $definition): bool
{
    if (!preg_match('/^[a-zA-Z0-9_]+$/', $table) || !preg_match('/^[a-zA-Z0-9_]+$/', $column)) {
        return false;
    }
    try {
        // SHOW COLUMNS не поддерживает бинарный протокол prepare() при ATTR_EMULATE_PREPARES=false (MySQL 1295),
        // поэтому используем безопасный query() с PDO::quote().
        $quotedCol = $pdo->quote($column);
        $stmt = $pdo->query("SHOW COLUMNS FROM `{$table}` LIKE {$quotedCol}");
        if ($stmt && !$stmt->fetch()) {
            $pdo->exec("ALTER TABLE `{$table}` ADD COLUMN `{$column}` {$definition}");
        }
        return true;
    } catch (Throwable $e) {
        error_log("voxi_ensure_column error ({$table}.{$column}): " . $e->getMessage());
        return false;
    }
}

function voxi_ensure_schema(PDO $pdo, string $dbName): void
{
    $markerFile = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR)
        . DIRECTORY_SEPARATOR
        . 'voxi_schema_v12_' . substr(hash('sha256', $dbName), 0, 16) . '.ok';

    if (is_file($markerFile) && (time() - (int)@filemtime($markerFile)) < 3600) {
        return;
    }

    $statements = [
        "CREATE TABLE IF NOT EXISTS `users` (
          `id` CHAR(36) NOT NULL,
          `email` VARCHAR(191) NOT NULL,
          `password_hash` VARCHAR(255) NOT NULL,
          `company_name` VARCHAR(255) NOT NULL DEFAULT 'Моя компания РБ',
          `unp` VARCHAR(32) DEFAULT NULL,
          `legal_address` VARCHAR(255) DEFAULT NULL,
          `bank_iban` VARCHAR(64) DEFAULT NULL,
          `bank_bic` VARCHAR(32) DEFAULT NULL,
          `bank_name` VARCHAR(191) DEFAULT NULL,
          `signatory_name` VARCHAR(191) DEFAULT NULL,
          `owner_phone` VARCHAR(64) DEFAULT NULL,
          `business_sphere` VARCHAR(191) DEFAULT NULL,
          `niche` VARCHAR(64) NOT NULL DEFAULT 'auto_service',
          `balance_minutes` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
          `rate_per_minute` DECIMAL(6, 2) NOT NULL DEFAULT 0.65,
          `spent_minutes` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
          `spent_total_byn` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
          `number_rental_mode` VARCHAR(16) NOT NULL DEFAULT 'own_sip',
          `monthly_subscription_byn` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
          `credit_limit_byn` DECIMAL(10, 2) NOT NULL DEFAULT 100.00,
          `billing_status` VARCHAR(16) NOT NULL DEFAULT 'active',
          `consent_99z_accepted_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
          `reset_token_hash` VARCHAR(64) DEFAULT NULL,
          `reset_token_expires_at` DATETIME DEFAULT NULL,
          `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          UNIQUE KEY `users_email_unique` (`email`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `user_sessions` (
          `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          `user_id` CHAR(36) NOT NULL,
          `token_hash` CHAR(64) NOT NULL,
          `ip_address` VARCHAR(64) DEFAULT NULL,
          `user_agent` VARCHAR(255) DEFAULT NULL,
          `expires_at` DATETIME NOT NULL,
          `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          UNIQUE KEY `sessions_token_hash_unique` (`token_hash`),
          KEY `sessions_user_id_idx` (`user_id`),
          KEY `sessions_expires_at_idx` (`expires_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `assistants` (
          `id` CHAR(36) NOT NULL,
          `user_id` CHAR(36) NOT NULL,
          `name` VARCHAR(255) NOT NULL,
          `niche` VARCHAR(64) NOT NULL DEFAULT 'driving_school',
          `voice` VARCHAR(32) NOT NULL DEFAULT 'anna',
          `speech_rate` DECIMAL(3, 2) NOT NULL DEFAULT 1.00,
          `formality` VARCHAR(32) NOT NULL DEFAULT 'friendly',
          `company_name` VARCHAR(255) NOT NULL,
          `city` VARCHAR(120) NOT NULL DEFAULT 'Минск',
          `address` VARCHAR(255) DEFAULT NULL,
          `phone` VARCHAR(64) DEFAULT NULL,
          `working_hours` VARCHAR(255) DEFAULT NULL,
          `pricing_and_services` TEXT DEFAULT NULL,
          `knowledge_base` TEXT DEFAULT NULL,
          `first_message` TEXT DEFAULT NULL,
          `system_prompt` TEXT DEFAULT NULL,
          `config_json` LONGTEXT DEFAULT NULL,
          `vox_sip_registration_id` VARCHAR(128) DEFAULT NULL,
          `is_active` TINYINT(1) NOT NULL DEFAULT 1,
          `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          UNIQUE KEY `assistants_user_id_unique` (`user_id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `integrations` (
          `id` CHAR(36) NOT NULL,
          `user_id` CHAR(36) NOT NULL,
          `sip_provider` VARCHAR(64) NOT NULL DEFAULT 'mts',
          `sip_server` VARCHAR(191) NOT NULL DEFAULT 'sip.mts.by:5060',
          `sip_login` VARCHAR(191) DEFAULT NULL,
          `sip_caller_id` VARCHAR(64) DEFAULT NULL,
          `sip_status` VARCHAR(32) NOT NULL DEFAULT 'disconnected',
          `sip_json` LONGTEXT DEFAULT NULL,
          `telegram_chat_id` VARCHAR(128) DEFAULT NULL,
          `telegram_enabled` TINYINT(1) NOT NULL DEFAULT 0,
          `telegram_json` LONGTEXT DEFAULT NULL,
          `webhook_url` VARCHAR(512) DEFAULT NULL,
          `webhook_enabled` TINYINT(1) NOT NULL DEFAULT 0,
          `webhook_json` LONGTEXT DEFAULT NULL,
          `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          UNIQUE KEY `integrations_user_id_unique` (`user_id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `call_logs` (
          `id` VARCHAR(64) NOT NULL,
          `user_id` CHAR(36) NOT NULL,
          `niche` VARCHAR(64) DEFAULT NULL,
          `caller_number` VARCHAR(64) NOT NULL,
          `caller_name` VARCHAR(191) DEFAULT NULL,
          `call_timestamp` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          `duration_seconds` INT UNSIGNED NOT NULL DEFAULT 0,
          `cost_byn` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
          `status` VARCHAR(32) NOT NULL DEFAULT 'consultation',
          `deal_value_byn` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
          `summary` TEXT DEFAULT NULL,
          `captured_data` LONGTEXT NOT NULL,
          `transcript` LONGTEXT NOT NULL,
          `audio_url` VARCHAR(512) DEFAULT NULL,
          `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          KEY `call_logs_user_timestamp_idx` (`user_id`, `call_timestamp`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `minute_transactions` (
          `id` CHAR(36) NOT NULL,
          `user_id` CHAR(36) NOT NULL,
          `type` VARCHAR(32) NOT NULL,
          `minutes` DECIMAL(10, 2) NOT NULL,
          `amount_byn` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
          `payment_method` VARCHAR(64) DEFAULT NULL,
          `external_uid` VARCHAR(191) DEFAULT NULL,
          `description` VARCHAR(512) DEFAULT NULL,
          `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          UNIQUE KEY `minute_tx_external_uid_unique` (`external_uid`),
          KEY `minute_tx_user_created_idx` (`user_id`, `created_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `payment_orders` (
          `id` CHAR(36) NOT NULL,
          `user_id` CHAR(36) NOT NULL,
          `invoice_id` CHAR(36) DEFAULT NULL,
          `order_kind` VARCHAR(24) NOT NULL DEFAULT 'invoice_payment',
          `minutes` DECIMAL(10, 2) NOT NULL,
          `amount_kopecks` INT UNSIGNED NOT NULL,
          `currency` CHAR(3) NOT NULL DEFAULT 'BYN',
          `status` VARCHAR(16) NOT NULL DEFAULT 'pending',
          `is_test` TINYINT(1) NOT NULL DEFAULT 0,
          `external_uid` VARCHAR(191) DEFAULT NULL,
          `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          `paid_at` DATETIME DEFAULT NULL,
          PRIMARY KEY (`id`),
          KEY `payment_orders_user_idx` (`user_id`, `created_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `monthly_invoices` (
          `id` CHAR(36) NOT NULL,
          `user_id` CHAR(36) NOT NULL,
          `period_ym` CHAR(7) NOT NULL,
          `invoice_number` VARCHAR(64) NOT NULL,
          `billable_minutes` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
          `free_minutes_used` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
          `rate_per_minute` DECIMAL(6, 2) NOT NULL DEFAULT 0.65,
          `minutes_amount_byn` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
          `subscription_fee_byn` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
          `paid_early_byn` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
          `total_amount_byn` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
          `status` VARCHAR(16) NOT NULL DEFAULT 'open',
          `issued_at` DATETIME DEFAULT NULL,
          `due_date` DATETIME DEFAULT NULL,
          `paid_at` DATETIME DEFAULT NULL,
          `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          UNIQUE KEY `uniq_monthly_invoice_user_period` (`user_id`, `period_ym`),
          KEY `monthly_invoices_user_id_idx` (`user_id`),
          KEY `monthly_invoices_status_due_idx` (`status`, `due_date`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

        "CREATE TABLE IF NOT EXISTS `lead_requests` (
          `id` CHAR(36) NOT NULL,
          `contact_name` VARCHAR(191) NOT NULL,
          `company_name` VARCHAR(255) DEFAULT NULL,
          `owner_phone` VARCHAR(64) NOT NULL,
          `business_sphere` VARCHAR(191) NOT NULL,
          `unp` VARCHAR(32) DEFAULT NULL,
          `contact_channel` VARCHAR(24) NOT NULL DEFAULT 'telegram',
          `telegram_username` VARCHAR(64) DEFAULT NULL,
          `comment_or_link` TEXT DEFAULT NULL,
          `lead_context_json` TEXT DEFAULT NULL,
          `admin_note` TEXT DEFAULT NULL,
          `status` VARCHAR(24) NOT NULL DEFAULT 'new',
          `ip_address` VARCHAR(64) DEFAULT NULL,
          `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          KEY `lead_requests_created_idx` (`created_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
    ];

    foreach ($statements as $sql) {
        try {
            $pdo->exec($sql);
        } catch (Throwable $e) {
            error_log('voxi_ensure_schema statement error: ' . $e->getMessage());
        }
    }

    // Безопасное добавление внешних ключей (если поддерживается кодировкой и версией MySQL)
    $foreignKeys = [
        ['user_sessions', 'fk_sessions_user', 'FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE'],
        ['assistants', 'fk_assistants_user', 'FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE'],
        ['integrations', 'fk_integrations_user', 'FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE'],
        ['call_logs', 'fk_call_logs_user', 'FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE'],
        ['minute_transactions', 'fk_minute_tx_user', 'FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE'],
        ['payment_orders', 'fk_payment_orders_user', 'FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE'],
        ['monthly_invoices', 'fk_monthly_invoices_user', 'FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE'],
    ];
    foreach ($foreignKeys as [$tbl, $cName, $fDef]) {
        try {
            $pdo->exec("ALTER TABLE `{$tbl}` ADD CONSTRAINT `{$cName}` {$fDef}");
        } catch (Throwable $ignored) {
            // Игнорируем, если ключ уже создан или на сервере несовпадение кодировок
        }
    }

    // Безопасная миграция существующих таблиц
    $allMigrated = true;
    $allMigrated = voxi_ensure_column($pdo, 'users', 'unp', 'VARCHAR(32) DEFAULT NULL') && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'users', 'legal_address', 'VARCHAR(255) DEFAULT NULL') && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'users', 'bank_iban', 'VARCHAR(64) DEFAULT NULL') && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'users', 'bank_bic', 'VARCHAR(32) DEFAULT NULL') && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'users', 'bank_name', 'VARCHAR(191) DEFAULT NULL') && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'users', 'signatory_name', 'VARCHAR(191) DEFAULT NULL') && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'users', 'owner_phone', 'VARCHAR(64) DEFAULT NULL') && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'users', 'business_sphere', 'VARCHAR(191) DEFAULT NULL') && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'users', 'number_rental_mode', "VARCHAR(16) NOT NULL DEFAULT 'own_sip'") && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'users', 'monthly_subscription_byn', 'DECIMAL(10, 2) NOT NULL DEFAULT 0.00') && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'users', 'credit_limit_byn', 'DECIMAL(10, 2) NOT NULL DEFAULT 100.00') && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'users', 'billing_status', "VARCHAR(16) NOT NULL DEFAULT 'active'") && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'users', 'consent_99z_accepted_at', 'DATETIME DEFAULT CURRENT_TIMESTAMP') && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'users', 'reset_token_hash', 'VARCHAR(64) DEFAULT NULL') && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'users', 'reset_token_expires_at', 'DATETIME DEFAULT NULL') && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'payment_orders', 'invoice_id', 'CHAR(36) DEFAULT NULL') && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'payment_orders', 'order_kind', "VARCHAR(24) NOT NULL DEFAULT 'invoice_payment'") && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'assistants', 'vox_sip_registration_id', 'VARCHAR(128) DEFAULT NULL') && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'lead_requests', 'contact_channel', "VARCHAR(24) NOT NULL DEFAULT 'telegram'") && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'lead_requests', 'telegram_username', 'VARCHAR(64) DEFAULT NULL') && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'lead_requests', 'comment_or_link', 'TEXT DEFAULT NULL') && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'lead_requests', 'lead_context_json', 'TEXT DEFAULT NULL') && $allMigrated;
    $allMigrated = voxi_ensure_column($pdo, 'lead_requests', 'admin_note', 'TEXT DEFAULT NULL') && $allMigrated;

    if ($allMigrated) {
        @file_put_contents($markerFile, (string)time());
    }
}

function voxi_get_pdo(array $cfg): PDO
{
    $primaryHost = trim((string)($cfg['db_host'] ?? '127.0.0.1'));
    if ($primaryHost === '') {
        $primaryHost = '127.0.0.1';
    }
    $port = trim((string)($cfg['db_port'] ?? '3306'));
    $name = trim((string)($cfg['db_name'] ?? 'voxitest'));
    $user = trim((string)($cfg['db_user'] ?? 'voxiadmin'));
    $pass = (string)($cfg['db_pass'] ?? '');

    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ];

    $hosts = array_values(array_unique([$primaryHost, '127.0.0.1', 'localhost']));
    $lastException = null;

    foreach ($hosts as $host) {
        try {
            $dsn = "mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4";
            $pdo = new PDO($dsn, $user, $pass, $options);
            try {
                voxi_ensure_schema($pdo, $name);
            } catch (Throwable $se) {
                error_log('voxi_ensure_schema non-fatal error: ' . $se->getMessage());
            }
            return $pdo;
        } catch (Throwable $e) {
            $lastException = $e;
        }
    }

    // Резервная попытка через локальные unix-сокеты (характерно для shared хостинга ISPmanager / hoster.by)
    $sockets = ['/var/run/mysqld/mysqld.sock', '/tmp/mysql.sock', '/var/lib/mysql/mysql.sock'];
    foreach ($sockets as $sock) {
        if (@file_exists($sock)) {
            try {
                $dsn = "mysql:unix_socket={$sock};dbname={$name};charset=utf8mb4";
                $pdo = new PDO($dsn, $user, $pass, $options);
                try {
                    voxi_ensure_schema($pdo, $name);
                } catch (Throwable $se) {
                    error_log('voxi_ensure_schema socket non-fatal error: ' . $se->getMessage());
                }
                return $pdo;
            } catch (Throwable $e) {
                $lastException = $e;
            }
        }
    }

    throw ($lastException instanceof Exception ? $lastException : new Exception('Database connection failed: ' . ($lastException ? $lastException->getMessage() : 'unknown error')));
}

function voxi_extract_session_token(): string
{
    // Сессия хранится только в HttpOnly-cookie (недоступна из JS => защита от кражи при XSS)
    $cookie = (string)($_COOKIE['voxi_session'] ?? '');
    if (preg_match('/^[a-f0-9]{32,128}$/i', $cookie)) {
        return strtolower($cookie);
    }
    return '';
}

function voxi_set_session_cookie(string $token, int $ttlSeconds = 2592000): void
{
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');

    setcookie('voxi_session', $token, [
        'expires' => time() + $ttlSeconds,
        'path' => '/',
        'secure' => $isHttps,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function voxi_clear_session_cookie(): void
{
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');

    setcookie('voxi_session', '', [
        'expires' => time() - 3600,
        'path' => '/',
        'secure' => $isHttps,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function voxi_find_authenticated_user(PDO $pdo): ?array
{
    $token = voxi_extract_session_token();
    if ($token === '') {
        return null;
    }
    $tokenHash = hash('sha256', $token);
    $stmt = $pdo->prepare(
        'SELECT u.* FROM user_sessions s
         INNER JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ? AND s.expires_at > NOW()
         LIMIT 1'
    );
    $stmt->execute([$tokenHash]);
    $row = $stmt->fetch();
    return is_array($row) ? $row : null;
}

function voxi_user_rate_per_minute(array $userRow): float
{
    $r = round((float)($userRow['rate_per_minute'] ?? 0), 2);
    return ($r >= 0.05 && $r <= 10.00) ? $r : VOXI_FIXED_RATE_PER_MINUTE;
}

function voxi_user_credit_limit_byn(array $userRow): float
{
    $l = round((float)($userRow['credit_limit_byn'] ?? 0), 2);
    return ($l >= 10.00 && $l <= 50000.00) ? $l : VOXI_FIXED_CREDIT_LIMIT_BYN;
}

function voxi_user_soft_warning_limit_byn(array $userRow): float
{
    return round(voxi_user_credit_limit_byn($userRow) * 0.80, 2);
}

function voxi_format_user_session(array $u): array
{
    return [
        'id' => (string)$u['id'],
        'email' => (string)$u['email'],
        'companyName' => (string)$u['company_name'],
        'unp' => trim((string)($u['unp'] ?? '')),
        'legalAddress' => trim((string)($u['legal_address'] ?? '')),
        'bankIban' => trim((string)($u['bank_iban'] ?? '')),
        'bankBic' => trim((string)($u['bank_bic'] ?? '')),
        'bankName' => trim((string)($u['bank_name'] ?? '')),
        'signatoryName' => trim((string)($u['signatory_name'] ?? '')),
        'ownerPhone' => trim((string)($u['owner_phone'] ?? '')),
        'businessSphere' => trim((string)($u['business_sphere'] ?? '')),
        'balanceMinutes' => round((float)$u['balance_minutes'], 2),
        'ratePerMinute' => voxi_user_rate_per_minute($u),
        'creditLimitByn' => voxi_user_credit_limit_byn($u),
        'spentMinutes' => round((float)$u['spent_minutes'], 2),
        'isMock' => false,
    ];
}

function voxi_smtp_expect($fp, array $allowedCodes): bool
{
    $response = '';
    while (($line = @fgets($fp, 515)) !== false) {
        $response .= $line;
        if (strlen($line) >= 4 && $line[3] === ' ') {
            break;
        }
    }
    $code = (int)substr($response, 0, 3);
    return in_array($code, $allowedCodes, true);
}

function voxi_send_email(array $cfg, string $to, string $subjectText, string $plainBody, string $fallbackHost = 'voxi.by'): bool
{
    $to = trim($to);
    if ($to === '' || !filter_var($to, FILTER_VALIDATE_EMAIL)) {
        return false;
    }

    $smtpHost = trim((string)($cfg['smtp_host'] ?? ''));
    $smtpPort = (int)($cfg['smtp_port'] ?? 465);
    if ($smtpPort <= 0) {
        $smtpPort = 465;
    }
    $smtpUser = trim((string)($cfg['smtp_user'] ?? ''));
    $smtpPass = (string)($cfg['smtp_pass'] ?? '');
    $smtpFrom = trim((string)($cfg['smtp_from'] ?? ''));
    if ($smtpFrom === '' || !filter_var($smtpFrom, FILTER_VALIDATE_EMAIL)) {
        $smtpFrom = ($smtpUser !== '' && filter_var($smtpUser, FILTER_VALIDATE_EMAIL))
            ? $smtpUser
            : "noreply@{$fallbackHost}";
    }
    $encryption = strtolower(trim((string)($cfg['smtp_encryption'] ?? ($smtpPort === 465 ? 'ssl' : 'tls'))));
    $encodedSubject = '=?UTF-8?B?' . base64_encode($subjectText) . '?=';

    // 1. Отправка через аутентифицированный SMTP (SSL 465 / STARTTLS 587), если настроен SMTP_HOST
    if ($smtpHost !== '') {
        $remote = ($encryption === 'ssl' || $smtpPort === 465)
            ? "ssl://{$smtpHost}:{$smtpPort}"
            : "tcp://{$smtpHost}:{$smtpPort}";

        $errNo = 0;
        $errStr = '';
        $fp = @stream_socket_client($remote, $errNo, $errStr, 6);
        if (is_resource($fp)) {
            stream_set_timeout($fp, 6);
            $ok = voxi_smtp_expect($fp, [220]);

            if ($ok) {
                @fwrite($fp, "EHLO {$fallbackHost}\r\n");
                $ok = voxi_smtp_expect($fp, [250]);
            }

            if ($ok && $encryption === 'tls' && $smtpPort !== 465) {
                @fwrite($fp, "STARTTLS\r\n");
                if (voxi_smtp_expect($fp, [220])) {
                    $cryptoOk = @stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT);
                    if ($cryptoOk) {
                        @fwrite($fp, "EHLO {$fallbackHost}\r\n");
                        $ok = voxi_smtp_expect($fp, [250]);
                    } else {
                        $ok = false;
                    }
                } else {
                    $ok = false;
                }
            }

            if ($ok && $smtpUser !== '' && $smtpPass !== '') {
                @fwrite($fp, "AUTH LOGIN\r\n");
                if (voxi_smtp_expect($fp, [334])) {
                    @fwrite($fp, base64_encode($smtpUser) . "\r\n");
                    if (voxi_smtp_expect($fp, [334])) {
                        @fwrite($fp, base64_encode($smtpPass) . "\r\n");
                        $ok = voxi_smtp_expect($fp, [235]);
                    } else {
                        $ok = false;
                    }
                } else {
                    $ok = false;
                }
            }

            if ($ok) {
                @fwrite($fp, "MAIL FROM:<{$smtpFrom}>\r\n");
                $ok = voxi_smtp_expect($fp, [250]);
            }
            if ($ok) {
                @fwrite($fp, "RCPT TO:<{$to}>\r\n");
                $ok = voxi_smtp_expect($fp, [250, 251]);
            }
            if ($ok) {
                @fwrite($fp, "DATA\r\n");
                $ok = voxi_smtp_expect($fp, [354]);
            }
            if ($ok) {
                $normBody = str_replace(["\r\n", "\r"], "\n", $plainBody);
                $dotStuffed = preg_replace('/^\./m', '..', $normBody) ?? $normBody;
                $smtpBody = str_replace("\n", "\r\n", $dotStuffed);
                $messageId = '<' . bin2hex(random_bytes(12)) . "@{$fallbackHost}>";
                $dateHeader = gmdate('D, d M Y H:i:s +0000');

                $rawEmail = "Date: {$dateHeader}\r\n"
                    . "From: Voxi.by <{$smtpFrom}>\r\n"
                    . "To: <{$to}>\r\n"
                    . "Subject: {$encodedSubject}\r\n"
                    . "Message-ID: {$messageId}\r\n"
                    . "MIME-Version: 1.0\r\n"
                    . "Content-Type: text/plain; charset=UTF-8\r\n"
                    . "Content-Transfer-Encoding: 8bit\r\n\r\n"
                    . "{$smtpBody}\r\n.\r\n";

                @fwrite($fp, $rawEmail);
                $ok = voxi_smtp_expect($fp, [250]);
            }

            @fwrite($fp, "QUIT\r\n");
            @fclose($fp);

            if ($ok) {
                return true;
            }
        }
    }

    // 2. Fallback: локальный MTA хостинга через mail(), если SMTP не задан или недоступен
    $headers = "From: Voxi.by <{$smtpFrom}>\r\n"
        . "Reply-To: {$smtpFrom}\r\n"
        . "MIME-Version: 1.0\r\n"
        . "Content-Type: text/plain; charset=UTF-8\r\n";
    return (bool)@mail($to, $encodedSubject, $plainBody, $headers);
}

/**
 * Мгновенная отправка уведомления администратору платформы в Telegram
 * (о новых регистрациях, оплатах, критических сбоях)
 */
function voxi_notify_admin_telegram(string $htmlText): bool
{
    global $VOXI_CONFIG;
    $botToken = trim((string)($VOXI_CONFIG['telegram_bot_token'] ?? ''));
    if ($botToken === '') {
        return false;
    }

    $adminChatId = trim((string)($VOXI_CONFIG['telegram_admin_chat_id'] ?? ''));
    if ($adminChatId === '') {
        return false;
    }

    $ch = curl_init("https://api.telegram.org/bot{$botToken}/sendMessage");
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 5,
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_POSTFIELDS => json_encode([
            'chat_id' => $adminChatId,
            'text' => $htmlText,
            'parse_mode' => 'HTML',
            'disable_web_page_preview' => false,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
    ]);
    $res = @curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    unset($ch);

    return $httpCode >= 200 && $httpCode < 300;
}

/**
 * Отправка системного SMS руководителю бизнеса (о достижении лимита 100 BYN и счёте за месяц)
 * через шлюзы РБ SMS.by или RocketSMS.by.
 */
function voxi_send_sms(string $phoneRaw, string $messageText, ?string $senderName = null): bool
{
    global $VOXI_CONFIG;
    $digits = preg_replace('/\D+/', '', $phoneRaw) ?? '';
    if (strlen($digits) < 9 || trim($messageText) === '') {
        return false;
    }

    $resolvedSender = trim((string)($senderName ?? ($VOXI_CONFIG['sms_sender_name'] ?? voxi_env(['SMS_SENDER_NAME', 'SMS_ALPHANAME'], 'Voxi.by'))));
    if ($resolvedSender === '') {
        $resolvedSender = 'Voxi.by';
    }

    // 1. SMS.by API v1 (поддерживает зарегистрированное альфа-имя через alphaname_id)
    $smsByToken = trim((string)($VOXI_CONFIG['sms_by_token'] ?? voxi_env(['SMS_BY_TOKEN'], '')));
    $smsByAlphaId = trim((string)($VOXI_CONFIG['sms_by_alphaname_id'] ?? voxi_env(['SMS_BY_ALPHANAME_ID'], '')));
    if ($smsByToken !== '') {
        $params = [
            'token' => $smsByToken,
            'message' => $messageText,
            'phone' => $digits,
        ];
        if ($smsByAlphaId !== '') {
            $params['alphaname_id'] = $smsByAlphaId;
        }
        $qs = http_build_query($params);
        $ch = curl_init("https://app.sms.by/api/v1/sendQuickSMS?{$qs}");
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 6,
            CURLOPT_CONNECTTIMEOUT => 3,
        ]);
        $resp = @curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        unset($ch);
        $decoded = is_string($resp) ? json_decode($resp, true) : null;
        if ($code >= 200 && $code < 300 && empty($decoded['error'])) {
            return true;
        }
    }

    // 2. RocketSMS.by API (передаёт зарегистрированное альфа-имя в sender)
    $rocketUser = trim((string)($VOXI_CONFIG['rocketsms_username'] ?? voxi_env(['ROCKETSMS_USERNAME'], '')));
    $rocketPass = trim((string)($VOXI_CONFIG['rocketsms_password'] ?? voxi_env(['ROCKETSMS_PASSWORD'], '')));
    if ($rocketUser !== '' && $rocketPass !== '') {
        $ch = curl_init('https://api.rocketsms.by/simple/send');
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 6,
            CURLOPT_CONNECTTIMEOUT => 3,
            CURLOPT_POSTFIELDS => http_build_query([
                'username' => $rocketUser,
                'password' => $rocketPass,
                'phone' => $digits,
                'text' => $messageText,
                'sender' => $resolvedSender,
            ]),
        ]);
        $resp = @curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        unset($ch);
        $decoded = is_string($resp) ? json_decode($resp, true) : null;
        if ($code >= 200 && $code < 300 && empty($decoded['error'])) {
            return true;
        }
    }

    error_log("[voxi][sms] SMS queued/skipped (no active SMS_BY_TOKEN / ROCKETSMS credentials) to +{$digits}: {$messageText}");
    return false;
}

/**
 * Отправка клиентской SMS-визитки звонящему абоненту СТРОГО через собственные ключи клиента
 * (SMS.by или RocketSMS.by). Никогда не использует глобальный баланс/токен платформы из .env.
 */
function voxi_send_client_sms(string $phoneRaw, string $messageText, array $clientConfig): bool
{
    $digits = preg_replace('/\D+/', '', $phoneRaw) ?? '';
    if (strlen($digits) < 9 || trim($messageText) === '') {
        return false;
    }

    $provider = strtolower(trim((string)($clientConfig['provider'] ?? 'sms_by')));
    $apiKey = trim((string)($clientConfig['apiKey'] ?? ''));
    $apiLogin = trim((string)($clientConfig['apiLogin'] ?? ''));
    $senderName = trim((string)($clientConfig['senderName'] ?? 'Voxi'));
    if ($senderName === '') {
        $senderName = 'Voxi';
    }

    if ($provider === 'sms_by') {
        if ($apiKey === '') {
            error_log("[voxi][client-sms] Skipped SMS.by caller follow-up for +{$digits}: client apiKey is empty");
            return false;
        }
        $qs = http_build_query([
            'token' => $apiKey,
            'message' => $messageText,
            'phone' => $digits,
        ]);
        $ch = curl_init("https://app.sms.by/api/v1/sendQuickSMS?{$qs}");
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 6,
            CURLOPT_CONNECTTIMEOUT => 3,
        ]);
        $resp = @curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        unset($ch);
        $decoded = is_string($resp) ? json_decode($resp, true) : null;
        return $code >= 200 && $code < 300 && empty($decoded['error']);
    }

    if ($provider === 'rocketsms') {
        if ($apiLogin === '' || $apiKey === '') {
            error_log("[voxi][client-sms] Skipped RocketSMS caller follow-up for +{$digits}: client credentials are empty");
            return false;
        }
        $ch = curl_init('https://api.rocketsms.by/simple/send');
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 6,
            CURLOPT_CONNECTTIMEOUT => 3,
            CURLOPT_POSTFIELDS => http_build_query([
                'username' => $apiLogin,
                'password' => $apiKey,
                'phone' => $digits,
                'text' => $messageText,
                'sender' => $senderName,
            ]),
        ]);
        $resp = @curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        unset($ch);
        $decoded = is_string($resp) ? json_decode($resp, true) : null;
        return $code >= 200 && $code < 300 && empty($decoded['error']);
    }

    error_log("[voxi][client-sms] Unsupported caller SMS provider '{$provider}'");
    return false;
}

/**
 * Генерация и проверка криптографического токена оплаты счёта в 1 клик из SMS.
 */
function voxi_generate_invoice_pay_token(string $invoiceId, string $userId): string
{
    global $VOXI_CONFIG;
    $secret = (string)($VOXI_CONFIG['bepaid_secret_key'] ?? '')
        . '|' . (string)($VOXI_CONFIG['db_pass'] ?? '')
        . '|' . (string)($VOXI_CONFIG['admin_master_pin'] ?? '')
        . '|voxi_1click_pay_v2';
    return substr(hash_hmac('sha256', "{$invoiceId}|{$userId}", $secret), 0, 24);
}

function voxi_verify_invoice_pay_token(string $invoiceId, string $userId, string $providedToken): bool
{
    if ($invoiceId === '' || $userId === '' || strlen($providedToken) !== 24) {
        return false;
    }
    $expected = voxi_generate_invoice_pay_token($invoiceId, $userId);
    return hash_equals($expected, strtolower($providedToken));
}

function voxi_public_site_base_url(): string
{
    global $VOXI_CONFIG;
    $configured = rtrim(trim((string)($VOXI_CONFIG['public_site_url'] ?? '')), '/');
    if ($configured !== '') {
        return $configured;
    }
    $rawHost = trim((string)($_SERVER['HTTP_HOST'] ?? 'voxi.by'));
    $hostWithoutPort = strtolower((string)explode(':', $rawHost)[0]);
    if ($hostWithoutPort === 'localhost' || $hostWithoutPort === '127.0.0.1') {
        return "http://{$rawHost}";
    }
    if (in_array($hostWithoutPort, ['voxi.by', 'www.voxi.by'], true)) {
        return "https://{$rawHost}";
    }
    return 'https://voxi.by';
}

/**
 * Немедленно завершает HTTP-ответ клиенту/вебхуку, позволяя доделать отправку в Telegram / SMS / CRM в фоне.
 */
function voxi_finish_http_response(array $payload, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate');
    $json = (string)json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    header('Content-Length: ' . strlen($json));
    header('Connection: close');
    echo $json;
    if (function_exists('litespeed_finish_request')) {
        @litespeed_finish_request();
    } elseif (function_exists('fastcgi_finish_request')) {
        @fastcgi_finish_request();
    } else {
        @ob_end_flush();
        @flush();
    }
}

/**
 * Проверка наличия реквизитов авторизации Voximplant Platform API.
 */
function voxi_voximplant_is_configured(array $cfg): bool
{
    $accountId = trim((string)($cfg['voximplant_account_id'] ?? ''));
    if ($accountId === '') {
        return false;
    }
    $apiKey = trim((string)($cfg['voximplant_api_key'] ?? ''));
    $keyId = trim((string)($cfg['voximplant_key_id'] ?? ''));
    $privKey = trim((string)($cfg['voximplant_private_key'] ?? ''));
    return $apiKey !== '' || ($keyId !== '' && $privKey !== '');
}

/**
 * Генерация JWT RS256 токена сервисного аккаунта Voximplant на чистом PHP (без Composer).
 */
function voxi_voximplant_build_jwt(string $accountId, string $keyId, string $privateKeyRaw): ?string
{
    $pem = str_replace('\\n', "\n", trim($privateKeyRaw));
    if (!str_contains($pem, 'BEGIN')) {
        $decoded = base64_decode($pem, true);
        if (is_string($decoded) && str_contains($decoded, 'BEGIN')) {
            $pem = $decoded;
        }
    }
    $b64url = static fn(string $data): string => rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    $now = time();
    $header = $b64url((string)json_encode(['alg' => 'RS256', 'typ' => 'JWT', 'kid' => $keyId]));
    $payload = $b64url((string)json_encode([
        'iss' => (int)$accountId,
        'iat' => $now - 10,
        'exp' => $now + 300,
    ]));
    $signingInput = "{$header}.{$payload}";
    $signature = '';
    $pkey = @openssl_pkey_get_private($pem);
    if ($pkey === false) {
        return null;
    }
    $ok = @openssl_sign($signingInput, $signature, $pkey, OPENSSL_ALGO_SHA256);
    if (!$ok) {
        return null;
    }
    return "{$signingInput}." . $b64url($signature);
}

/**
 * Вызов метода Voximplant Management API (CreateSipRegistration, UpdateSipRegistration, BindSipRegistration, GetSipRegistrations).
 *
 * @return array{ok: bool, status: int, data: array<string, mixed>, error: ?string}
 */
function voxi_voximplant_api_request(array $cfg, string $method, array $params = []): array
{
    $baseUrl = rtrim(trim((string)($cfg['voximplant_api_url'] ?? 'https://api.voximplant.com/platform_api')), '/');
    $accountId = trim((string)($cfg['voximplant_account_id'] ?? ''));
    $apiKey = trim((string)($cfg['voximplant_api_key'] ?? ''));
    $keyId = trim((string)($cfg['voximplant_key_id'] ?? ''));
    $privKey = trim((string)($cfg['voximplant_private_key'] ?? ''));

    if ($accountId === '') {
        return ['ok' => false, 'status' => 400, 'data' => [], 'error' => 'VOXIMPLANT_ACCOUNT_ID не задан в .env'];
    }

    $params['account_id'] = $accountId;
    $headers = ['Accept: application/json'];

    if ($keyId !== '' && $privKey !== '') {
        $jwt = voxi_voximplant_build_jwt($accountId, $keyId, $privKey);
        if ($jwt === null) {
            return ['ok' => false, 'status' => 500, 'data' => [], 'error' => 'Не удалось подписать JWT сервисного ключа Voximplant (проверьте VOXIMPLANT_PRIVATE_KEY)'];
        }
        $headers[] = "Authorization: Bearer {$jwt}";
    } elseif ($apiKey !== '') {
        $params['api_key'] = $apiKey;
    } else {
        return ['ok' => false, 'status' => 400, 'data' => [], 'error' => 'Не задан VOXIMPLANT_API_KEY или сервисный ключ (VOXIMPLANT_KEY_ID + VOXIMPLANT_PRIVATE_KEY)'];
    }

    $ch = curl_init("{$baseUrl}/" . rawurlencode($method));
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_POSTFIELDS => http_build_query($params),
    ]);
    $raw = @curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlErr = curl_error($ch);
    unset($ch);

    if ($raw === false) {
        return ['ok' => false, 'status' => 502, 'data' => [], 'error' => 'Ошибка соединения с Voximplant API: ' . $curlErr];
    }

    $decoded = json_decode((string)$raw, true);
    if (!is_array($decoded)) {
        return ['ok' => false, 'status' => $httpCode ?: 502, 'data' => [], 'error' => "Некорректный ответ Voximplant API (HTTP {$httpCode})"];
    }

    if (!empty($decoded['error'])) {
        $errMsg = is_array($decoded['error'])
            ? (string)($decoded['error']['msg'] ?? json_encode($decoded['error'], JSON_UNESCAPED_UNICODE))
            : (string)$decoded['error'];
        return ['ok' => false, 'status' => $httpCode ?: 400, 'data' => $decoded, 'error' => $errMsg];
    }

    return ['ok' => ($httpCode >= 200 && $httpCode < 300), 'status' => $httpCode, 'data' => $decoded, 'error' => null];
}

/**
 * Единая авторизация мастер-администратора (#admin) с поддержкой отзыва токенов (admin_logout).
 */
function voxi_get_admin_hmac_token(array $cfg, ?int $expiresAt = null): string
{
    $pin = trim((string)($cfg['admin_master_pin'] ?? ''));
    if ($pin === '') {
        return '';
    }
    $exp = $expiresAt ?? (time() + 12 * 3600);
    $secret = $pin . '|' . (string)($cfg['db_pass'] ?? '') . '|voxi_master_admin_salt';
    $sig = hash_hmac('sha256', "voxi_admin_panel_session_v2|{$exp}", $secret);
    return "{$exp}.{$sig}";
}

function voxi_admin_revoked_tokens_file(): string
{
    return rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'voxi_admin_revoked_tokens.json';
}

function voxi_is_admin_token_revoked(string $token): bool
{
    if ($token === '') {
        return false;
    }
    $file = voxi_admin_revoked_tokens_file();
    if (!is_file($file)) {
        return false;
    }
    $raw = @file_get_contents($file);
    if (!is_string($raw) || $raw === '') {
        return false;
    }
    $map = json_decode($raw, true);
    if (!is_array($map)) {
        return false;
    }
    $hash = hash('sha256', $token);
    return isset($map[$hash]) && (int)$map[$hash] >= time();
}

function voxi_revoke_admin_token(string $token): void
{
    $token = trim($token);
    if ($token === '' || !str_contains($token, '.')) {
        return;
    }
    [$expStr] = explode('.', $token, 2);
    $exp = ctype_digit($expStr) ? (int)$expStr : (time() + 12 * 3600);
    $now = time();
    if ($exp < $now) {
        return;
    }
    $file = voxi_admin_revoked_tokens_file();
    $fp = @fopen($file, 'c+');
    if (!is_resource($fp)) {
        return;
    }
    @flock($fp, LOCK_EX);
    $raw = @stream_get_contents($fp);
    $map = is_string($raw) && $raw !== '' ? json_decode($raw, true) : [];
    if (!is_array($map)) {
        $map = [];
    }
    foreach ($map as $k => $v) {
        if ((int)$v < $now) {
            unset($map[$k]);
        }
    }
    $map[hash('sha256', $token)] = $exp;
    @ftruncate($fp, 0);
    @rewind($fp);
    @fwrite($fp, (string)json_encode($map));
    @fflush($fp);
    @flock($fp, LOCK_UN);
    @fclose($fp);
}

function voxi_set_admin_cookie(string $token, int $ttlSeconds = 43200): void
{
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');

    setcookie('voxi_admin_session', $token, [
        'expires' => time() + $ttlSeconds,
        'path' => '/',
        'secure' => $isHttps,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function voxi_clear_admin_cookie(): void
{
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');

    setcookie('voxi_admin_session', '', [
        'expires' => time() - 3600,
        'path' => '/',
        'secure' => $isHttps,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function voxi_extract_admin_token(array $body = []): string
{
    $cookieTok = trim((string)($_COOKIE['voxi_admin_session'] ?? ''));
    if ($cookieTok !== '' && str_contains($cookieTok, '.')) {
        return $cookieTok;
    }
    $headerTok = trim((string)($_SERVER['HTTP_X_ADMIN_TOKEN'] ?? ''));
    if ($headerTok !== '' && str_contains($headerTok, '.')) {
        return $headerTok;
    }
    $bodyTok = trim((string)($body['adminToken'] ?? ''));
    if ($bodyTok !== '' && str_contains($bodyTok, '.')) {
        return $bodyTok;
    }
    return '';
}

function voxi_verify_admin_request(array $cfg, array $body = [], bool $allowPin = true): bool
{
    $masterPin = trim((string)($cfg['admin_master_pin'] ?? ''));
    if ($masterPin === '') {
        return false;
    }
    $provided = voxi_extract_admin_token($body);
    if ($provided !== '' && str_contains($provided, '.')) {
        if (voxi_is_admin_token_revoked($provided)) {
            return false;
        }
        [$expStr, $sig] = explode('.', $provided, 2);
        if (ctype_digit($expStr) && (int)$expStr >= time()) {
            $expected = voxi_get_admin_hmac_token($cfg, (int)$expStr);
            if ($expected !== '' && hash_equals($expected, "{$expStr}.{$sig}")) {
                return true;
            }
        }
    }
    if ($allowPin) {
        $pin = trim((string)($_SERVER['HTTP_X_ADMIN_PIN'] ?? ($body['pin'] ?? '')));
        if ($pin !== '' && hash_equals($masterPin, $pin)) {
            return true;
        }
    }
    return false;
}

require_once __DIR__ . '/billing_helpers.php';
