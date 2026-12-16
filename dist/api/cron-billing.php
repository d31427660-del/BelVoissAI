<?php
declare(strict_types=1);

// Cron-скрипт ежемесячного биллинга, очистки 90-дневных логов (99-З) и мониторинга SIP-регистраций Voxi.by:
// Рекомендуемое расписание в ISPmanager (все операции идемпотентны):
//   */15 * * * * curl -fsS -H "X-Cron-Secret: ВАШ_CRON_SECRET" "https://voxi.by/api/cron-billing" >/dev/null
// - 1-го числа закрывает прошлый месяц и выставляет счета со сроком 7 дней;
// - Ежедневно проверяет просрочку > 7 дней и ставит неплательщиков на паузу;
// - Удаляет call_logs старше 90 дней по Закону РБ № 99-З;
// - Проверяет статус активных SIP-регистраций в Voximplant (GetSipRegistrations) и шлёт алерт в Telegram при обрыве.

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

    // Мониторинг активных SIP-регистраций через Voximplant Platform API (GetSipRegistrations)
    $sipChecked = 0;
    $sipBroken = [];
    if (voxi_voximplant_is_configured($VOXI_CONFIG)) {
        try {
            $stmtActiveSip = $pdo->query(
                "SELECT u.id AS user_id, u.company_name, a.vox_sip_registration_id, i.sip_status
                 FROM users u
                 INNER JOIN assistants a ON a.user_id = u.id
                 LEFT JOIN integrations i ON i.user_id = u.id
                 WHERE u.billing_status <> 'suspended'
                   AND a.is_active = 1
                   AND a.vox_sip_registration_id IS NOT NULL
                   AND TRIM(a.vox_sip_registration_id) <> ''"
            );
            $activeSipRows = $stmtActiveSip ? $stmtActiveSip->fetchAll() : [];
            if (!empty($activeSipRows)) {
                $voxRes = voxi_voximplant_api_request($VOXI_CONFIG, 'GetSipRegistrations', ['count' => 200]);
                if (!empty($voxRes['ok']) && isset($voxRes['data']['result']) && is_array($voxRes['data']['result'])) {
                    $regMap = [];
                    foreach ($voxRes['data']['result'] as $reg) {
                        if (is_array($reg) && isset($reg['sip_registration_id'])) {
                            $regMap[(string)$reg['sip_registration_id']] = $reg;
                        }
                    }

                    $stmtUpdateSip = $pdo->prepare('UPDATE integrations SET sip_status = ?, updated_at = NOW() WHERE user_id = ?');
                    foreach ($activeSipRows as $row) {
                        $sipChecked++;
                        $regId = trim((string)$row['vox_sip_registration_id']);
                        $uid = (string)$row['user_id'];
                        $reg = $regMap[$regId] ?? null;

                        $statusCode = is_array($reg) ? (int)($reg['status_code'] ?? 0) : 0;
                        $errMsg = is_array($reg) ? trim((string)($reg['error_message'] ?? '')) : 'Регистрация не найдена в Voximplant';
                        $isHealthy = is_array($reg) && $errMsg === '' && ($statusCode === 200 || !empty($reg['successful']));

                        if ($isHealthy) {
                            if ((string)($row['sip_status'] ?? '') !== 'connected') {
                                $stmtUpdateSip->execute(['connected', $uid]);
                            }
                        } else {
                            if ((string)($row['sip_status'] ?? '') !== 'error') {
                                $stmtUpdateSip->execute(['error', $uid]);
                            }
                            $sipBroken[] = [
                                'userId' => $uid,
                                'companyName' => (string)($row['company_name'] ?: 'Клиент'),
                                'regId' => $regId,
                                'statusCode' => $statusCode,
                                'error' => $errMsg !== '' ? $errMsg : "SIP {$statusCode}",
                            ];
                        }
                    }
                }
            }
        } catch (Throwable $sipErr) {
            error_log('[voxi][cron-sip-health] ' . $sipErr->getMessage());
        }
    }

    if (!empty($sipBroken)) {
        // Дедупликация алерта на 2 часа для того же набора упавших SIP-линий
        $alertSig = hash('sha256', implode('|', array_map(static fn($b) => $b['regId'] . ':' . $b['statusCode'], $sipBroken)));
        $alertFile = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . "voxi_sip_alert_{$alertSig}.ok";
        if (!is_file($alertFile) || (time() - (int)@filemtime($alertFile)) >= 7200) {
            @file_put_contents($alertFile, (string)time());
            $lines = [];
            foreach (array_slice($sipBroken, 0, 10) as $b) {
                $comp = htmlspecialchars($b['companyName'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
                $err = htmlspecialchars(mb_substr($b['error'], 0, 120), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
                $lines[] = "• <b>{$comp}</b> (reg #{$b['regId']}): {$err}";
            }
            @voxi_notify_admin_telegram(
                "🚨 <b>Сбой SIP-регистрации в Voximplant (" . count($sipBroken) . ")</b>\n\n"
                . implode("\n", $lines)
                . "\n\nПроверьте пароль/доступность ВАТС клиента в <code>#admin</code>."
            );
        }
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
        'purgedLogs' => $purgedLogs,
        'sipChecked' => $sipChecked,
        'sipBrokenCount' => count($sipBroken),
        'runAt' => date('Y-m-d H:i:s'),
    ]);
} catch (Throwable $e) {
    error_log('[voxi][cron-billing] ' . $e->getMessage());
    voxi_json(['ok' => false, 'error' => 'Cron billing error'], 500);
}
