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

// Доступ разрешён как авторизованному пользователю, так и мастер-администратору (#admin, с проверкой отзыва токена)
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
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация'], 401);
    }
}

voxi_enforce_rate_limit('calendar', 25, 60);

$action = trim((string)($body['action'] ?? 'check_slots'));

if ($isAdmin) {
    $platform = trim((string)($body['platform'] ?? 'yclients'));
    $companyId = trim((string)($body['companyId'] ?? ''));
    $partnerToken = trim((string)($body['partnerToken'] ?? ''));
} else {
    if ($action === 'test_connection') {
        voxi_json(['ok' => false, 'error' => 'Проверка подключения календаря доступна только администратору'], 403);
    }
    $stmtA = $pdo->prepare('SELECT config_json FROM assistants WHERE user_id = ? LIMIT 1');
    $stmtA->execute([(string)$authUser['id']]);
    $aRow = $stmtA->fetch();
    $decoded = (is_array($aRow) && !empty($aRow['config_json'])) ? json_decode((string)$aRow['config_json'], true) : [];
    $yc = (is_array($decoded) && isset($decoded['yclientsConfig']) && is_array($decoded['yclientsConfig'])) ? $decoded['yclientsConfig'] : [];
    if (empty($yc['isEnabled'])) {
        voxi_json(['ok' => false, 'error' => 'Интеграция с календарём не активирована для вашего кабинета'], 403);
    }
    $platform = trim((string)($yc['platform'] ?? ''));
    $companyId = trim((string)($yc['companyId'] ?? ($platform === 'google_calendar' ? ($yc['googleCalendarId'] ?? '') : ($yc['yclientsCompanyId'] ?? ''))));
    $partnerToken = trim((string)($yc['partnerToken'] ?? ($platform === 'google_calendar' ? ($yc['googleOAuthToken'] ?? '') : ($yc['yclientsPartnerToken'] ?? ''))));
    $body['staffId'] = (int)($yc['selectedStaff'] ?? 0);
}

if ($platform !== 'yclients' && $platform !== 'google_calendar') {
    voxi_json(['ok' => false, 'error' => 'Поддерживаются только YCLIENTS и Google Calendar'], 400);
}

$hasGlobalGoogleSa = trim((string)($VOXI_CONFIG['google_service_account_json'] ?? '')) !== '';
if ($companyId === '' || ($partnerToken === '' && !($platform === 'google_calendar' && $hasGlobalGoogleSa))) {
    voxi_json([
        'ok' => false,
        'configured' => false,
        'error' => $platform === 'google_calendar'
            ? 'Укажите Calendar ID (и Service Account JSON либо настройте GOOGLE_SERVICE_ACCOUNT_JSON в .env)'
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

    $tokRes = voxi_google_resolve_access_token($partnerToken);
    if (!$tokRes['ok']) {
        voxi_json(['ok' => false, 'error' => $tokRes['error'] ?? 'Ошибка авторизации Google Calendar'], 400);
    }
    $bearer = $tokRes['token'];
    $res = voxi_calendar_http_json(
        'https://www.googleapis.com/calendar/v3/calendars/' . rawurlencode($companyId),
        'GET',
        [
            "Authorization: Bearer {$bearer}",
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
