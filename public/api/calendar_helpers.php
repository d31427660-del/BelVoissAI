<?php
declare(strict_types=1);

/**
 * Общие серверные функции проверки свободных окон и записи в YCLIENTS / Google Calendar.
 * Используются как при проверке из #admin (/api/calendar), так и прямо во время живого
 * телефонного разговора через голосовой вебхук (/api/voice-webhook).
 */

/**
 * Преобразует входной токен Google Calendar в валидный Bearer Access Token:
 * 1) если передан JSON сервисного аккаунта Google (или base64 от него) — подписывает JWT RS256 и кэширует токен на 50 мин;
 * 2) если поле пустое, но в .env задан GOOGLE_SERVICE_ACCOUNT_JSON — использует глобальный сервисный аккаунт платформы;
 * 3) иначе использует переданную строку как готовый OAuth2 Bearer Token (обратная совместимость).
 *
 * @return array{ok: bool, token: string, error?: string}
 */
function voxi_google_resolve_access_token(string $rawTokenOrJson): array
{
    global $VOXI_CONFIG;
    $raw = trim($rawTokenOrJson);
    if ($raw === '') {
        $raw = trim((string)($VOXI_CONFIG['google_service_account_json'] ?? ''));
    }
    if ($raw === '') {
        return ['ok' => false, 'token' => '', 'error' => 'Не задан Google Service Account JSON (в .env или в настройках клиента)'];
    }

    $sa = null;
    if (str_starts_with($raw, '{')) {
        $decoded = json_decode($raw, true);
        if (is_array($decoded) && !empty($decoded['client_email']) && !empty($decoded['private_key'])) {
            $sa = $decoded;
        }
    } else {
        $b64Decoded = base64_decode($raw, true);
        if (is_string($b64Decoded) && str_starts_with(trim($b64Decoded), '{')) {
            $decoded = json_decode($b64Decoded, true);
            if (is_array($decoded) && !empty($decoded['client_email']) && !empty($decoded['private_key'])) {
                $sa = $decoded;
            }
        }
    }

    // Обратная совместимость: обычный OAuth2 Access Token
    if ($sa === null) {
        return ['ok' => true, 'token' => $raw];
    }

    $clientEmail = trim((string)$sa['client_email']);
    $privateKey = str_replace('\\n', "\n", trim((string)$sa['private_key']));
    $tokenUri = trim((string)($sa['token_uri'] ?? 'https://oauth2.googleapis.com/token')) ?: 'https://oauth2.googleapis.com/token';

    $cacheKey = substr(hash('sha256', "gcal_sa|{$clientEmail}|{$tokenUri}"), 0, 20);
    $cacheFile = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . "voxi_{$cacheKey}.json";
    if (is_file($cacheFile)) {
        $cached = json_decode((string)@file_get_contents($cacheFile), true);
        if (is_array($cached) && !empty($cached['access_token']) && (int)($cached['expires_at'] ?? 0) > time() + 120) {
            return ['ok' => true, 'token' => (string)$cached['access_token']];
        }
    }

    $b64url = static fn(string $data): string => rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    $now = time();
    $header = $b64url((string)json_encode(['alg' => 'RS256', 'typ' => 'JWT']));
    $claims = $b64url((string)json_encode([
        'iss' => $clientEmail,
        'scope' => 'https://www.googleapis.com/auth/calendar',
        'aud' => $tokenUri,
        'iat' => $now - 10,
        'exp' => $now + 3600,
    ]));
    $signingInput = "{$header}.{$claims}";
    $pkey = @openssl_pkey_get_private($privateKey);
    if ($pkey === false) {
        return ['ok' => false, 'token' => '', 'error' => 'Некорректный private_key в Google Service Account JSON'];
    }
    $signature = '';
    if (!@openssl_sign($signingInput, $signature, $pkey, OPENSSL_ALGO_SHA256)) {
        return ['ok' => false, 'token' => '', 'error' => 'Ошибка подписи JWT для Google Service Account'];
    }
    $jwt = "{$signingInput}." . $b64url($signature);

    $ch = curl_init($tokenUri);
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 6,
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4,
        CURLOPT_HTTPHEADER => ['Content-Type: application/x-www-form-urlencoded'],
        CURLOPT_POSTFIELDS => http_build_query([
            'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            'assertion' => $jwt,
        ]),
    ]);
    $rawResp = curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    unset($ch);

    $tokenData = is_string($rawResp) ? json_decode($rawResp, true) : null;
    $accessToken = is_array($tokenData) ? trim((string)($tokenData['access_token'] ?? '')) : '';
    if ($httpCode < 200 || $httpCode >= 300 || $accessToken === '') {
        $errMsg = is_array($tokenData) ? (string)($tokenData['error_description'] ?? $tokenData['error'] ?? "HTTP {$httpCode}") : "HTTP {$httpCode}";
        return ['ok' => false, 'token' => '', 'error' => "Google OAuth2 ошибка: {$errMsg}"];
    }

    $expiresIn = max(300, (int)($tokenData['expires_in'] ?? 3600));
    @file_put_contents($cacheFile, json_encode([
        'access_token' => $accessToken,
        'expires_at' => time() + $expiresIn,
    ]));
    return ['ok' => true, 'token' => $accessToken];
}

