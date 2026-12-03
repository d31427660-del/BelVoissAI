<?php
declare(strict_types=1);

/**
 * Cron-скрипт ежемесячного биллинга Voxi.by:
 * Рекомендуемое расписание в ISPmanager:
 *   5 0 * * * curl -fsS -H "X-Cron-Secret: ВАШ_CRON_SECRET" "https://voxi.by/api/cron-billing" >/dev/null
 * (1-го числа в 00:05 закрывает прошлый месяц и выставляет счета со сроком 7 дней;
 *  в остальные дни проверяет просрочку > 7 дней и ставит неплательщиков на паузу).
 */

require_once __DIR__ . '/bootstrap.php';

$isCli = (PHP_SAPI === 'cli');
$providedHeader = trim((string)($_SERVER['HTTP_X_CRON_SECRET'] ?? ''));
$expectedCron = trim((string)voxi_env(['CRON_SECRET'], ''));
$expectedVoiceSecret = trim((string)($VOXI_CONFIG['voice_webhook_secret'] ?? ''));

$authorized = $isCli;
if (!$authorized && $providedHeader !== '') {
    if ($expectedCron !== '' && hash_equals($expectedCron, $providedHeader)) {
        $authorized = true;
    } elseif ($expectedVoiceSecret !== '' && hash_equals($expectedVoiceSecret, $providedHeader)) {
        $authorized = true;
    }
}

if (!$authorized) {
    voxi_json(['ok' => false, 'error' => 'Unauthorized cron secret (use X-Cron-Secret header or CLI)'], 401);
}

if (!voxi_is_db_configured($VOXI_CONFIG)) {
    voxi_json(['ok' => false, 'error' => 'Database not configured'], 503);
}

try {
    $pdo = voxi_get_pdo($VOXI_CONFIG);
    $result = voxi_close_month_and_check_overdue($pdo);

    // Автоматическая очистка журналов и расшифровок звонков старше 90 дней (Закон РБ № 99-З)
    $purgedLogs = 0;
    try {
        $stmtPurge = $pdo->prepare('DELETE FROM call_logs WHERE call_timestamp < DATE_SUB(NOW(), INTERVAL 90 DAY)');
        $stmtPurge->execute();
        $purgedLogs = $stmtPurge->rowCount();
    } catch (Throwable $purgeErr) {
        error_log('[voxi][cron-retention] ' . $purgeErr->getMessage());
    }

    if ($result['closedCount'] > 0 || $result['overdueSuspendedCount'] > 0) {
        @voxi_notify_admin_telegram(
            "📆 <b>Авто-биллинг Voxi.by</b>\n\n"
            . "🧾 Выставлено счетов за месяц: <b>{$result['closedCount']}</b>\n"
            . "⏸ Приостановлено за просрочку (&gt;7 дн): <b>{$result['overdueSuspendedCount']}</b>"
        );
    }

    voxi_json([
        'ok' => true,
        'closedCount' => $result['closedCount'],
        'overdueSuspendedCount' => $result['overdueSuspendedCount'],
        'runAt' => date('Y-m-d H:i:s'),
    ]);
} catch (Throwable $e) {
    error_log('[voxi][cron-billing] ' . $e->getMessage());
    voxi_json(['ok' => false, 'error' => 'Cron billing error'], 500);
}
