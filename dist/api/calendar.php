<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
require_once __DIR__ . '/calendar_helpers.php';
voxi_csrf_guard();

if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'POST') {
    header('Allow: POST');
    voxi_json(['error' => 'Method Not Allowed'], 405);
}

$body = voxi_read_json_body();

// Доступ разрешён как авторизованному пользователю, так и мастер-администратору (#admin)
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
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация'], 401);
    }
}

voxi_enforce_rate_limit('calendar', 25, 60);

$action = trim((string)($body['action'] ?? 'check_slots'));
$platform = trim((string)($body['platform'] ?? 'yclients'));
$companyId = trim((string)($body['companyId'] ?? ''));
$partnerToken = trim((string)($body['partnerToken'] ?? ''));

if ($platform !== 'yclients' && $platform !== 'google_calendar') {
    voxi_json(['ok' => false, 'error' => 'Поддерживаются только YCLIENTS и Google Calendar'], 400);
}

if ($companyId === '' || $partnerToken === '') {
    voxi_json([
        'ok' => false,
        'configured' => false,
        'error' => $platform === 'google_calendar'
            ? 'Укажите Calendar ID и OAuth2 Access Token для Google Calendar'
            : 'Укажите ID филиала и Partner/User Token для YCLIENTS',
    ], 400);
}

if ($action === 'test_connection') {
    if ($platform === 'yclients') {
        $res = voxi_calendar_http_json(
            'https://api.yclients.com/api/v1/book_staff/' . rawurlencode($companyId),
            'GET',
            [
                "Authorization: Bearer {$partnerToken}",
                'Accept: application/vnd.yclients.v2+json',
                'Content-Type: application/json',
            ]
        );
        if ($res['status'] >= 200 && $res['status'] < 300 && !empty($res['data']['success'])) {
            $staff = is_array($res['data']['data'] ?? null) ? $res['data']['data'] : [];
            voxi_json([
                'ok' => true,
                'platform' => 'yclients',
                'staffCount' => count($staff),
                'message' => 'YCLIENTS подключён. Найдено специалистов: ' . count($staff),
            ]);
        }
        $msg = (string)($res['data']['meta']['message'] ?? $res['error'] ?? ('HTTP ' . $res['status']));
        voxi_json(['ok' => false, 'error' => "Ошибка YCLIENTS: {$msg}"], 400);
    }

    $res = voxi_calendar_http_json(
        'https://www.googleapis.com/calendar/v3/calendars/' . rawurlencode($companyId),
        'GET',
        [
            "Authorization: Bearer {$partnerToken}",
            'Accept: application/json',
        ]
    );
    if ($res['status'] >= 200 && $res['status'] < 300 && !empty($res['data']['id'])) {
        $summary = (string)($res['data']['summary'] ?? $companyId);
        voxi_json([
            'ok' => true,
            'platform' => 'google_calendar',
            'summary' => $summary,
            'message' => "Google Calendar подключён: «{$summary}»",
        ]);
    }
    $msg = (string)($res['data']['error']['message'] ?? $res['error'] ?? ('HTTP ' . $res['status']));
    voxi_json(['ok' => false, 'error' => "Ошибка Google Calendar: {$msg}"], 400);
}

if ($action === 'check_slots') {
    $res = voxi_calendar_check_slots(
        $platform,
        $companyId,
        $partnerToken,
        (string)($body['isoDate'] ?? ''),
        (int)($body['staffId'] ?? 0)
    );
    $status = (int)($res['status'] ?? 200);
    unset($res['status']);
    voxi_json($res, $status);
}

if ($action === 'book_slot') {
    $res = voxi_calendar_book_slot(
        $platform,
        $companyId,
        $partnerToken,
        (string)($body['isoDate'] ?? ''),
        (string)($body['time'] ?? '18:30'),
        (string)($body['clientName'] ?? 'Клиент Voxi.by'),
        (string)($body['phone'] ?? ''),
        (string)($body['service'] ?? 'Консультация / Запись'),
        (int)($body['staffId'] ?? 0)
    );
    $status = (int)($res['status'] ?? 200);
    unset($res['status']);
    voxi_json($res, $status);
}

voxi_json(['ok' => false, 'error' => 'Unknown action'], 400);