function voxi_calendar_http_json(string $url, string $method = 'GET', array $headers = [], ?array $payload = null): array
{
    $ch = curl_init($url);
    $opts = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 7,
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4,
        CURLOPT_HTTPHEADER => $headers,
    ];
    if ($method === 'POST') {
        $opts[CURLOPT_POST] = true;
        $opts[CURLOPT_POSTFIELDS] = json_encode($payload ?? [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
    curl_setopt_array($ch, $opts);
    $raw = curl_exec($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    unset($ch);

    if ($raw === false) {
        return ['status' => 0, 'error' => $err ?: 'Network error', 'data' => null];
    }
    $decoded = json_decode((string)$raw, true);
    return ['status' => $status, 'error' => null, 'data' => is_array($decoded) ? $decoded : null, 'raw' => $raw];
}

function voxi_normalize_iso_date_input(string $rawDate): string
{
    $trimmed = mb_strtolower(trim($rawDate));
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $trimmed)) {
        return $trimmed;
    }
    if (preg_match('/^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?$/', $trimmed, $m)) {
        $d = str_pad($m[1], 2, '0', STR_PAD_LEFT);
        $mo = str_pad($m[2], 2, '0', STR_PAD_LEFT);
        $y = !empty($m[3]) ? $m[3] : date('Y');
        return "{$y}-{$mo}-{$d}";
    }
    if (str_contains($trimmed, 'послезавтра')) {
        return date('Y-m-d', strtotime('+2 days'));
    }
    if (str_contains($trimmed, 'завтра')) {
        return date('Y-m-d', strtotime('+1 day'));
    }
    if (str_contains($trimmed, 'сегодня')) {
        return date('Y-m-d');
    }
    $ts = @strtotime($trimmed);
    if ($ts !== false && $ts >= strtotime('today')) {
        return date('Y-m-d', $ts);
    }
    return date('Y-m-d', strtotime('+1 day'));
}

/**
 * Кэширует ID первого доступного специалиста YCLIENTS на 10 минут,
 * чтобы во время звонка не делать 2 последовательных HTTP-запроса и отвечать за ~250 мс.
 */
function voxi_yclients_resolve_staff_id(string $companyId, array $headers, int $preferredStaffId = 0): int
{
    if ($preferredStaffId > 0) {
        return $preferredStaffId;
    }
    $cacheKey = substr(hash('sha256', "yc_staff|{$companyId}"), 0, 20);
    $cacheFile = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . "voxi_{$cacheKey}.json";

    if (is_file($cacheFile) && (time() - (int)@filemtime($cacheFile)) < 600) {
        $cached = json_decode((string)@file_get_contents($cacheFile), true);
        if (is_array($cached) && !empty($cached['staffId'])) {
            return (int)$cached['staffId'];
        }
    }

    $staffRes = voxi_calendar_http_json(
        'https://api.yclients.com/api/v1/book_staff/' . rawurlencode($companyId),
        'GET',
        $headers
    );
    if ($staffRes['status'] >= 200 && $staffRes['status'] < 300 && !empty($staffRes['data']['data'][0]['id'])) {
        $resolved = (int)$staffRes['data']['data'][0]['id'];
        @file_put_contents($cacheFile, json_encode(['staffId' => $resolved, 'ts' => time()]));
        return $resolved;
    }
    return 0;
}

function voxi_calendar_check_slots(string $platform, string $companyId, string $partnerToken, string $rawDate, int $staffId = 0): array
{
    $isoDate = voxi_normalize_iso_date_input($rawDate);

    if ($platform === 'yclients') {
        $headers = [
            "Authorization: Bearer {$partnerToken}",
            'Accept: application/vnd.yclients.v2+json',
            'Content-Type: application/json',
        ];
        $resolvedStaffId = voxi_yclients_resolve_staff_id($companyId, $headers, $staffId);
        if ($resolvedStaffId <= 0) {
            return ['ok' => false, 'status' => 400, 'error' => 'Не удалось получить список специалистов YCLIENTS'];
        }

        $timesRes = voxi_calendar_http_json(
            'https://api.yclients.com/api/v1/book_times/' . rawurlencode($companyId) . '/' . $resolvedStaffId . '/' . $isoDate,
            'GET',
            $headers
        );
        if ($timesRes['status'] >= 200 && $timesRes['status'] < 300 && is_array($timesRes['data']['data'] ?? null)) {
            $slots = [];
            foreach ($timesRes['data']['data'] as $item) {
                $t = (string)($item['time'] ?? '');
                if ($t !== '') {
                    $slots[] = substr($t, 0, 5);
                }
            }
            return [
                'ok' => true,
                'status' => 200,
                'isLiveApi' => true,
                'platform' => 'yclients',
                'isoDate' => $isoDate,
                'staffId' => $resolvedStaffId,
                'availableSlots' => array_values(array_unique($slots)),
            ];
        }
        $msg = (string)($timesRes['data']['meta']['message'] ?? $timesRes['error'] ?? ('HTTP ' . $timesRes['status']));
        return ['ok' => false, 'status' => 502, 'error' => "Ошибка YCLIENTS book_times: {$msg}"];
    }

    if ($platform === 'google_calendar') {
        $tokRes = voxi_google_resolve_access_token($partnerToken);
        if (!$tokRes['ok']) {
            return ['ok' => false, 'status' => 400, 'error' => $tokRes['error'] ?? 'Google Calendar auth error'];
        }
        $bearer = $tokRes['token'];
        $fbRes = voxi_calendar_http_json(
            'https://www.googleapis.com/calendar/v3/freeBusy',
            'POST',
            [
                "Authorization: Bearer {$bearer}",
                'Content-Type: application/json',
                'Accept: application/json',
            ],
            [
                'timeMin' => "{$isoDate}T00:00:00+03:00",
                'timeMax' => "{$isoDate}T23:59:59+03:00",
                'timeZone' => 'Europe/Minsk',
                'items' => [['id' => $companyId]],
            ]
        );

        if ($fbRes['status'] < 200 || $fbRes['status'] >= 300 || !is_array($fbRes['data']['calendars'] ?? null)) {
            $msg = (string)($fbRes['data']['error']['message'] ?? $fbRes['error'] ?? ('HTTP ' . $fbRes['status']));
            return ['ok' => false, 'status' => 502, 'error' => "Ошибка Google Calendar freeBusy: {$msg}"];
        }

        $calData = $fbRes['data']['calendars'][$companyId] ?? reset($fbRes['data']['calendars']);
        $busyRanges = is_array($calData['busy'] ?? null) ? $calData['busy'] : [];

        $candidateTimes = ['09:00', '10:30', '12:00', '13:30', '15:00', '16:30', '18:00', '19:30'];
        $availableSlots = [];
        foreach ($candidateTimes as $timeStr) {
            $slotStart = strtotime("{$isoDate} {$timeStr}:00 Europe/Minsk");
            $slotEnd = $slotStart + 3600;
            $isBusy = false;
            foreach ($busyRanges as $b) {
                $bStart = strtotime((string)($b['start'] ?? ''));
                $bEnd = strtotime((string)($b['end'] ?? ''));
                if ($bStart && $bEnd && $slotStart < $bEnd && $slotEnd > $bStart) {
                    $isBusy = true;
                    break;
                }
            }
            if (!$isBusy) {
                $availableSlots[] = $timeStr;
            }
        }

        return [
            'ok' => true,
            'status' => 200,
            'isLiveApi' => true,
            'platform' => 'google_calendar',
            'isoDate' => $isoDate,
            'availableSlots' => $availableSlots,
        ];
    }

    return ['ok' => false, 'status' => 400, 'error' => 'Поддерживаются только YCLIENTS и Google Calendar'];
}

function voxi_calendar_book_slot(
    string $platform,
    string $companyId,
    string $partnerToken,
    string $rawDate,
    string $rawTime,
    string $clientName,
    string $phone,
    string $service,
    int $staffId = 0
): array {
    $isoDate = voxi_normalize_iso_date_input($rawDate);
    $time = preg_match('/^\d{2}:\d{2}$/', trim($rawTime)) ? trim($rawTime) : '15:00';
    $safeName = trim($clientName) !== '' ? trim($clientName) : 'Клиент Voxi.by';
    $safeService = trim($service) !== '' ? trim($service) : 'Консультация / Запись';

    if ($platform === 'yclients') {
        $headers = [
            "Authorization: Bearer {$partnerToken}",
            'Accept: application/vnd.yclients.v2+json',
            'Content-Type: application/json',
        ];
        $resolvedStaffId = voxi_yclients_resolve_staff_id($companyId, $headers, $staffId);
        $res = voxi_calendar_http_json(
            'https://api.yclients.com/api/v1/book_record/' . rawurlencode($companyId),
            'POST',
            $headers,
            [
                'phone' => $phone,
                'fullname' => $safeName,
                'email' => '',
                'comment' => "Запись через ИИ-администратора Voxi.by ({$safeService})",
                'appointments' => [
                    [
                        'id' => 1,
                        'services' => [],
                        'staff_id' => $resolvedStaffId,
                        'datetime' => "{$isoDate} {$time}:00",
                    ],
                ],
            ]
        );
        if ($res['status'] >= 200 && $res['status'] < 300 && !empty($res['data']['success'])) {
            $recordId = (int)($res['data']['data'][0]['record_id'] ?? 0);
            return [
                'ok' => true,
                'status' => 200,
                'isLiveApi' => true,
                'recordId' => $recordId,
                'bookingCode' => 'YC-' . ($recordId ?: random_int(1000, 9999)),
                'isoDate' => $isoDate,
                'time' => $time,
                'message' => "Запись создана в YCLIENTS на {$isoDate} в {$time}",
            ];
        }
        $msg = (string)($res['data']['meta']['message'] ?? $res['error'] ?? ('HTTP ' . $res['status']));
        return ['ok' => false, 'status' => 502, 'error' => "Не удалось создать запись в YCLIENTS: {$msg}"];
    }

    if ($platform === 'google_calendar') {
        $tokRes = voxi_google_resolve_access_token($partnerToken);
        if (!$tokRes['ok']) {
            return ['ok' => false, 'status' => 400, 'error' => $tokRes['error'] ?? 'Google Calendar auth error'];
        }
        $bearer = $tokRes['token'];
        $startTs = strtotime("{$isoDate} {$time}:00 Europe/Minsk");
        $endIso = date('Y-m-d\TH:i:sP', $startTs + 3600);
        $startIso = date('Y-m-d\TH:i:sP', $startTs);

        $res = voxi_calendar_http_json(
            'https://www.googleapis.com/calendar/v3/calendars/' . rawurlencode($companyId) . '/events',
            'POST',
            [
                "Authorization: Bearer {$bearer}",
                'Content-Type: application/json',
                'Accept: application/json',
            ],
            [
                'summary' => "{$safeService} — {$safeName}",
                'description' => "Клиент: {$safeName}\nТелефон: {$phone}\nУслуга: {$safeService}\nИсточник: Voxi.by",
                'start' => ['dateTime' => $startIso, 'timeZone' => 'Europe/Minsk'],
                'end' => ['dateTime' => $endIso, 'timeZone' => 'Europe/Minsk'],
            ]
        );
        if ($res['status'] >= 200 && $res['status'] < 300 && !empty($res['data']['id'])) {
            return [
                'ok' => true,
                'status' => 200,
                'isLiveApi' => true,
                'bookingCode' => (string)$res['data']['id'],
                'isoDate' => $isoDate,
                'time' => $time,
                'message' => "Событие создано в Google Calendar на {$isoDate} в {$time}",
            ];
        }
        $msg = (string)($res['data']['error']['message'] ?? $res['error'] ?? ('HTTP ' . $res['status']));
        return ['ok' => false, 'status' => 502, 'error' => "Не удалось создать событие в Google Calendar: {$msg}"];
    }

    return ['ok' => false, 'status' => 400, 'error' => 'Поддерживаются только YCLIENTS и Google Calendar'];
}
