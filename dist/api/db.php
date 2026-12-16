<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

/**
 * Загрузка полного состояния личного кабинета пользователя из MySQL (ISPmanager).
 * При $includeSecrets = false вырезает пароли SIP, API-ключи и внутренний systemPrompt.
 */
function voxi_sanitize_bundle_for_client(array $bundle): array
{
    if (isset($bundle['agent']) && is_array($bundle['agent'])) {
        $bundle['agent']['systemPrompt'] = '';
        if (isset($bundle['agent']['yclientsConfig']) && is_array($bundle['agent']['yclientsConfig'])) {
            unset(
                $bundle['agent']['yclientsConfig']['partnerToken'],
                $bundle['agent']['yclientsConfig']['yclientsPartnerToken'],
                $bundle['agent']['yclientsConfig']['googleOAuthToken']
            );
        }
        if (isset($bundle['agent']['callerNotification']) && is_array($bundle['agent']['callerNotification'])) {
            unset(
                $bundle['agent']['callerNotification']['apiKey'],
                $bundle['agent']['callerNotification']['apiLogin'],
                $bundle['agent']['callerNotification']['webhookUrl']
            );
        }
    }

    if (isset($bundle['sipSettings']) && is_array($bundle['sipSettings'])) {
        $sip = $bundle['sipSettings'];
        unset($sip['sipPassword'], $sip['sipLogin'], $sip['sipServer']);
        $bundle['sipSettings'] = $sip;
    }

    if (isset($bundle['telegramSettings']) && is_array($bundle['telegramSettings'])) {
        $tg = $bundle['telegramSettings'];
        unset($tg['botToken']);
        if (!empty($tg['chatId'])) {
            $tg['chatId'] = 'configured';
        }
        $bundle['telegramSettings'] = $tg;
    }

    if (isset($bundle['webhookSettings']) && is_array($bundle['webhookSettings'])) {
        $wh = $bundle['webhookSettings'];
        unset($wh['secretKey'], $wh['webhookUrl']);
        $bundle['webhookSettings'] = $wh;
    }

    return $bundle;
}

function voxi_format_call_log_row(array $r): array
{
    $durSec = (int)($r['duration_seconds'] ?? 0);
    $mins = intdiv($durSec, 60);
    $secs = str_pad((string)($durSec % 60), 2, '0', STR_PAD_LEFT);
    $captured = json_decode((string)($r['captured_data'] ?? '{}'), true);
    $transcript = json_decode((string)($r['transcript'] ?? '[]'), true);
    $tsFormatted = !empty($r['call_timestamp'])
        ? date('Y-m-d H:i', strtotime((string)$r['call_timestamp']))
        : date('Y-m-d H:i');

    $logIdStr = (string)$r['id'];
    $isTestLog = !empty($captured['isTest']) || str_starts_with($logIdStr, 'call-live-') || str_starts_with($logIdStr, 'test-');
    $rawHandled = (string)($captured['handledStatus'] ?? 'new');
    $handledStatus = in_array($rawHandled, ['new', 'in_progress', 'done'], true) ? $rawHandled : 'new';

    return [
        'id' => $logIdStr,
        'isTest' => $isTestLog,
        'handledStatus' => $handledStatus,
        'niche' => $r['niche'] ?: 'driving_school',
        'callerNumber' => (string)$r['caller_number'],
        'callerName' => (string)($r['caller_name'] ?: 'Клиент'),
        'timestamp' => $tsFormatted,
        'durationSeconds' => $durSec,
        'audioDuration' => "{$mins}:{$secs}",
        'costByn' => round((float)($r['cost_byn'] ?? 0), 2),
        'status' => (string)($r['status'] ?: 'consultation'),
        'dealValueByn' => round((float)($r['deal_value_byn'] ?? 0), 2),
        'summary' => (string)($r['summary'] ?? ''),
        'sentiment' => (string)($captured['sentiment'] ?? 'neutral'),
        'tags' => isset($captured['tags']) && is_array($captured['tags']) ? $captured['tags'] : [],
        'followUpSent' => !empty($captured['followUpSent']),
        'followUpChannel' => (string)($captured['followUpChannel'] ?? 'none'),
        'followUpText' => (string)($captured['followUpText'] ?? ''),
        'transferDetails' => isset($captured['transferDetails']) && is_array($captured['transferDetails']) ? $captured['transferDetails'] : null,
        'amdDetails' => isset($captured['amdDetails']) && is_array($captured['amdDetails']) ? $captured['amdDetails'] : null,
        'capturedData' => is_array($captured) ? $captured : [],
        'transcript' => is_array($transcript) ? $transcript : [],
    ];
}

function voxi_load_workspace_bundle(PDO $pdo, array $userRow, bool $includeSecrets = false): array
{
    $userId = (string)$userRow['id'];

    // 1. Ассистент
    $stmtAgent = $pdo->prepare('SELECT * FROM assistants WHERE user_id = ? LIMIT 1');
    $stmtAgent->execute([$userId]);
    $agentRow = $stmtAgent->fetch();
    $agent = null;
    if (is_array($agentRow)) {
        $extra = !empty($agentRow['config_json']) ? json_decode((string)$agentRow['config_json'], true) : [];
        if (!is_array($extra)) {
            $extra = [];
        }
        $agent = array_merge($extra, [
            'id' => (string)$agentRow['id'],
            'name' => (string)$agentRow['name'],
            'niche' => (string)$agentRow['niche'],
            'businessActivity' => (string)($extra['businessActivity'] ?? ($userRow['business_sphere'] ?? '')),
            'voice' => (string)$agentRow['voice'],
            'speechRate' => (float)$agentRow['speech_rate'],
            'formality' => (string)$agentRow['formality'],
            'companyName' => (string)$agentRow['company_name'],
            'city' => (string)$agentRow['city'],
            'address' => (string)($agentRow['address'] ?? ''),
            'phone' => (string)($agentRow['phone'] ?? ''),
            'workingHours' => (string)($agentRow['working_hours'] ?? ''),
            'pricingAndServices' => (string)($agentRow['pricing_and_services'] ?? ''),
            'knowledgeBase' => (string)($agentRow['knowledge_base'] ?? ''),
            'firstMessage' => (string)($agentRow['first_message'] ?? ''),
            'systemPrompt' => (string)($agentRow['system_prompt'] ?? ''),
            'sipRegistrationId' => $agentRow['vox_sip_registration_id'] ?: ($extra['sipRegistrationId'] ?? null),
            'isActive' => (bool)$agentRow['is_active'],
            'updatedAt' => (string)$agentRow['updated_at'],
        ]);
    }

    // 2. Интеграции
    $stmtInt = $pdo->prepare('SELECT * FROM integrations WHERE user_id = ? LIMIT 1');
    $stmtInt->execute([$userId]);
    $intRow = $stmtInt->fetch();
    $sipSettings = null;
    $telegramSettings = null;
    $webhookSettings = null;
    if (is_array($intRow)) {
        if (!empty($intRow['sip_json'])) {
            $decoded = json_decode((string)$intRow['sip_json'], true);
            if (is_array($decoded)) {
                $sipSettings = $decoded;
            }
        }
        if (!empty($intRow['telegram_json'])) {
            $decoded = json_decode((string)$intRow['telegram_json'], true);
            if (is_array($decoded)) {
                $telegramSettings = $decoded;
            }
        }
        if (!empty($intRow['webhook_json'])) {
            $decoded = json_decode((string)$intRow['webhook_json'], true);
            if (is_array($decoded)) {
                $webhookSettings = $decoded;
            }
        }
    }

    // 3. Журнал звонков (последние 50)
    $stmtLogs = $pdo->prepare(
        'SELECT * FROM call_logs WHERE user_id = ? ORDER BY call_timestamp DESC, created_at DESC LIMIT 50'
    );
    $stmtLogs->execute([$userId]);
    $rows = $stmtLogs->fetchAll();
    $callLogs = [];
    foreach ($rows as $r) {
        $callLogs[] = voxi_format_call_log_row($r);
    }

    // Реальные агрегаты KPI из MySQL (без потолка LIMIT 50 и без браузерных тест-звонков)
    $callStats = [
        'totalCalls' => 0,
        'leadsCount' => 0,
        'savedRevenueByn' => 0.0,
    ];
    try {
        $stmtStats = $pdo->prepare(
            "SELECT COUNT(*) AS total_calls,
                    SUM(CASE WHEN status = 'lead_captured' THEN 1 ELSE 0 END) AS leads_count,
                    COALESCE(SUM(deal_value_byn), 0) AS saved_revenue_byn
             FROM call_logs
             WHERE user_id = ?
               AND id NOT LIKE 'call-live-%'
               AND id NOT LIKE 'test-%'"
        );
        $stmtStats->execute([$userId]);
        $sRow = $stmtStats->fetch();
        if (is_array($sRow)) {
            $callStats = [
                'totalCalls' => (int)($sRow['total_calls'] ?? 0),
                'leadsCount' => (int)($sRow['leads_count'] ?? 0),
                'savedRevenueByn' => round((float)($sRow['saved_revenue_byn'] ?? 0), 2),
            ];
        }
    } catch (Throwable) {
        // non-fatal
    }

    // Ленивая проверка закрытия прошлых месяцев и просрочки > 7 дней (не чаще раза в 10 мин)
    $billingMarker = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'voxi_lazy_billing.ok';
    if (!is_file($billingMarker) || (time() - (int)@filemtime($billingMarker)) > 600) {
        @file_put_contents($billingMarker, (string)time());
        try {
            voxi_close_month_and_check_overdue($pdo);
            $stmtRefreshUser = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
            $stmtRefreshUser->execute([$userId]);
            $refreshed = $stmtRefreshUser->fetch();
            if (is_array($refreshed)) {
                $userRow = $refreshed;
            }
        } catch (Throwable $e) {
            // ignore lazy check errors
        }
    }

    $formattedUser = voxi_format_user_session($userRow);
    $formattedUser['billing'] = voxi_build_billing_summary($pdo, $userRow);
    $formattedUser['callStats'] = $callStats;

    $bundle = [
        'user' => $formattedUser,
        'agent' => $agent,
        'sipSettings' => $sipSettings,
        'telegramSettings' => $telegramSettings,
        'webhookSettings' => $webhookSettings,
        'callLogs' => $callLogs,
    ];
    return $includeSecrets ? $bundle : voxi_sanitize_bundle_for_client($bundle);
}

function voxi_issue_session(PDO $pdo, string $userId): string
{
    $rawToken = bin2hex(random_bytes(32));
    $tokenHash = hash('sha256', $rawToken);
    $ip = substr((string)($_SERVER['REMOTE_ADDR'] ?? ''), 0, 64);
    $ua = substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255);

    // Очистка просроченных сессий пользователя
    $pdo->prepare('DELETE FROM user_sessions WHERE user_id = ? AND expires_at <= NOW()')->execute([$userId]);

    $stmt = $pdo->prepare(
        'INSERT INTO user_sessions (user_id, token_hash, ip_address, user_agent, expires_at)
         VALUES (?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 30 DAY))'
    );
    $stmt->execute([$userId, $tokenHash, $ip, $ua]);

    voxi_set_session_cookie($rawToken, 30 * 86400);
    return $rawToken;
}

voxi_csrf_guard();

$action = strtolower(trim((string)($_GET['action'] ?? '')));
$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));

// --- POST ?action=admin_login ---
if ($action === 'admin_login') {
    if ($method !== 'POST') {
        voxi_json(['ok' => false, 'error' => 'Method Not Allowed'], 405);
    }
    voxi_enforce_rate_limit('admin_login', 5, 60);
    if (trim((string)($VOXI_CONFIG['admin_master_pin'] ?? '')) === '') {
        voxi_json(['ok' => false, 'error' => 'Авторизация администратора временно недоступна'], 503);
    }
    $loginBody = voxi_read_json_body();
    if (!voxi_verify_admin_request($VOXI_CONFIG, $loginBody)) {
        voxi_json(['ok' => false, 'error' => 'Неверный мастер PIN-код администратора'], 401);
    }
    $adminToken = voxi_get_admin_hmac_token($VOXI_CONFIG);
    voxi_set_admin_cookie($adminToken);
    voxi_json([
        'ok' => true,
        'dbConfigured' => voxi_is_db_configured($VOXI_CONFIG),
    ]);
}

// --- POST ?action=admin_logout ---
if ($action === 'admin_logout') {
    if ($method !== 'POST') {
        voxi_json(['ok' => false, 'error' => 'Method Not Allowed'], 405);
    }
    $logoutBody = voxi_read_json_body();
    $provided = voxi_extract_admin_token($logoutBody);
    if ($provided !== '') {
        voxi_revoke_admin_token($provided);
    }
    voxi_clear_admin_cookie();
    voxi_json(['ok' => true]);
}

if ($action === 'status') {
    $configured = voxi_is_db_configured($VOXI_CONFIG);
    if (!$configured) {
        voxi_json([
            'ok' => true,
            'driver' => 'mysql-ispmanager',
            'configured' => false,
            'connected' => false,
            'error' => 'База данных ещё не настроена на сервере',
        ]);
    }
    try {
        voxi_get_pdo($VOXI_CONFIG);
        voxi_json([
            'ok' => true,
            'driver' => 'mysql-ispmanager',
            'configured' => true,
            'connected' => true,
        ]);
    } catch (Throwable $e) {
        error_log('[voxi][db] status connection failed: ' . $e->getMessage());
        voxi_json([
            'ok' => false,
            'driver' => 'mysql-ispmanager',
            'configured' => true,
            'connected' => false,
            'error' => 'Ошибка подключения к базе данных. Пожалуйста, попробуйте позже.',
        ], 503);
    }
}

if (!voxi_is_db_configured($VOXI_CONFIG)) {
    voxi_json([
        'ok' => false,
        'configured' => false,
        'connected' => false,
        'error' => 'База данных ещё не настроена на сервере.',
    ], 503);
}

try {
    $pdo = voxi_get_pdo($VOXI_CONFIG);
} catch (Throwable $e) {
    error_log('[voxi][db] pdo connection failed: ' . $e->getMessage());
    voxi_json([
        'ok' => false,
        'configured' => true,
        'connected' => false,
        'error' => 'Не удалось подключиться к базе данных. Пожалуйста, попробуйте позже.',
    ], 503);
}

// --- GET ?action=me ---
if ($action === 'me') {
    $userRow = voxi_find_authenticated_user($pdo);
    if (!$userRow) {
        voxi_json(['ok' => true, 'authenticated' => false]);
    }
    $bundle = voxi_load_workspace_bundle($pdo, $userRow);
    voxi_json(array_merge(['ok' => true, 'authenticated' => true], $bundle));
}

// --- GET/POST ?action=admin_data ---
if ($action === 'admin_data') {
    $adminBody = $method === 'POST' ? voxi_read_json_body() : [];
    if (!voxi_verify_admin_request($VOXI_CONFIG, $adminBody)) {
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация администратора'], 401);
    }

    // 1. Все зарегистрированные клиенты (ленивая проверка закрытия месяца — не чаще раза в 10 мин, чтобы не тормозить загрузку #admin)
    $billingMarker = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'voxi_lazy_billing.ok';
    if (!is_file($billingMarker) || (time() - (int)@filemtime($billingMarker)) > 600) {
        @file_put_contents($billingMarker, (string)time());
        try {
            voxi_close_month_and_check_overdue($pdo);
        } catch (Throwable) {
            // non-fatal during admin dashboard read
        }
    }

    $stmtUsers = $pdo->query(
        'SELECT u.*, a.city AS agent_city, a.phone AS agent_phone, a.voice AS agent_voice, a.is_active AS agent_active,
                a.vox_sip_registration_id,
                i.sip_provider, i.sip_caller_id, i.sip_server, i.sip_login, i.sip_status, i.sip_json
         FROM users u
         LEFT JOIN assistants a ON a.user_id = u.id
         LEFT JOIN integrations i ON i.user_id = u.id
         ORDER BY u.created_at DESC
         LIMIT 200'
    );
    $userRows = $stmtUsers ? $stmtUsers->fetchAll() : [];

    $currentYm = date('Y-m');
    $stmtCurInv = $pdo->prepare('SELECT * FROM monthly_invoices WHERE period_ym = ?');
    $stmtCurInv->execute([$currentYm]);
    $curInvByUser = [];
    foreach ($stmtCurInv->fetchAll() as $ci) {
        $curInvByUser[(string)$ci['user_id']] = $ci;
    }

    $stmtDebts = $pdo->query(
        "SELECT user_id, COALESCE(SUM(GREATEST(0, total_amount_byn - paid_early_byn)), 0) AS debt
         FROM monthly_invoices
         WHERE status IN ('open', 'issued', 'overdue')
         GROUP BY user_id"
    );
    $debtByUser = [];
    if ($stmtDebts) {
        foreach ($stmtDebts->fetchAll() as $dr) {
            $debtByUser[(string)$dr['user_id']] = round((float)$dr['debt'], 2);
        }
    }

    $clients = [];
    foreach ($userRows as $u) {
        $uid = (string)$u['id'];
        $sipDecoded = !empty($u['sip_json']) ? json_decode((string)$u['sip_json'], true) : [];
        if (!is_array($sipDecoded)) {
            $sipDecoded = [];
        }
        $assignedDid = trim((string)($sipDecoded['assignedDid'] ?? ''));
        $curInv = $curInvByUser[$uid] ?? null;

        $clients[] = [
            'id' => $uid,
            'name' => (string)$u['email'],
            'companyName' => (string)($u['company_name'] ?: 'Компания РБ'),
            'unp' => trim((string)($u['unp'] ?? '')),
            'legalAddress' => trim((string)($u['legal_address'] ?? '')),
            'bankIban' => trim((string)($u['bank_iban'] ?? '')),
            'bankBic' => trim((string)($u['bank_bic'] ?? '')),
            'bankName' => trim((string)($u['bank_name'] ?? '')),
            'signatoryName' => trim((string)($u['signatory_name'] ?? '')),
            'ownerPhone' => trim((string)($u['owner_phone'] ?? '')),
            'businessSphere' => trim((string)($u['business_sphere'] ?? '')),
            'phone' => (string)($u['owner_phone'] ?: ($u['agent_phone'] ?: ($u['sip_caller_id'] ?: '+375 (29) 000-00-00'))),
            'email' => (string)$u['email'],
            'niche' => (string)($u['niche'] ?: 'auto_service'),
            'city' => (string)($u['agent_city'] ?: 'Минск'),
            'balanceMinutes' => round((float)($u['balance_minutes'] ?? 0), 2),
            'spentMinutesTotal' => round((float)($u['spent_minutes'] ?? 0), 2),
            'spentBynTotal' => round((float)($u['spent_total_byn'] ?? 0), 2),
            'ratePerMinute' => voxi_user_rate_per_minute($u),
            'numberRentalMode' => 'own_sip',
            'monthlySubscriptionByn' => 0.00,
            'creditLimitByn' => voxi_user_credit_limit_byn($u),
            'billingStatus' => (string)($u['billing_status'] ?? 'active'),
            'unpaidDebtByn' => $debtByUser[$uid] ?? 0.0,
            'currentMonthMinutes' => is_array($curInv) ? round((float)$curInv['billable_minutes'], 2) : 0.0,
            'currentMonthAmountByn' => is_array($curInv) ? round((float)$curInv['total_amount_byn'], 2) : 0.0,
            'sipProvider' => in_array(($u['sip_provider'] ?? ''), ['mts', 'a1', 'beltelecom', 'life', 'other'], true)
                ? (string)$u['sip_provider']
                : 'a1',
            'sipStatus' => in_array((string)($u['sip_status'] ?? ''), ['connected', 'pending', 'error', 'disconnected'], true)
                ? (string)$u['sip_status']
                : ($assignedDid !== '' ? 'connected' : 'disconnected'),
            'assignedDid' => $assignedDid,
            'sipServer' => (string)($u['sip_server'] ?: 'sip.a1.by:5060'),
            'sipLogin' => (string)($u['sip_login'] ?? ''),
            'sipRegistrationId' => (string)($u['vox_sip_registration_id'] ?? ''),
            'isActive' => isset($u['agent_active']) ? ((int)$u['agent_active'] !== 0) : true,
            'createdAt' => !empty($u['created_at']) ? date('d.m.Y', strtotime((string)$u['created_at'])) : date('d.m.Y'),
            'contractNumber' => 'ДГ-' . date('Y') . '/' . substr($uid, 0, 4),
        ];
    }

    // 2. Реальные платежи с УНП компаний
    $stmtTx = $pdo->query(
        "SELECT t.*, u.company_name, u.email, u.unp
         FROM minute_transactions t
         INNER JOIN users u ON u.id = t.user_id
         WHERE t.type IN ('topup', 'invoice_payment', 'early_payment', 'admin_refill')
           AND t.amount_byn > 0
         ORDER BY t.created_at DESC
         LIMIT 100"
    );
    $txRows = $stmtTx ? $stmtTx->fetchAll() : [];
    $transactions = [];
    foreach ($txRows as $idx => $tx) {
        $pm = (string)($tx['payment_method'] ?? 'bepaid_card');
        $mappedMethod = 'bepaid_card';
        if (stripos($pm, 'erip') !== false) {
            $mappedMethod = 'erip';
        } elseif (stripos($pm, 'bank') !== false || stripos($pm, 'admin') !== false || stripos($pm, 'bonus') !== false) {
            $mappedMethod = 'bank_transfer_act';
        }
        $txUid = (string)$tx['user_id'];
        $txInvNum = !empty($tx['external_uid'])
            ? (string)$tx['external_uid']
            : (is_array($curInvByUser[$txUid] ?? null) && !empty($curInvByUser[$txUid]['invoice_number'])
                ? (string)$curInvByUser[$txUid]['invoice_number']
                : ('TX-' . strtoupper(substr((string)$tx['id'], 0, 8))));
        $transactions[] = [
            'id' => (string)$tx['id'],
            'clientId' => $txUid,
            'clientName' => (string)($tx['company_name'] ?: $tx['email']),
            'unp' => trim((string)($tx['unp'] ?? '')),
            'amountByn' => round((float)($tx['amount_byn'] ?? 0), 2),
            'minutesAdded' => round((float)($tx['minutes'] ?? 0), 1),
            'paymentMethod' => $mappedMethod,
            'status' => 'successful',
            'invoiceNumber' => $txInvNum,
            'createdAt' => !empty($tx['created_at']) ? date('d.m.Y H:i', strtotime((string)$tx['created_at'])) : date('d.m.Y H:i'),
            'actGenerated' => true,
        ];
    }

    // 3. Последние звонки по всем клиентам (полная стенограмма и статусы доставки для мониторинга)
    $stmtCalls = $pdo->query(
        'SELECT c.*, u.company_name, a.voice AS agent_voice, i.sip_server
         FROM call_logs c
         INNER JOIN users u ON u.id = c.user_id
         LEFT JOIN assistants a ON a.user_id = c.user_id
         LEFT JOIN integrations i ON i.user_id = c.user_id
         ORDER BY c.call_timestamp DESC
         LIMIT 150'
    );
    $callRows = $stmtCalls ? $stmtCalls->fetchAll() : [];
    $telephonyLogs = [];
    foreach ($callRows as $c) {
        $rawStatus = (string)($c['status'] ?? 'consultation');
        if ($rawStatus === 'lead_captured') {
            $mappedStatus = 'lead_captured';
        } elseif ($rawStatus === 'forwarded') {
            $mappedStatus = 'transferred';
        } elseif ($rawStatus === 'voicemail_detected') {
            $mappedStatus = 'amd_filtered';
        } elseif ($rawStatus === 'spam') {
            $mappedStatus = 'spam';
        } else {
            $mappedStatus = 'consultation';
        }
        $isTestCall = str_starts_with((string)$c['id'], 'call-live-') || str_starts_with((string)$c['id'], 'test-');
        $capturedCall = !empty($c['captured_data']) ? json_decode((string)$c['captured_data'], true) : [];
        if (!is_array($capturedCall)) {
            $capturedCall = [];
        }
        if (!empty($capturedCall['isTest'])) {
            $isTestCall = true;
        }
        $transcriptArr = !empty($c['transcript']) ? json_decode((string)$c['transcript'], true) : [];
        if (!is_array($transcriptArr)) {
            $transcriptArr = [];
        }
        $callSentiment = in_array(($capturedCall['sentiment'] ?? ''), ['positive', 'neutral', 'negative'], true)
            ? (string)$capturedCall['sentiment']
            : 'neutral';
        $telephonyLogs[] = [
            'id' => (string)$c['id'],
            'clientId' => (string)$c['user_id'],
            'companyName' => (string)($c['company_name'] ?: 'Клиент Voxi.by'),
            'callerName' => (string)($c['caller_name'] ?: ($capturedCall['clientName'] ?? 'Клиент')),
            'callerPhone' => (string)($c['caller_number'] ?: '+375 (29) 000-00-00'),
            'sipTrunk' => (string)($c['sip_server'] ?: 'sip.mts.by'),
            'durationSeconds' => (int)($c['duration_seconds'] ?? 0),
            'costByn' => round((float)($c['cost_byn'] ?? 0), 2),
            'dealValueByn' => round((float)($c['deal_value_byn'] ?? 0), 2),
            'status' => $mappedStatus,
            'sentiment' => $callSentiment,
            'isTest' => $isTestCall,
            'assistantVoice' => (($c['agent_voice'] ?? 'anna') === 'maxim') ? 'maxim' : 'anna',
            'timestamp' => !empty($c['call_timestamp']) ? date('d.m H:i', strtotime((string)$c['call_timestamp'])) : date('d.m H:i'),
            'transcriptSnippet' => mb_substr((string)($c['summary'] ?: 'Голосовой диалог успешно обработан ИИ-ассистентом'), 0, 220),
            'transcript' => $transcriptArr,
            'capturedData' => $capturedCall,
        ];
    }

    // 4. Ежемесячные счета (постоплата) + криптографическая 1-click ссылка оплаты bePaid/ЕРИП
    $minPayByn = defined('VOXI_MIN_PAYMENT_BYN') ? VOXI_MIN_PAYMENT_BYN : 0.50;
    $stmtInv = $pdo->query(
        'SELECT m.*, u.company_name, u.email
         FROM monthly_invoices m
         INNER JOIN users u ON u.id = m.user_id
         ORDER BY m.period_ym DESC, m.updated_at DESC
         LIMIT 200'
    );
    $invRows = $stmtInv ? $stmtInv->fetchAll() : [];
    $monthlyInvoices = [];
    foreach ($invRows as $ir) {
        $total = round((float)$ir['total_amount_byn'], 2);
        $paidEarly = round((float)$ir['paid_early_byn'], 2);
        $remainingDue = round(max(0.0, $total - $paidEarly), 2);
        $invStatus = (string)$ir['status'];
        $invIdStr = (string)$ir['id'];
        $invUidStr = (string)$ir['user_id'];
        $monthlyInvoices[] = [
            'id' => $invIdStr,
            'userId' => $invUidStr,
            'companyName' => (string)($ir['company_name'] ?: $ir['email']),
            'email' => (string)$ir['email'],
            'periodYm' => (string)$ir['period_ym'],
            'invoiceNumber' => (string)$ir['invoice_number'],
            'billableMinutes' => round((float)$ir['billable_minutes'], 2),
            'freeMinutesUsed' => round((float)$ir['free_minutes_used'], 2),
            'ratePerMinute' => round((float)$ir['rate_per_minute'], 2),
            'minutesAmountByn' => round((float)$ir['minutes_amount_byn'], 2),
            'subscriptionFeeByn' => round((float)$ir['subscription_fee_byn'], 2),
            'paidEarlyByn' => $paidEarly,
            'totalAmountByn' => $total,
            'remainingDueByn' => $remainingDue,
            'status' => $invStatus,
            'payUrl' => ($invStatus !== 'paid' && $remainingDue >= $minPayByn)
                ? voxi_build_one_click_pay_url($invIdStr, $invUidStr)
                : null,
            'issuedAt' => $ir['issued_at'] ? date('d.m.Y', strtotime((string)$ir['issued_at'])) : null,
            'dueDate' => $ir['due_date'] ? date('d.m.Y', strtotime((string)$ir['due_date'])) : null,
            'paidAt' => $ir['paid_at'] ? date('d.m.Y H:i', strtotime((string)$ir['paid_at'])) : null,
        ];
    }

    // 4.5. Точные SQL-агрегаты KPI платформы (без потолка LIMIT 50 / LIMIT 100)
    $platformStats = [
        'totalRevenueByn' => 0.0,
        'totalRealCalls' => 0,
        'amdFilteredCalls' => 0,
        'leadsCapturedCalls' => 0,
    ];
    try {
        $stmtRev = $pdo->query(
            "SELECT COALESCE(SUM(amount_byn), 0) AS total_rev
             FROM minute_transactions
             WHERE type IN ('topup', 'invoice_payment', 'early_payment', 'admin_refill')
               AND amount_byn > 0"
        );
        if ($stmtRev) {
            $revRow = $stmtRev->fetch();
            $platformStats['totalRevenueByn'] = round((float)($revRow['total_rev'] ?? 0), 2);
        }
        $stmtCallAgg = $pdo->query(
            "SELECT COUNT(*) AS total_real_calls,
                    SUM(CASE WHEN status = 'voicemail_detected' THEN 1 ELSE 0 END) AS amd_filtered_calls,
                    SUM(CASE WHEN status = 'lead_captured' THEN 1 ELSE 0 END) AS leads_captured_calls
             FROM call_logs
             WHERE id NOT LIKE 'call-live-%'
               AND id NOT LIKE 'test-%'"
        );
        if ($stmtCallAgg) {
            $caRow = $stmtCallAgg->fetch();
            if (is_array($caRow)) {
                $platformStats['totalRealCalls'] = (int)($caRow['total_real_calls'] ?? 0);
                $platformStats['amdFilteredCalls'] = (int)($caRow['amd_filtered_calls'] ?? 0);
                $platformStats['leadsCapturedCalls'] = (int)($caRow['leads_captured_calls'] ?? 0);
            }
        }
    } catch (Throwable) {
        // non-fatal
    }

    // 5. Заявки на подключение под ключ с лендинга
    $leadRequests = [];
    try {
        $stmtLeads = $pdo->query('SELECT * FROM lead_requests ORDER BY created_at DESC LIMIT 50');
        $leadRows = $stmtLeads ? $stmtLeads->fetchAll() : [];
        foreach ($leadRows as $lr) {
            $leadContext = null;
            if (!empty($lr['lead_context_json'])) {
                $decodedCtx = json_decode((string)$lr['lead_context_json'], true);
                if (is_array($decodedCtx)) {
                    $leadContext = $decodedCtx;
                }
            }
            $leadRequests[] = [
                'id' => (string)$lr['id'],
                'contactName' => (string)$lr['contact_name'],
                'companyName' => (string)($lr['company_name'] ?? ''),
                'ownerPhone' => (string)$lr['owner_phone'],
                'businessSphere' => (string)$lr['business_sphere'],
                'unp' => (string)($lr['unp'] ?? ''),
                'contactChannel' => (string)($lr['contact_channel'] ?? 'telegram'),
                'telegramUsername' => (string)($lr['telegram_username'] ?? ''),
                'commentOrLink' => (string)($lr['comment_or_link'] ?? ''),
                'leadContext' => $leadContext,
                'adminNote' => (string)($lr['admin_note'] ?? ''),
                'status' => (string)($lr['status'] ?? 'new'),
                'createdAt' => !empty($lr['created_at']) ? date('d.m.Y H:i', strtotime((string)$lr['created_at'])) : date('d.m.Y H:i'),
            ];
        }
    } catch (Throwable) {
        // ignore if table not yet migrated
    }

    // 6. Диагностика готовности .env и интеграций (только безопасные булевы флаги, без секретов)
    $bepaidConfigured = trim((string)($VOXI_CONFIG['bepaid_shop_id'] ?? '')) !== ''
        && trim((string)($VOXI_CONFIG['bepaid_secret_key'] ?? '')) !== '';
    $bepaidTestMode = (bool)($VOXI_CONFIG['bepaid_test_mode'] ?? true);
    $eripServiceNo = trim((string)($VOXI_CONFIG['bepaid_erip_service_no'] ?? ''));
    $systemHealth = [
        'dbConnected' => true,
        'yandexAiConfigured' => trim((string)($VOXI_CONFIG['yandex_folder_id'] ?? '')) !== ''
            && (trim((string)($VOXI_CONFIG['yandex_api_key'] ?? '')) !== '' || trim((string)($VOXI_CONFIG['yandex_iam_token'] ?? '')) !== ''),
        'bepaidConfigured' => $bepaidConfigured,
        'bepaidTestMode' => $bepaidTestMode,
        'bepaidEripLive' => $bepaidConfigured && !$bepaidTestMode && $eripServiceNo !== '' && $eripServiceNo !== '99999999',
        'voximplantConfigured' => voxi_voximplant_is_configured($VOXI_CONFIG),
        'voiceWebhookSecretConfigured' => trim((string)($VOXI_CONFIG['voice_webhook_secret'] ?? '')) !== '',
        'telegramBotConfigured' => trim((string)($VOXI_CONFIG['telegram_bot_token'] ?? '')) !== '',
        'telegramAdminChatConfigured' => trim((string)($VOXI_CONFIG['telegram_admin_chat_id'] ?? '')) !== '',
        'smtpConfigured' => trim((string)($VOXI_CONFIG['smtp_host'] ?? '')) !== ''
            && trim((string)($VOXI_CONFIG['smtp_user'] ?? '')) !== ''
            && trim((string)($VOXI_CONFIG['smtp_pass'] ?? '')) !== '',
        'smsGatewayConfigured' => trim(voxi_env(['SMS_BY_TOKEN'], '')) !== ''
            || (trim(voxi_env(['ROCKETSMS_USERNAME'], '')) !== '' && trim(voxi_env(['ROCKETSMS_PASSWORD'], '')) !== ''),
        'googleServiceAccountConfigured' => trim((string)($VOXI_CONFIG['google_service_account_json'] ?? '')) !== '',
        'cronSecretConfigured' => trim(voxi_env(['CRON_SECRET'], '')) !== '',
    ];

    voxi_json([
        'ok' => true,
        'dbConnected' => true,
        'clients' => $clients,
        'transactions' => $transactions,
        'telephonyLogs' => $telephonyLogs,
        'monthlyInvoices' => $monthlyInvoices,
        'leadRequests' => $leadRequests,
        'systemHealth' => $systemHealth,
        'platformStats' => $platformStats,
    ]);
}

if ($method !== 'POST') {
    voxi_json(['ok' => false, 'error' => 'Method Not Allowed'], 405);
}

$body = voxi_read_json_body();

// --- POST ?action=admin_add_minutes ---
if ($action === 'admin_add_minutes') {
    if (!voxi_verify_admin_request($VOXI_CONFIG, $body)) {
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация администратора'], 401);
    }
    $targetClientId = trim((string)($body['clientId'] ?? ''));
    $minutesToAdd = max(1.0, round((float)($body['minutes'] ?? 0), 2));
    if ($targetClientId === '') {
        voxi_json(['ok' => false, 'error' => 'Не указан ID клиента'], 400);
    }

    $stmtTarget = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $stmtTarget->execute([$targetClientId]);
    $targetUser = $stmtTarget->fetch();
    if (!is_array($targetUser)) {
        voxi_json(['ok' => false, 'notFoundInDb' => true, 'error' => 'Клиент не найден в базе данных'], 404);
    }

    // Бонусное начисление минут администратором: amount_byn = 0.00 (не завышает выручку и не создаёт акт по р/с)
    $amountByn = 0.00;
    $txId = voxi_uuid();

    $pdo->beginTransaction();
    try {
        $pdo->prepare(
            'UPDATE users SET balance_minutes = balance_minutes + ?, updated_at = NOW() WHERE id = ?'
        )->execute([$minutesToAdd, $targetClientId]);

        $pdo->prepare(
            'INSERT INTO minute_transactions (id, user_id, type, minutes, amount_byn, payment_method, description)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $txId,
            $targetClientId,
            'admin_bonus',
            $minutesToAdd,
            $amountByn,
            'admin_bonus',
            "Бонусное начисление минут администратором (+{$minutesToAdd} мин)",
        ]);
        $pdo->commit();
    } catch (Throwable $err) {
        $pdo->rollBack();
        throw $err;
    }

    $stmtAfter = $pdo->prepare('SELECT balance_minutes FROM users WHERE id = ? LIMIT 1');
    $stmtAfter->execute([$targetClientId]);
    $rowAfter = $stmtAfter->fetch();

    voxi_json([
        'ok' => true,
        'clientId' => $targetClientId,
        'newBalanceMinutes' => round((float)($rowAfter['balance_minutes'] ?? 0), 2),
        'amountByn' => $amountByn,
        'transactionId' => $txId,
    ]);
}

// --- POST ?action=admin_toggle_client ---
if ($action === 'admin_toggle_client') {
    if (!voxi_verify_admin_request($VOXI_CONFIG, $body)) {
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация администратора'], 401);
    }
    $targetClientId = trim((string)($body['clientId'] ?? ''));
    if ($targetClientId === '') {
        voxi_json(['ok' => false, 'error' => 'Не указан ID клиента'], 400);
    }
    $isActive = !empty($body['isActive']) ? 1 : 0;

    $stmtUser = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $stmtUser->execute([$targetClientId]);
    $targetUser = $stmtUser->fetch();
    if (!is_array($targetUser)) {
        voxi_json(['ok' => false, 'error' => 'Клиент не найден в базе данных'], 404);
    }

    $stmtCheck = $pdo->prepare('SELECT id FROM assistants WHERE user_id = ? LIMIT 1');
    $stmtCheck->execute([$targetClientId]);
    $existingAssistant = $stmtCheck->fetch();

    if (is_array($existingAssistant)) {
        $pdo->prepare('UPDATE assistants SET is_active = ?, updated_at = NOW() WHERE user_id = ?')
            ->execute([$isActive, $targetClientId]);
    } else {
        $companyName = (string)($targetUser['company_name'] ?: 'Компания РБ');
        $niche = (string)($targetUser['niche'] ?: 'auto_service');
        $voice = ($niche === 'auto_service') ? 'maxim' : 'anna';
        $voiceLabel = $voice === 'maxim' ? 'Максим' : 'Анна';
        $agentId = voxi_uuid();
        $firstMsg = "Здравствуйте! Вас приветствует компания «{$companyName}», голосовой ИИ-ассистент {$voiceLabel}. Разговор записывается в целях контроля качества. Чем могу вам помочь?";
        $agentConfig = [
            'id' => $agentId,
            'name' => "{$voiceLabel} — {$companyName}",
            'niche' => $niche,
            'businessActivity' => (string)($targetUser['business_sphere'] ?? ''),
            'voice' => $voice,
            'speechRate' => 1.0,
            'formality' => 'friendly',
            'companyName' => $companyName,
            'city' => 'Минск',
            'address' => '',
            'phone' => (string)($targetUser['owner_phone'] ?? ''),
            'workingHours' => 'Пн-Вс с 09:00 до 21:00',
            'pricingAndServices' => '',
            'knowledgeBase' => '',
            'firstMessage' => $firstMsg,
            'systemPrompt' => '',
            'isActive' => (bool)$isActive,
        ];
        $pdo->prepare(
            'INSERT INTO assistants (
               id, user_id, name, niche, voice, speech_rate, formality,
               company_name, city, address, phone, working_hours,
               pricing_and_services, knowledge_base, first_message, system_prompt,
               config_json, is_active
             ) VALUES (?, ?, ?, ?, ?, 1.00, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $agentId,
            $targetClientId,
            $agentConfig['name'],
            $niche,
            $voice,
            'friendly',
            $companyName,
            'Минск',
            '',
            (string)($targetUser['owner_phone'] ?? ''),
            $agentConfig['workingHours'],
            '',
            '',
            $firstMsg,
            '',
            json_encode($agentConfig, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            $isActive,
        ]);
    }

    voxi_json(['ok' => true, 'clientId' => $targetClientId, 'isActive' => (bool)$isActive]);
}

// --- POST ?action=admin_update_client_sip ---
if ($action === 'admin_update_client_sip') {
    if (!voxi_verify_admin_request($VOXI_CONFIG, $body)) {
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация администратора'], 401);
    }
    $targetClientId = trim((string)($body['clientId'] ?? ''));
    if ($targetClientId === '') {
        voxi_json(['ok' => false, 'error' => 'Не указан ID клиента'], 400);
    }

    $stmtUserChk = $pdo->prepare('SELECT id FROM users WHERE id = ? LIMIT 1');
    $stmtUserChk->execute([$targetClientId]);
    if (!$stmtUserChk->fetch()) {
        voxi_json(['ok' => false, 'error' => 'Клиент не найден в базе данных'], 404);
    }

    $assignedDid = mb_substr(trim((string)($body['assignedDid'] ?? '')), 0, 64);
    $sipProvider = in_array(($body['sipProvider'] ?? 'a1'), ['a1', 'mts', 'beltelecom', 'life', 'other'], true)
        ? (string)$body['sipProvider']
        : 'a1';
    $sipServer = mb_substr(trim((string)($body['sipServer'] ?? 'sip.a1.by:5060')), 0, 191);
    $sipLogin = mb_substr(trim((string)($body['sipLogin'] ?? '')), 0, 191);
    $sipPassword = trim((string)($body['sipPassword'] ?? ''));
    $hasSipRegIdField = array_key_exists('sipRegistrationId', $body);
    $sipRegistrationId = mb_substr(trim((string)($body['sipRegistrationId'] ?? '')), 0, 128);

    $stmtInt = $pdo->prepare('SELECT * FROM integrations WHERE user_id = ? LIMIT 1');
    $stmtInt->execute([$targetClientId]);
    $existingInt = $stmtInt->fetch();

    $sipJson = [];
    if (is_array($existingInt) && !empty($existingInt['sip_json'])) {
        $decoded = json_decode((string)$existingInt['sip_json'], true);
        if (is_array($decoded)) {
            $sipJson = $decoded;
        }
    }

    $isConnected = ($assignedDid !== '' || $sipLogin !== '');
    $nextSipStatus = $isConnected ? 'connected' : 'disconnected';

    $sipJson['provider'] = $sipProvider;
    $sipJson['sipServer'] = $sipServer;
    $sipJson['sipLogin'] = $sipLogin;
    if ($sipPassword !== '') {
        $sipJson['sipPassword'] = $sipPassword;
    }
    $sipJson['assignedDid'] = $assignedDid;
    if ($assignedDid !== '') {
        $sipJson['callerId'] = $assignedDid;
    }
    $sipJson['byoSipMode'] = true;
    $sipJson['status'] = $nextSipStatus;

    $callerId = (string)($sipJson['callerId'] ?? $assignedDid);

    $stmtUpsert = $pdo->prepare(
        'INSERT INTO integrations (
           id, user_id, sip_provider, sip_server, sip_login, sip_caller_id, sip_status, sip_json
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           sip_provider = VALUES(sip_provider),
           sip_server = VALUES(sip_server),
           sip_login = VALUES(sip_login),
           sip_caller_id = VALUES(sip_caller_id),
           sip_status = VALUES(sip_status),
           sip_json = VALUES(sip_json),
           updated_at = NOW()'
    );
    $stmtUpsert->execute([
        voxi_uuid(),
        $targetClientId,
        $sipProvider,
        $sipServer,
        $sipLogin,
        $callerId,
        $nextSipStatus,
        json_encode($sipJson, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
    ]);

    if ($hasSipRegIdField) {
        $pdo->prepare('UPDATE assistants SET vox_sip_registration_id = ?, updated_at = NOW() WHERE user_id = ?')
            ->execute([$sipRegistrationId !== '' ? $sipRegistrationId : null, $targetClientId]);
    }

    voxi_json([
        'ok' => true,
        'clientId' => $targetClientId,
        'assignedDid' => $assignedDid,
        'sipProvider' => $sipProvider,
        'sipServer' => $sipServer,
        'sipLogin' => $sipLogin,
        'sipStatus' => $nextSipStatus,
        'sipRegistrationId' => $sipRegistrationId,
    ]);
}

// --- POST ?action=admin_close_month ---
if ($action === 'admin_close_month') {
    if (!voxi_verify_admin_request($VOXI_CONFIG, $body)) {
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация администратора'], 401);
    }
    $periodYm = trim((string)($body['periodYm'] ?? ''));
    $res = voxi_close_month_and_check_overdue($pdo, $periodYm !== '' ? $periodYm : null);
    voxi_json([
        'ok' => true,
        'closedCount' => $res['closedCount'],
        'overdueSuspendedCount' => $res['overdueSuspendedCount'],
    ]);
}

// --- POST ?action=admin_mark_invoice_paid ---
if ($action === 'admin_mark_invoice_paid') {
    if (!voxi_verify_admin_request($VOXI_CONFIG, $body)) {
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация администратора'], 401);
    }
    $invoiceId = trim((string)($body['invoiceId'] ?? ''));
    if ($invoiceId === '') {
        voxi_json(['ok' => false, 'error' => 'Не указан ID счёта'], 400);
    }
    $paymentRef = mb_substr(trim((string)($body['paymentRef'] ?? '')), 0, 120);
    $paidAmountRaw = (isset($body['paidAmountByn']) && $body['paidAmountByn'] !== '' && $body['paidAmountByn'] !== null)
        ? (float)$body['paidAmountByn']
        : null;

    $pdo->beginTransaction();
    try {
        $stmtInv = $pdo->prepare('SELECT * FROM monthly_invoices WHERE id = ? LIMIT 1 FOR UPDATE');
        $stmtInv->execute([$invoiceId]);
        $inv = $stmtInv->fetch();
        if (!is_array($inv)) {
            $pdo->rollBack();
            voxi_json(['ok' => false, 'error' => 'Счёт не найден'], 404);
        }

        $totalAmt = round((float)$inv['total_amount_byn'], 2);
        $paidEarlyBefore = round((float)$inv['paid_early_byn'], 2);
        $remaining = round(max(0.0, $totalAmt - $paidEarlyBefore), 2);
        $applyAmount = $remaining;
        if ($paidAmountRaw !== null && $paidAmountRaw > 0) {
            $applyAmount = round(min($remaining, $paidAmountRaw), 2);
        }
        $newPaidEarly = round(min($totalAmt, $paidEarlyBefore + $applyAmount), 2);
        $isFullySettled = ($newPaidEarly + 0.005) >= $totalAmt;
        $isOpenCurrentMonth = ((string)$inv['status'] === 'open' && (string)$inv['period_ym'] === date('Y-m'));

        if ($isOpenCurrentMonth || !$isFullySettled) {
            // Текущий открытый месяц либо частичная оплата: фиксируем оплаченную часть, остаток сохраняется
            $pdo->prepare(
                'UPDATE monthly_invoices
                 SET paid_early_byn = ?,
                     updated_at = NOW()
                 WHERE id = ?'
            )->execute([$newPaidEarly, $invoiceId]);
        } else {
            $pdo->prepare(
                "UPDATE monthly_invoices
                 SET paid_early_byn = total_amount_byn,
                     status = 'paid',
                     issued_at = COALESCE(issued_at, NOW()),
                     paid_at = NOW(),
                     updated_at = NOW()
                 WHERE id = ?"
            )->execute([$invoiceId]);
        }

        if ($applyAmount > 0) {
            $invRate = round((float)($inv['rate_per_minute'] ?? 0), 2);
            if ($invRate < 0.05) {
                $invRate = VOXI_FIXED_RATE_PER_MINUTE;
            }
            $paidMinutes = round($applyAmount / $invRate, 2);
            $txType = ($isOpenCurrentMonth || !$isFullySettled) ? 'early_payment' : 'invoice_payment';
            $refSuffix = $paymentRef !== '' ? " [{$paymentRef}]" : '';
            $desc = $isOpenCurrentMonth
                ? "Досрочная оплата по счёту {$inv['invoice_number']} отмечена администратором ({$applyAmount} BYN){$refSuffix}"
                : ($isFullySettled
                    ? "Оплата счёта {$inv['invoice_number']} отмечена администратором ({$applyAmount} BYN){$refSuffix}"
                    : "Частичная оплата счёта {$inv['invoice_number']} отмечена администратором ({$applyAmount} BYN){$refSuffix}");
            $pdo->prepare(
                'INSERT INTO minute_transactions (id, user_id, type, minutes, amount_byn, payment_method, description)
                 VALUES (?, ?, ?, ?, ?, ?, ?)'
            )->execute([
                voxi_uuid(),
                (string)$inv['user_id'],
                $txType,
                $paidMinutes,
                $applyAmount,
                'bank_transfer_act',
                $desc,
            ]);
        }
        voxi_sync_user_billing_status($pdo, (string)$inv['user_id']);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('admin_mark_invoice_paid error: ' . $e->getMessage());
        voxi_json(['ok' => false, 'error' => 'Ошибка проведения оплаты. Попробуйте позже.'], 500);
    }

    voxi_json(['ok' => true]);
}

// --- POST ?action=admin_adjust_invoice (Корректировка минут в счёте администратором) ---
if ($action === 'admin_adjust_invoice') {
    if (!voxi_verify_admin_request($VOXI_CONFIG, $body)) {
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация администратора'], 401);
    }
    $invoiceId = trim((string)($body['invoiceId'] ?? ''));
    $newBillableMinutes = isset($body['billableMinutes']) ? round((float)$body['billableMinutes'], 2) : -1.0;
    $reason = mb_substr(trim((string)($body['reason'] ?? '')), 0, 200);

    if ($invoiceId === '' || $newBillableMinutes < 0 || $newBillableMinutes > 100000) {
        voxi_json(['ok' => false, 'error' => 'Укажите корректное количество платных минут (≥ 0)'], 400);
    }

    $pdo->beginTransaction();
    try {
        $stmtInv = $pdo->prepare('SELECT * FROM monthly_invoices WHERE id = ? LIMIT 1 FOR UPDATE');
        $stmtInv->execute([$invoiceId]);
        $inv = $stmtInv->fetch();
        if (!is_array($inv)) {
            $pdo->rollBack();
            voxi_json(['ok' => false, 'error' => 'Счёт не найден'], 404);
        }
        if ((string)$inv['status'] === 'paid') {
            $pdo->rollBack();
            voxi_json(['ok' => false, 'error' => 'Нельзя корректировать уже оплаченный счёт'], 400);
        }

        $oldMinutes = round((float)$inv['billable_minutes'], 2);
        $oldTotal = round((float)$inv['total_amount_byn'], 2);
        $rate = round((float)($inv['rate_per_minute'] ?? VOXI_FIXED_RATE_PER_MINUTE), 2);
        if ($rate < 0.05) {
            $rate = VOXI_FIXED_RATE_PER_MINUTE;
        }
        $subFee = round((float)($inv['subscription_fee_byn'] ?? 0), 2);
        $newMinutesAmount = round($newBillableMinutes * $rate, 2);
        $newTotal = round($newMinutesAmount + $subFee, 2);

        $pdo->prepare(
            'UPDATE monthly_invoices
             SET billable_minutes = ?,
                 minutes_amount_byn = ?,
                 total_amount_byn = ?,
                 updated_at = NOW()
             WHERE id = ?'
        )->execute([$newBillableMinutes, $newMinutesAmount, $newTotal, $invoiceId]);

        $deltaMinutes = round($newBillableMinutes - $oldMinutes, 2);
        $reasonSuffix = $reason !== '' ? " — {$reason}" : '';
        $pdo->prepare(
            'INSERT INTO minute_transactions (id, user_id, type, minutes, amount_byn, payment_method, description)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            voxi_uuid(),
            (string)$inv['user_id'],
            'admin_adjustment',
            $deltaMinutes,
            0.0,
            'admin_manual',
            "Корректировка счёта {$inv['invoice_number']}: {$oldMinutes} → {$newBillableMinutes} мин ({$oldTotal} → {$newTotal} BYN){$reasonSuffix}",
        ]);

        voxi_sync_user_billing_status($pdo, (string)$inv['user_id']);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('admin_adjust_invoice error: ' . $e->getMessage());
        voxi_json(['ok' => false, 'error' => 'Ошибка корректировки счёта'], 500);
    }

    voxi_json([
        'ok' => true,
        'invoiceId' => $invoiceId,
        'billableMinutes' => $newBillableMinutes,
        'minutesAmountByn' => $newMinutesAmount,
        'totalAmountByn' => $newTotal,
    ]);
}

// --- POST ?action=submit_lead (Публичная заявка на подключение под ключ с лендинга) ---
if ($action === 'submit_lead') {
    voxi_enforce_rate_limit('submit_lead', 6, 60);
    $contactName = mb_substr(trim((string)($body['contactName'] ?? '')), 0, 190);
    $companyName = mb_substr(trim((string)($body['companyName'] ?? '')), 0, 220);
    $phoneRaw = mb_substr(trim((string)($body['ownerPhone'] ?? '')), 0, 60);
    $sphere = mb_substr(trim((string)($body['businessSphere'] ?? '')), 0, 190);
    $unpRaw = trim((string)($body['unp'] ?? ''));
    $unpDigits = preg_replace('/\D+/', '', $unpRaw) ?? '';

    $channelRaw = strtolower(trim((string)($body['contactChannel'] ?? 'telegram')));
    $contactChannel = in_array($channelRaw, ['telegram', 'call', 'viber'], true) ? $channelRaw : 'telegram';
    $telegramUsernameRaw = trim((string)($body['telegramUsername'] ?? ''));
    $telegramUsername = mb_substr(ltrim($telegramUsernameRaw, '@'), 0, 60);
    if ($telegramUsername !== '') {
        $telegramUsername = '@' . $telegramUsername;
    }
    $commentOrLink = mb_substr(trim((string)($body['commentOrLink'] ?? '')), 0, 500);

    $leadContext = [];
    foreach (['sourcePage', 'sourceNiche', 'voiceTestNiche', 'voiceTestVoice', 'utmSource', 'utmMedium', 'utmCampaign', 'utmContent', 'utmTerm'] as $ctxKey) {
        $val = mb_substr(trim((string)($body[$ctxKey] ?? '')), 0, 200);
        if ($val !== '') {
            $leadContext[$ctxKey] = $val;
        }
    }
    $leadContextJson = !empty($leadContext)
        ? json_encode($leadContext, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)
        : null;

    if ($contactName === '') {
        voxi_json(['ok' => false, 'error' => 'Пожалуйста, укажите ваше имя'], 400);
    }
    $phoneDigits = preg_replace('/\D+/', '', $phoneRaw) ?? '';
    if (!preg_match('/^375(29|33|44|25|17|15|16|21|22|23)\d{7}$/', $phoneDigits)) {
        voxi_json(['ok' => false, 'error' => 'Укажите корректный белорусский номер (+375 XX XXX-XX-XX)'], 400);
    }
    if ($sphere === '') {
        voxi_json(['ok' => false, 'error' => 'Пожалуйста, выберите или укажите сферу бизнеса'], 400);
    }
    if ($unpDigits !== '' && strlen($unpDigits) !== 9) {
        voxi_json(['ok' => false, 'error' => 'УНП в Республике Беларусь должен содержать ровно 9 цифр'], 400);
    }

    $leadId = voxi_uuid();
    $formattedPhone = '+' . $phoneDigits;
    $insertLead = static function () use (
        $pdo,
        $leadId,
        $contactName,
        $companyName,
        $formattedPhone,
        $sphere,
        $unpDigits,
        $contactChannel,
        $telegramUsername,
        $commentOrLink,
        $leadContextJson
    ): void {
        $pdo->prepare(
            'INSERT INTO lead_requests (id, contact_name, company_name, owner_phone, business_sphere, unp, contact_channel, telegram_username, comment_or_link, lead_context_json, status, ip_address)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $leadId,
            $contactName,
            $companyName !== '' ? $companyName : null,
            $formattedPhone,
            $sphere,
            $unpDigits !== '' ? $unpDigits : null,
            $contactChannel,
            $telegramUsername !== '' ? $telegramUsername : null,
            $commentOrLink !== '' ? $commentOrLink : null,
            $leadContextJson,
            'new',
            voxi_client_ip(),
        ]);
    };

    $savedToDb = false;
    try {
        $insertLead();
        $savedToDb = true;
    } catch (Throwable $le) {
        error_log('[voxi][submit_lead] First DB save attempt failed, ensuring table & columns: ' . $le->getMessage());
        try {
            $pdo->exec(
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
                  `status` VARCHAR(24) NOT NULL DEFAULT 'new',
                  `ip_address` VARCHAR(64) DEFAULT NULL,
                  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  PRIMARY KEY (`id`),
                  KEY `lead_requests_created_idx` (`created_at`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
            );
            foreach ([
                "ALTER TABLE `lead_requests` ADD COLUMN `contact_channel` VARCHAR(24) NOT NULL DEFAULT 'telegram' AFTER `unp`",
                "ALTER TABLE `lead_requests` ADD COLUMN `telegram_username` VARCHAR(64) DEFAULT NULL AFTER `contact_channel`",
                "ALTER TABLE `lead_requests` ADD COLUMN `comment_or_link` TEXT DEFAULT NULL AFTER `telegram_username`",
                "ALTER TABLE `lead_requests` ADD COLUMN `lead_context_json` TEXT DEFAULT NULL AFTER `comment_or_link`",
            ] as $alterSql) {
                try {
                    $pdo->exec($alterSql);
                } catch (Throwable) {
                    // Column already exists
                }
            }
            $insertLead();
            $savedToDb = true;
        } catch (Throwable $le2) {
            error_log('[voxi][submit_lead] DB save retry failed: ' . $le2->getMessage());
        }
    }

    $safeName = htmlspecialchars($contactName, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $safeCompany = $companyName !== '' ? htmlspecialchars($companyName, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') : '';
    $safeSphere = htmlspecialchars($sphere, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $safePhone = htmlspecialchars($formattedPhone, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $channelLabels = [
        'telegram' => 'Telegram',
        'call' => 'Звонок',
        'viber' => 'Viber',
    ];
    $channelLabel = $channelLabels[$contactChannel] ?? 'Telegram';
    $companyLine = $safeCompany !== '' ? "\n🏢 Компания: <b>{$safeCompany}</b>" : '';
    $tgUserLine = $telegramUsername !== '' ? ' (' . htmlspecialchars($telegramUsername, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . ')' : '';
    $unpLine = $unpDigits !== '' ? "\n🧾 УНП: <code>{$unpDigits}</code>" : "\n🧾 УНП: <i>уточнить при подключении</i>";
    $commentLine = $commentOrLink !== ''
        ? "\n🔗 Сайт / комментарий: " . htmlspecialchars($commentOrLink, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8')
        : '';

    $contextParts = [];
    if (!empty($leadContext['sourceNiche'])) {
        $contextParts[] = 'Ниша: ' . htmlspecialchars($leadContext['sourceNiche'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }
    if (!empty($leadContext['sourcePage'])) {
        $contextParts[] = 'Стр: ' . htmlspecialchars($leadContext['sourcePage'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }
    if (!empty($leadContext['voiceTestNiche']) || !empty($leadContext['voiceTestVoice'])) {
        $vtNiche = htmlspecialchars((string)($leadContext['voiceTestNiche'] ?? '—'), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $vtVoice = htmlspecialchars((string)($leadContext['voiceTestVoice'] ?? '—'), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $contextParts[] = "Демо голоса: {$vtNiche} / {$vtVoice}";
    }
    $utmParts = [];
    foreach (['utmSource' => 'src', 'utmMedium' => 'med', 'utmCampaign' => 'cmp', 'utmContent' => 'cnt', 'utmTerm' => 'trm'] as $k => $short) {
        if (!empty($leadContext[$k])) {
            $utmParts[] = $short . '=' . htmlspecialchars($leadContext[$k], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        }
    }
    if (!empty($utmParts)) {
        $contextParts[] = 'UTM: ' . implode(', ', $utmParts);
    }
    $contextLine = !empty($contextParts) ? "\n📍 Контекст: <i>" . implode(' · ', $contextParts) . '</i>' : '';

    $siteUrl = voxi_public_site_base_url();

    $telegramSent = voxi_notify_admin_telegram(
        "🔥 <b>Заявка на подключение под ключ (Voxi.by)</b>\n\n"
        . "👤 Имя: <b>{$safeName}</b>"
        . $companyLine . "\n"
        . "📱 Телефон: <code>{$safePhone}</code>\n"
        . "💬 Канал связи: <b>{$channelLabel}</b>{$tgUserLine}\n"
        . "🏷 Сфера бизнеса: <b>{$safeSphere}</b>"
        . $unpLine
        . $commentLine
        . $contextLine . "\n"
        . "🕒 Время: <b>" . date('d.m.Y H:i') . "</b>\n\n"
        . "👉 <a href=\"{$siteUrl}/admin\">Создать клиента в #admin</a>"
    );
    if (!$telegramSent) {
        error_log('[voxi][submit_lead] Telegram admin notification NOT sent (check TELEGRAM_BOT_TOKEN & TELEGRAM_ADMIN_CHAT_ID in .env)');
    }

    if (!$savedToDb && !$telegramSent) {
        voxi_json([
            'ok' => false,
            'error' => 'Не удалось сохранить заявку на сервере. Пожалуйста, напишите нам в Telegram @voxi_manager.',
        ], 500);
    }

    voxi_json([
        'ok' => true,
        'leadId' => $leadId,
        'savedToDb' => $savedToDb,
        'telegramNotified' => $telegramSent,
        'message' => 'Заявка принята! Инженер Voxi.by свяжется с вами и настроит голосового ИИ-администратора за 1–2 рабочих дня.',
    ]);
}

// --- POST ?action=admin_create_client (Создание клиента под ключ в #admin) ---
if ($action === 'admin_create_client') {
    if (!voxi_verify_admin_request($VOXI_CONFIG, $body)) {
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация администратора'], 401);
    }

    $companyName = mb_substr(trim((string)($body['companyName'] ?? '')), 0, 200);
    $unpDigits = preg_replace('/\D+/', '', (string)($body['unp'] ?? '')) ?? '';
    $ownerPhoneRaw = trim((string)($body['ownerPhone'] ?? ''));
    $ownerPhoneDigits = preg_replace('/\D+/', '', $ownerPhoneRaw) ?? '';
    $businessSphere = mb_substr(trim((string)($body['businessSphere'] ?? 'СТО и автосервис')), 0, 190);
    $niche = in_array(($body['niche'] ?? 'custom'), ['driving_school', 'auto_service', 'medical_clinic', 'beauty_salon', 'custom'], true)
        ? (string)$body['niche']
        : 'custom';
    $city = mb_substr(trim((string)($body['city'] ?? 'Минск')), 0, 120) ?: 'Минск';
    $email = mb_strtolower(trim((string)($body['email'] ?? '')));
    $rawPassword = trim((string)($body['password'] ?? ''));
    if ($rawPassword === '' || mb_strlen($rawPassword) < 6) {
        $alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
        $rawPassword = '';
        for ($i = 0; $i < 10; $i++) {
            $rawPassword .= $alphabet[random_int(0, strlen($alphabet) - 1)];
        }
    }

    if ($companyName === '') {
        voxi_json(['ok' => false, 'error' => 'Укажите название организации или ИП'], 400);
    }
    if (strlen($unpDigits) !== 9) {
        voxi_json(['ok' => false, 'error' => 'Укажите корректный 9-значный УНП организации или ИП РБ'], 400);
    }
    if (!preg_match('/^375(29|33|44|25|17|15|16|21|22|23)\d{7}$/', $ownerPhoneDigits)) {
        voxi_json(['ok' => false, 'error' => 'Укажите корректный белорусский телефон руководителя (+375...) для SMS-уведомлений'], 400);
    }
    if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        voxi_json(['ok' => false, 'error' => 'Укажите корректный Email клиента для входа в кабинет'], 400);
    }

    $chk = $pdo->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
    $chk->execute([$email]);
    if ($chk->fetch()) {
        voxi_json(['ok' => false, 'error' => 'Клиент с таким Email уже существует в базе'], 409);
    }

    $newUserId = voxi_uuid();
    $agentId = voxi_uuid();
    $ownerPhoneE164 = '+' . $ownerPhoneDigits;
    $passwordHash = password_hash($rawPassword, PASSWORD_BCRYPT);
    $voice = ($niche === 'auto_service') ? 'maxim' : 'anna';
    $voiceLabel = $voice === 'maxim' ? 'Максим' : 'Анна';
    $firstMsg = "Здравствуйте! Вас приветствует компания «{$companyName}», голосовой ИИ-ассистент {$voiceLabel}. Разговор записывается в целях контроля качества. Чтобы переключиться на менеджера, скажите «соедините с менеджером». Чем могу вам помочь?";

    $agentConfig = [
        'id' => $agentId,
        'name' => "{$voiceLabel} — {$companyName}",
        'niche' => $niche,
        'businessActivity' => $businessSphere,
        'voice' => $voice,
        'speechRate' => 1.0,
        'formality' => 'friendly',
        'companyName' => $companyName,
        'city' => $city,
        'address' => '',
        'phone' => $ownerPhoneE164,
        'workingHours' => 'Пн-Вс с 09:00 до 21:00',
        'pricingAndServices' => '',
        'knowledgeBase' => '',
        'firstMessage' => $firstMsg,
        'systemPrompt' => '',
        'isActive' => true,
    ];

    $clientRate = isset($body['ratePerMinute']) && is_numeric($body['ratePerMinute'])
        ? round((float)$body['ratePerMinute'], 2)
        : VOXI_FIXED_RATE_PER_MINUTE;
    if ($clientRate < 0.05 || $clientRate > 10.00) {
        voxi_json(['ok' => false, 'error' => 'Ставка минуты должна быть от 0.05 до 10.00 BYN'], 400);
    }
    $clientCreditLimit = isset($body['creditLimitByn']) && is_numeric($body['creditLimitByn'])
        ? round((float)$body['creditLimitByn'], 2)
        : VOXI_FIXED_CREDIT_LIMIT_BYN;
    if ($clientCreditLimit < 10.00 || $clientCreditLimit > 50000.00) {
        voxi_json(['ok' => false, 'error' => 'Лимит постоплаты должен быть от 10 до 50 000 BYN'], 400);
    }

    $pdo->beginTransaction();
    try {
        $pdo->prepare(
            "INSERT INTO users (
               id, email, password_hash, company_name, unp, owner_phone, business_sphere, niche,
               balance_minutes, rate_per_minute, spent_minutes, spent_total_byn,
               number_rental_mode, monthly_subscription_byn, credit_limit_byn, billing_status, consent_99z_accepted_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0.00, ?, 0.00, 0.00, 'own_sip', 0.00, ?, 'active', NOW())"
        )->execute([
            $newUserId,
            $email,
            $passwordHash,
            $companyName,
            $unpDigits,
            $ownerPhoneE164,
            $businessSphere,
            $niche,
            $clientRate,
            $clientCreditLimit,
        ]);

        $pdo->prepare(
            'INSERT INTO assistants (
               id, user_id, name, niche, voice, speech_rate, formality,
               company_name, city, address, phone, working_hours,
               pricing_and_services, knowledge_base, first_message, system_prompt,
               config_json, is_active
             ) VALUES (?, ?, ?, ?, ?, 1.00, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)'
        )->execute([
            $agentId,
            $newUserId,
            $agentConfig['name'],
            $niche,
            $voice,
            'friendly',
            $companyName,
            $city,
            '',
            $ownerPhoneE164,
            $agentConfig['workingHours'],
            '',
            '',
            $firstMsg,
            '',
            json_encode($agentConfig, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        ]);

        $defaultSip = [
            'assignedDid' => '',
            'provider' => 'mts',
            'sipServer' => 'sip.mts.by:5060',
            'sipLogin' => '',
            'callerId' => $ownerPhoneE164,
            'status' => 'disconnected',
            'byoSipMode' => true,
            'fallbackEnabled' => true,
            'fallbackPhone' => $ownerPhoneE164,
            'fallbackTrigger' => 'human_request',
            'warmTransferEnabled' => true,
            'transferPhone' => $ownerPhoneE164,
            'transferTriggers' => ['human_request', 'conflict_or_complaint'],
            'whisperMessage' => 'Перевод звонка от ИИ-администратора Voxi.by',
            'sendTelegramSummaryOnTransfer' => true,
            'piiMaskingEnabled' => true,
            'recordingDisclaimerEnabled' => true,
            'disclaimerText' => 'Разговор записывается в целях контроля качества.',
        ];
        $pdo->prepare(
            'INSERT INTO integrations (id, user_id, sip_provider, sip_server, sip_caller_id, sip_status, sip_json)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            voxi_uuid(),
            $newUserId,
            'mts',
            'sip.mts.by:5060',
            $ownerPhoneE164,
            'disconnected',
            json_encode($defaultSip, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        ]);

        $stmtCreatedU = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
        $stmtCreatedU->execute([$newUserId]);
        $uRow = $stmtCreatedU->fetch();
        if (is_array($uRow)) {
            voxi_get_or_create_open_invoice($pdo, $uRow);
        }

        $sourceLeadId = trim((string)($body['sourceLeadId'] ?? ''));
        if ($sourceLeadId !== '') {
            try {
                $pdo->prepare("UPDATE lead_requests SET status = 'converted' WHERE id = ?")
                    ->execute([$sourceLeadId]);
            } catch (Throwable) {
                // non-fatal
            }
        }

        $pdo->commit();
    } catch (Throwable $ce) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('[voxi][admin_create_client] ' . $ce->getMessage());
        voxi_json(['ok' => false, 'error' => 'Ошибка создания клиента в БД'], 500);
    }

    voxi_json([
        'ok' => true,
        'clientId' => $newUserId,
        'email' => $email,
        'password' => $rawPassword,
        'companyName' => $companyName,
        'unp' => $unpDigits,
        'ownerPhone' => $ownerPhoneE164,
        'businessSphere' => $businessSphere,
    ]);
}

// --- POST ?action=admin_update_lead_status (Управление статусом и заметкой заявки с лендинга в #admin) ---
if ($action === 'admin_update_lead_status') {
    if (!voxi_verify_admin_request($VOXI_CONFIG, $body)) {
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация администратора'], 401);
    }
    $leadId = trim((string)($body['leadId'] ?? ''));
    if ($leadId === '') {
        voxi_json(['ok' => false, 'error' => 'Не указан ID заявки'], 400);
    }
    $hasStatus = array_key_exists('status', $body) && $body['status'] !== null && trim((string)$body['status']) !== '';
    $hasNote = array_key_exists('adminNote', $body);
    if (!$hasStatus && !$hasNote) {
        voxi_json(['ok' => false, 'error' => 'Не переданы поля для обновления заявки'], 400);
    }

    $fields = [];
    $params = [];
    $nextStatus = null;
    $nextNote = null;
    if ($hasStatus) {
        $nextStatus = trim((string)$body['status']);
        if (!in_array($nextStatus, ['new', 'in_progress', 'converted', 'archived'], true)) {
            voxi_json(['ok' => false, 'error' => 'Некорректный статус заявки'], 400);
        }
        $fields[] = 'status = ?';
        $params[] = $nextStatus;
    }
    if ($hasNote) {
        $nextNote = mb_substr(trim((string)($body['adminNote'] ?? '')), 0, 1000);
        $fields[] = 'admin_note = ?';
        $params[] = $nextNote !== '' ? $nextNote : null;
    }
    $params[] = $leadId;
    $pdo->prepare('UPDATE lead_requests SET ' . implode(', ', $fields) . ' WHERE id = ?')->execute($params);
    voxi_json([
        'ok' => true,
        'leadId' => $leadId,
        'status' => $nextStatus,
        'adminNote' => $nextNote,
    ]);
}

// --- POST ?action=admin_delete_lead (Удаление спам/тестовой заявки) ---
if ($action === 'admin_delete_lead') {
    if (!voxi_verify_admin_request($VOXI_CONFIG, $body)) {
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация администратора'], 401);
    }
    $leadId = trim((string)($body['leadId'] ?? ''));
    if ($leadId === '') {
        voxi_json(['ok' => false, 'error' => 'Не указан ID заявки'], 400);
    }
    $pdo->prepare('DELETE FROM lead_requests WHERE id = ?')->execute([$leadId]);
    voxi_json(['ok' => true, 'leadId' => $leadId]);
}

// --- POST ?action=admin_impersonate_client (Вход «глазами клиента» без сброса его пароля и сессий) ---
if ($action === 'admin_impersonate_client') {
    if (!voxi_verify_admin_request($VOXI_CONFIG, $body)) {
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация администратора'], 401);
    }
    $targetClientId = trim((string)($body['clientId'] ?? ''));
    if ($targetClientId === '') {
        voxi_json(['ok' => false, 'error' => 'Не указан ID клиента'], 400);
    }
    $stmtU = $pdo->prepare('SELECT id, company_name, email FROM users WHERE id = ? LIMIT 1');
    $stmtU->execute([$targetClientId]);
    $targetUser = $stmtU->fetch();
    if (!is_array($targetUser)) {
        voxi_json(['ok' => false, 'error' => 'Клиент не найден'], 404);
    }
    // Создаём отдельную клиентскую сессию (HttpOnly cookie voxi_session), не удаляя активные сессии клиента
    voxi_issue_session($pdo, $targetClientId);
    voxi_json([
        'ok' => true,
        'redirectUrl' => '/dashboard',
        'companyName' => (string)($targetUser['company_name'] ?: $targetUser['email']),
    ]);
}

// --- POST ?action=admin_delete_client (Удаление тестового аккаунта клиента и всех связанных данных) ---
if ($action === 'admin_delete_client') {
    if (!voxi_verify_admin_request($VOXI_CONFIG, $body)) {
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация администратора'], 401);
    }
    $targetClientId = trim((string)($body['clientId'] ?? ''));
    if ($targetClientId === '') {
        voxi_json(['ok' => false, 'error' => 'Не указан ID клиента'], 400);
    }
    $stmtU = $pdo->prepare('SELECT id, company_name, email FROM users WHERE id = ? LIMIT 1');
    $stmtU->execute([$targetClientId]);
    $targetUser = $stmtU->fetch();
    if (!is_array($targetUser)) {
        voxi_json(['ok' => false, 'error' => 'Клиент не найден'], 404);
    }

    $pdo->beginTransaction();
    try {
        $pdo->prepare('DELETE FROM user_sessions WHERE user_id = ?')->execute([$targetClientId]);
        $pdo->prepare('DELETE FROM assistants WHERE user_id = ?')->execute([$targetClientId]);
        $pdo->prepare('DELETE FROM integrations WHERE user_id = ?')->execute([$targetClientId]);
        $pdo->prepare('DELETE FROM call_logs WHERE user_id = ?')->execute([$targetClientId]);
        $pdo->prepare('DELETE FROM minute_transactions WHERE user_id = ?')->execute([$targetClientId]);
        $pdo->prepare('DELETE FROM payment_orders WHERE user_id = ?')->execute([$targetClientId]);
        $pdo->prepare('DELETE FROM monthly_invoices WHERE user_id = ?')->execute([$targetClientId]);
        $pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$targetClientId]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('admin_delete_client error: ' . $e->getMessage());
        voxi_json(['ok' => false, 'error' => 'Ошибка удаления клиента из базы данных'], 500);
    }

    voxi_json([
        'ok' => true,
        'clientId' => $targetClientId,
        'companyName' => (string)($targetUser['company_name'] ?: $targetUser['email']),
    ]);
}

// --- POST ?action=admin_delete_call (Удаление ошибочного/тестового звонка из call_logs) ---
if ($action === 'admin_delete_call') {
    if (!voxi_verify_admin_request($VOXI_CONFIG, $body)) {
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация администратора'], 401);
    }
    $callId = trim((string)($body['callId'] ?? ''));
    if ($callId === '') {
        voxi_json(['ok' => false, 'error' => 'Не указан ID звонка'], 400);
    }
    $pdo->prepare('DELETE FROM call_logs WHERE id = ?')->execute([$callId]);
    voxi_json(['ok' => true, 'callId' => $callId]);
}

// --- POST ?action=admin_clear_test_calls (Очистка всех тестовых звонков call-live-* / test-*) ---
if ($action === 'admin_clear_test_calls') {
    if (!voxi_verify_admin_request($VOXI_CONFIG, $body)) {
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация администратора'], 401);
    }
    $stmtDel = $pdo->prepare("DELETE FROM call_logs WHERE id LIKE 'call-live-%' OR id LIKE 'test-%' OR captured_data LIKE '%\"isTest\":true%'");
    $stmtDel->execute();
    voxi_json(['ok' => true, 'deletedCount' => $stmtDel->rowCount()]);
}

// --- POST ?action=admin_get_client_workspace (Загрузка настроек бота клиента для #admin) ---
if ($action === 'admin_get_client_workspace') {
    if (!voxi_verify_admin_request($VOXI_CONFIG, $body)) {
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация администратора'], 401);
    }
    $targetClientId = trim((string)($body['clientId'] ?? ''));
    if ($targetClientId === '') {
        voxi_json(['ok' => false, 'error' => 'Не указан ID клиента'], 400);
    }
    $stmtU = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $stmtU->execute([$targetClientId]);
    $targetUser = $stmtU->fetch();
    if (!is_array($targetUser)) {
        voxi_json(['ok' => false, 'error' => 'Клиент не найден'], 404);
    }
    $bundle = voxi_load_workspace_bundle($pdo, $targetUser, true);
    voxi_json(array_merge(['ok' => true], $bundle));
}

// --- POST ?action=admin_save_client_workspace (Сохранение бота и интеграций клиента из #admin) ---
if ($action === 'admin_save_client_workspace') {
    if (!voxi_verify_admin_request($VOXI_CONFIG, $body)) {
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация администратора'], 401);
    }
    $targetClientId = trim((string)($body['clientId'] ?? ''));
    if ($targetClientId === '') {
        voxi_json(['ok' => false, 'error' => 'Не указан ID клиента'], 400);
    }
    $stmtU = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $stmtU->execute([$targetClientId]);
    $targetUser = $stmtU->fetch();
    if (!is_array($targetUser)) {
        voxi_json(['ok' => false, 'error' => 'Клиент не найден'], 404);
    }

    if (isset($body['agent']) && is_array($body['agent'])) {
        $agent = $body['agent'];
        $stmtExisting = $pdo->prepare('SELECT id, vox_sip_registration_id FROM assistants WHERE user_id = ? LIMIT 1');
        $stmtExisting->execute([$targetClientId]);
        $existingRow = $stmtExisting->fetch();
        $agentId = (is_array($existingRow) && !empty($existingRow['id'])) ? (string)$existingRow['id'] : voxi_uuid();
        $existingRegId = (is_array($existingRow) && !empty($existingRow['vox_sip_registration_id']))
            ? (string)$existingRow['vox_sip_registration_id']
            : null;

        $name = mb_substr(trim((string)($agent['name'] ?? 'Голосовой ассистент')), 0, 200);
        $niche = mb_substr(trim((string)($agent['niche'] ?? 'auto_service')), 0, 64);
        $businessActivity = mb_substr(trim((string)($agent['businessActivity'] ?? ($targetUser['business_sphere'] ?? ''))), 0, 190);
        $voice = mb_substr(trim((string)($agent['voice'] ?? 'anna')), 0, 32);
        $speechRate = max(0.7, min(1.3, (float)($agent['speechRate'] ?? 1.0)));
        $formality = in_array(($agent['formality'] ?? ''), ['formal', 'friendly'], true) ? (string)$agent['formality'] : 'friendly';
        $companyName = mb_substr(trim((string)($agent['companyName'] ?? $targetUser['company_name'])), 0, 200);
        $city = mb_substr(trim((string)($agent['city'] ?? 'Минск')), 0, 120);
        $address = mb_substr(trim((string)($agent['address'] ?? '')), 0, 250);
        $phone = mb_substr(trim((string)($agent['phone'] ?? '')), 0, 64);
        $workingHours = mb_substr(trim((string)($agent['workingHours'] ?? '')), 0, 250);
        $pricing = (string)($agent['pricingAndServices'] ?? '');
        $kb = (string)($agent['knowledgeBase'] ?? '');
        $firstMsg = (string)($agent['firstMessage'] ?? '');
        $sysPrompt = (string)($agent['systemPrompt'] ?? '');
        $incomingRegId = !empty($agent['sipRegistrationId']) ? mb_substr(trim((string)$agent['sipRegistrationId']), 0, 128) : null;
        $sipRegId = $incomingRegId ?? $existingRegId;
        $isSuspended = ((string)($targetUser['billing_status'] ?? 'active')) === 'suspended';
        $isActive = $isSuspended ? 0 : (!isset($agent['isActive']) || (bool)$agent['isActive'] ? 1 : 0);
        $agent['id'] = $agentId;
        if ($sipRegId !== null) {
            $agent['sipRegistrationId'] = $sipRegId;
        }
        $configJson = json_encode($agent, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        if (is_array($existingRow)) {
            $pdo->prepare(
                'UPDATE assistants SET
                   name = ?, niche = ?, voice = ?, speech_rate = ?, formality = ?,
                   company_name = ?, city = ?, address = ?, phone = ?, working_hours = ?,
                   pricing_and_services = ?, knowledge_base = ?, first_message = ?, system_prompt = ?,
                   config_json = ?, vox_sip_registration_id = ?, is_active = ?, updated_at = NOW()
                 WHERE user_id = ?'
            )->execute([
                $name, $niche, $voice, $speechRate, $formality,
                $companyName, $city, $address, $phone, $workingHours,
                $pricing, $kb, $firstMsg, $sysPrompt,
                $configJson, $sipRegId, $isActive, $targetClientId,
            ]);
        } else {
            $pdo->prepare(
                'INSERT INTO assistants (
                   id, user_id, name, niche, voice, speech_rate, formality,
                   company_name, city, address, phone, working_hours,
                   pricing_and_services, knowledge_base, first_message, system_prompt,
                   config_json, vox_sip_registration_id, is_active
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute([
                $agentId, $targetClientId, $name, $niche, $voice, $speechRate, $formality,
                $companyName, $city, $address, $phone, $workingHours,
                $pricing, $kb, $firstMsg, $sysPrompt,
                $configJson, $sipRegId, $isActive,
            ]);
        }

        $pdo->prepare('UPDATE users SET company_name = ?, niche = ?, business_sphere = COALESCE(NULLIF(?, \'\'), business_sphere), updated_at = NOW() WHERE id = ?')
            ->execute([$companyName, $niche, $businessActivity, $targetClientId]);
    }

    if (isset($body['sipSettings']) || isset($body['telegramSettings']) || isset($body['webhookSettings'])) {
        $stmtCur = $pdo->prepare('SELECT * FROM integrations WHERE user_id = ? LIMIT 1');
        $stmtCur->execute([$targetClientId]);
        $existing = $stmtCur->fetch();

        $existingSipDecoded = (is_array($existing) && !empty($existing['sip_json']))
            ? (json_decode((string)$existing['sip_json'], true) ?: [])
            : [];
        $sip = isset($body['sipSettings']) && is_array($body['sipSettings'])
            ? $body['sipSettings']
            : $existingSipDecoded;
        if (!is_array($sip)) {
            $sip = [];
        }
        if (isset($body['sipSettings']) && is_array($body['sipSettings'])) {
            // Не затираем ранее сохранённый SIP-пароль, если поле не менялось
            if (trim((string)($sip['sipPassword'] ?? '')) === '' && !empty($existingSipDecoded['sipPassword'])) {
                $sip['sipPassword'] = (string)$existingSipDecoded['sipPassword'];
            }
            $didVal = trim((string)($sip['assignedDid'] ?? ''));
            $callerVal = trim((string)($sip['callerId'] ?? ''));
            $resolvedDid = $didVal !== '' ? $didVal : $callerVal;
            $sip['assignedDid'] = $resolvedDid;
            $sip['callerId'] = $resolvedDid;
            // Реальный статус connected подтверждается только после регистрации SIP в Voximplant
            $stmtReg = $pdo->prepare('SELECT vox_sip_registration_id FROM assistants WHERE user_id = ? LIMIT 1');
            $stmtReg->execute([$targetClientId]);
            $regRow = $stmtReg->fetch();
            $hasVoxReg = is_array($regRow) && trim((string)($regRow['vox_sip_registration_id'] ?? '')) !== '';
            $sip['status'] = $hasVoxReg ? 'connected' : 'disconnected';
        }
        $tg = isset($body['telegramSettings']) && is_array($body['telegramSettings'])
            ? $body['telegramSettings']
            : (is_array($existing) && !empty($existing['telegram_json']) ? json_decode((string)$existing['telegram_json'], true) : []);
        $wh = isset($body['webhookSettings']) && is_array($body['webhookSettings'])
            ? $body['webhookSettings']
            : (is_array($existing) && !empty($existing['webhook_json']) ? json_decode((string)$existing['webhook_json'], true) : []);

        $whUrl = trim(mb_substr((string)($wh['webhookUrl'] ?? ''), 0, 512));
        if ($whUrl !== '') {
            $ssrfErr = voxi_validate_webhook_safety($whUrl);
            if ($ssrfErr !== null) {
                voxi_json(['ok' => false, 'error' => $ssrfErr], 400);
            }
        }

        $pdo->prepare(
            'INSERT INTO integrations (
               id, user_id, sip_provider, sip_server, sip_login, sip_caller_id, sip_status, sip_json,
               telegram_chat_id, telegram_enabled, telegram_json,
               webhook_url, webhook_enabled, webhook_json
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               sip_provider = VALUES(sip_provider),
               sip_server = VALUES(sip_server),
               sip_login = VALUES(sip_login),
               sip_caller_id = VALUES(sip_caller_id),
               sip_status = VALUES(sip_status),
               sip_json = VALUES(sip_json),
               telegram_chat_id = VALUES(telegram_chat_id),
               telegram_enabled = VALUES(telegram_enabled),
               telegram_json = VALUES(telegram_json),
               webhook_url = VALUES(webhook_url),
               webhook_enabled = VALUES(webhook_enabled),
               webhook_json = VALUES(webhook_json),
               updated_at = NOW()'
        )->execute([
            voxi_uuid(),
            $targetClientId,
            mb_substr((string)($sip['provider'] ?? 'mts'), 0, 64),
            mb_substr((string)($sip['sipServer'] ?? 'sip.mts.by:5060'), 0, 191),
            mb_substr((string)($sip['sipLogin'] ?? ''), 0, 191),
            mb_substr((string)($sip['callerId'] ?? ''), 0, 64),
            mb_substr((string)($sip['status'] ?? 'disconnected'), 0, 32),
            json_encode($sip, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            mb_substr((string)($tg['chatId'] ?? ''), 0, 128),
            !empty($tg['isEnabled']) ? 1 : 0,
            json_encode($tg, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            $whUrl,
            !empty($wh['isEnabled']) ? 1 : 0,
            json_encode($wh, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        ]);
    }

    voxi_json(['ok' => true, 'clientId' => $targetClientId]);
}

// --- POST ?action=admin_reset_client_password (Сброс пароля клиента и отзыв его сессий из #admin) ---
if ($action === 'admin_reset_client_password') {
    if (!voxi_verify_admin_request($VOXI_CONFIG, $body)) {
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация администратора'], 401);
    }
    $targetClientId = trim((string)($body['clientId'] ?? ''));
    if ($targetClientId === '') {
        voxi_json(['ok' => false, 'error' => 'Не указан ID клиента'], 400);
    }
    $stmtU = $pdo->prepare('SELECT id, email, company_name, unp, owner_phone FROM users WHERE id = ? LIMIT 1');
    $stmtU->execute([$targetClientId]);
    $targetUser = $stmtU->fetch();
    if (!is_array($targetUser)) {
        voxi_json(['ok' => false, 'error' => 'Клиент не найден в базе данных'], 404);
    }

    $rawPassword = trim((string)($body['newPassword'] ?? ''));
    if ($rawPassword !== '' && mb_strlen($rawPassword) < 6) {
        voxi_json(['ok' => false, 'error' => 'Пароль должен содержать минимум 6 символов'], 400);
    }
    if ($rawPassword === '') {
        $alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
        $rawPassword = '';
        for ($i = 0; $i < 10; $i++) {
            $rawPassword .= $alphabet[random_int(0, strlen($alphabet) - 1)];
        }
    }

    $passwordHash = password_hash($rawPassword, PASSWORD_BCRYPT);
    $pdo->beginTransaction();
    try {
        $pdo->prepare('UPDATE users SET password_hash = ?, updated_at = NOW() WHERE id = ?')
            ->execute([$passwordHash, $targetClientId]);
        $pdo->prepare('DELETE FROM user_sessions WHERE user_id = ?')
            ->execute([$targetClientId]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('[voxi][admin_reset_client_password] ' . $e->getMessage());
        voxi_json(['ok' => false, 'error' => 'Не удалось сбросить пароль клиента'], 500);
    }

    voxi_json([
        'ok' => true,
        'clientId' => $targetClientId,
        'email' => (string)$targetUser['email'],
        'companyName' => (string)($targetUser['company_name'] ?? ''),
        'unp' => (string)($targetUser['unp'] ?? ''),
        'ownerPhone' => (string)($targetUser['owner_phone'] ?? ''),
        'password' => $rawPassword,
    ]);
}

// --- POST ?action=admin_update_client_profile (Редактирование реквизитов, контактов и статуса биллинга клиента) ---
if ($action === 'admin_update_client_profile') {
    if (!voxi_verify_admin_request($VOXI_CONFIG, $body)) {
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация администратора'], 401);
    }
    $targetClientId = trim((string)($body['clientId'] ?? ''));
    if ($targetClientId === '') {
        voxi_json(['ok' => false, 'error' => 'Не указан ID клиента'], 400);
    }
    $stmtU = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $stmtU->execute([$targetClientId]);
    $targetUser = $stmtU->fetch();
    if (!is_array($targetUser)) {
        voxi_json(['ok' => false, 'error' => 'Клиент не найден в базе данных'], 404);
    }

    $companyName = mb_substr(trim((string)($body['companyName'] ?? $targetUser['company_name'])), 0, 200);
    $unpDigits = preg_replace('/\D+/', '', (string)($body['unp'] ?? ($targetUser['unp'] ?? ''))) ?? '';
    $legalAddress = mb_substr(trim((string)($body['legalAddress'] ?? ($targetUser['legal_address'] ?? ''))), 0, 250);
    $bankIban = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string)($body['bankIban'] ?? ($targetUser['bank_iban'] ?? ''))) ?? '');
    $bankIban = substr($bankIban, 0, 34);
    $bankBic = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string)($body['bankBic'] ?? ($targetUser['bank_bic'] ?? ''))) ?? '');
    $bankBic = substr($bankBic, 0, 16);
    $bankName = mb_substr(trim((string)($body['bankName'] ?? ($targetUser['bank_name'] ?? ''))), 0, 190);
    $signatoryName = mb_substr(trim((string)($body['signatoryName'] ?? ($targetUser['signatory_name'] ?? ''))), 0, 190);
    $ownerPhoneRaw = trim((string)($body['ownerPhone'] ?? ($targetUser['owner_phone'] ?? '')));
    $ownerPhoneDigits = preg_replace('/\D+/', '', $ownerPhoneRaw) ?? '';
    $email = mb_strtolower(trim((string)($body['email'] ?? $targetUser['email'])));
    $businessSphere = mb_substr(trim((string)($body['businessSphere'] ?? ($targetUser['business_sphere'] ?? ''))), 0, 190);
    $city = mb_substr(trim((string)($body['city'] ?? 'Минск')), 0, 120) ?: 'Минск';
    $billingStatus = in_array(($body['billingStatus'] ?? ($targetUser['billing_status'] ?? 'active')), ['active', 'grace', 'suspended'], true)
        ? (string)($body['billingStatus'] ?? $targetUser['billing_status'])
        : 'active';

    if ($companyName === '') {
        voxi_json(['ok' => false, 'error' => 'Укажите название компании или ИП'], 400);
    }
    if ($unpDigits !== '' && strlen($unpDigits) !== 9) {
        voxi_json(['ok' => false, 'error' => 'УНП должен состоять ровно из 9 цифр'], 400);
    }
    if ($ownerPhoneDigits !== '' && !preg_match('/^375(29|33|44|25|17|15|16|21|22|23)\d{7}$/', $ownerPhoneDigits)) {
        voxi_json(['ok' => false, 'error' => 'Укажите корректный белорусский телефон (+375...)'], 400);
    }
    if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        voxi_json(['ok' => false, 'error' => 'Укажите корректный Email клиента'], 400);
    }

    $ratePerMinute = voxi_user_rate_per_minute($targetUser);
    if (array_key_exists('ratePerMinute', $body) && $body['ratePerMinute'] !== '' && $body['ratePerMinute'] !== null) {
        if (!is_numeric($body['ratePerMinute'])) {
            voxi_json(['ok' => false, 'error' => 'Укажите корректную ставку минуты (BYN)'], 400);
        }
        $ratePerMinute = round((float)$body['ratePerMinute'], 2);
        if ($ratePerMinute < 0.05 || $ratePerMinute > 10.00) {
            voxi_json(['ok' => false, 'error' => 'Ставка минуты должна быть от 0.05 до 10.00 BYN'], 400);
        }
    }

    $creditLimitByn = voxi_user_credit_limit_byn($targetUser);
    if (array_key_exists('creditLimitByn', $body) && $body['creditLimitByn'] !== '' && $body['creditLimitByn'] !== null) {
        if (!is_numeric($body['creditLimitByn'])) {
            voxi_json(['ok' => false, 'error' => 'Укажите корректный лимит постоплаты (BYN)'], 400);
        }
        $creditLimitByn = round((float)$body['creditLimitByn'], 2);
        if ($creditLimitByn < 10.00 || $creditLimitByn > 50000.00) {
            voxi_json(['ok' => false, 'error' => 'Лимит постоплаты должен быть от 10 до 50 000 BYN'], 400);
        }
    }

    if ($email !== mb_strtolower((string)$targetUser['email'])) {
        $chkEmail = $pdo->prepare('SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1');
        $chkEmail->execute([$email, $targetClientId]);
        if ($chkEmail->fetch()) {
            voxi_json(['ok' => false, 'error' => 'Другой клиент с таким Email уже существует'], 409);
        }
    }

    $ownerPhoneE164 = $ownerPhoneDigits !== '' ? ('+' . $ownerPhoneDigits) : (string)($targetUser['owner_phone'] ?? '');

    $pdo->beginTransaction();
    try {
        $pdo->prepare(
            'UPDATE users
             SET company_name = ?, unp = ?, legal_address = ?, bank_iban = ?, bank_bic = ?, bank_name = ?, signatory_name = ?, owner_phone = ?, email = ?, business_sphere = ?, billing_status = ?, rate_per_minute = ?, credit_limit_byn = ?, updated_at = NOW()
             WHERE id = ?'
        )->execute([
            $companyName,
            $unpDigits,
            $legalAddress !== '' ? $legalAddress : null,
            $bankIban !== '' ? $bankIban : null,
            $bankBic !== '' ? $bankBic : null,
            $bankName !== '' ? $bankName : null,
            $signatoryName !== '' ? $signatoryName : null,
            $ownerPhoneE164,
            $email,
            $businessSphere,
            $billingStatus,
            $ratePerMinute,
            $creditLimitByn,
            $targetClientId,
        ]);

        $pdo->prepare(
            "UPDATE monthly_invoices
             SET rate_per_minute = ?,
                 minutes_amount_byn = ROUND(billable_minutes * ?, 2),
                 total_amount_byn = ROUND(billable_minutes * ?, 2) + subscription_fee_byn,
                 updated_at = NOW()
             WHERE user_id = ? AND period_ym = ? AND status = 'open'"
        )->execute([$ratePerMinute, $ratePerMinute, $ratePerMinute, $targetClientId, date('Y-m')]);

        $pdo->prepare(
            'UPDATE assistants SET company_name = ?, city = ?, updated_at = NOW() WHERE user_id = ?'
        )->execute([$companyName, $city, $targetClientId]);

        $liveDebtAfter = voxi_calculate_unpaid_debt($pdo, $targetClientId);
        if ($billingStatus === 'suspended' || $liveDebtAfter >= $creditLimitByn) {
            if ($liveDebtAfter >= $creditLimitByn) {
                $pdo->prepare("UPDATE users SET billing_status = 'suspended', updated_at = NOW() WHERE id = ?")
                    ->execute([$targetClientId]);
            }
            $pdo->prepare('UPDATE assistants SET is_active = 0, updated_at = NOW() WHERE user_id = ?')
                ->execute([$targetClientId]);
        } elseif ($billingStatus === 'active' && (string)($targetUser['billing_status'] ?? '') === 'suspended' && $liveDebtAfter < $creditLimitByn) {
            $pdo->prepare('UPDATE assistants SET is_active = 1, updated_at = NOW() WHERE user_id = ?')
                ->execute([$targetClientId]);
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('[voxi][admin_update_client_profile] ' . $e->getMessage());
        voxi_json(['ok' => false, 'error' => 'Не удалось обновить профиль клиента'], 500);
    }

    voxi_json(['ok' => true, 'clientId' => $targetClientId]);
}

// --- POST ?action=signup (Публичная саморегистрация закрыта — подключение только под ключ) ---
if ($action === 'signup') {
    voxi_json([
        'ok' => false,
        'error' => 'Самостоятельная регистрация закрыта. Оставьте заявку на главной странице Voxi.by — инженер настроит голосового ИИ-администратора за 1–2 рабочих дня и выдаст доступ в кабинет.',
    ], 403);
}

// --- POST ?action=signin ---
if ($action === 'signin') {
    voxi_enforce_rate_limit('signin', 10, 60);
    $email = mb_strtolower(trim((string)($body['email'] ?? '')));
    $password = (string)($body['password'] ?? '');

    if ($email === '' || $password === '') {
        voxi_json(['ok' => false, 'error' => 'Укажите email и пароль'], 400);
    }

    $stmt = $pdo->prepare('SELECT * FROM users WHERE email = ? LIMIT 1');
    $stmt->execute([$email]);
    $userRow = $stmt->fetch();

    if (!is_array($userRow) || !password_verify($password, (string)$userRow['password_hash'])) {
        voxi_json(['ok' => false, 'error' => 'Неверный адрес электронной почты или пароль'], 401);
    }

    voxi_issue_session($pdo, (string)$userRow['id']);
    $bundle = voxi_load_workspace_bundle($pdo, $userRow);

    voxi_json(array_merge(['ok' => true], $bundle));
}

// --- POST ?action=signout ---
if ($action === 'signout') {
    $token = voxi_extract_session_token();
    if ($token !== '') {
        $tokenHash = hash('sha256', $token);
        $pdo->prepare('DELETE FROM user_sessions WHERE token_hash = ?')->execute([$tokenHash]);
    }
    voxi_clear_session_cookie();
    voxi_json(['ok' => true]);
}

// --- POST ?action=reset_password ---
if ($action === 'reset_password') {
    voxi_enforce_rate_limit('reset_password', 5, 60);
    $email = mb_strtolower(trim((string)($body['email'] ?? '')));
    if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        voxi_json(['ok' => false, 'error' => 'Пожалуйста, введите корректный адрес электронной почты'], 400);
    }

    $stmt = $pdo->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
    $stmt->execute([$email]);
    $userRow = $stmt->fetch();

    if (is_array($userRow)) {
        $rawReset = bin2hex(random_bytes(24));
        $resetHash = hash('sha256', $rawReset);
        $pdo->prepare(
            'UPDATE users SET reset_token_hash = ?, reset_token_expires_at = DATE_ADD(NOW(), INTERVAL 1 HOUR) WHERE id = ?'
        )->execute([$resetHash, $userRow['id']]);

        $rawHost = trim((string)($_SERVER['HTTP_HOST'] ?? 'voxi.by'));
        $hostWithoutPort = strtolower((string)explode(':', $rawHost)[0]);
        $allowedHosts = ['voxi.by', 'www.voxi.by', 'localhost', '127.0.0.1'];
        $safeHost = in_array($hostWithoutPort, $allowedHosts, true) ? $hostWithoutPort : 'voxi.by';
        $safeBaseUrl = in_array($hostWithoutPort, $allowedHosts, true)
            ? (($hostWithoutPort === 'localhost' || $hostWithoutPort === '127.0.0.1') ? "http://{$rawHost}" : "https://{$rawHost}")
            : 'https://voxi.by';
        $resetUrl = "{$safeBaseUrl}/?reset_token={$rawReset}&email=" . urlencode($email);
        $mailBody = "Здравствуйте!\n\nДля смены пароля в личном кабинете Voxi.by перейдите по ссылке (действует 1 час):\n{$resetUrl}\n\nЕсли вы не запрашивали сброс пароля, просто проигнорируйте это письмо.";
        voxi_send_email($VOXI_CONFIG, $email, 'Восстановление пароля Voxi.by', $mailBody, $safeHost);
    }

    voxi_json([
        'ok' => true,
        'message' => 'Если аккаунт с этим email зарегистрирован, инструкция по восстановлению отправлена на почту.',
    ]);
}

// --- POST ?action=confirm_reset_password ---
if ($action === 'confirm_reset_password') {
    voxi_enforce_rate_limit('confirm_reset_password', 5, 60);
    $email = mb_strtolower(trim((string)($body['email'] ?? '')));
    $resetToken = strtolower(trim((string)($body['resetToken'] ?? '')));
    $newPassword = (string)($body['newPassword'] ?? '');

    if ($email === '' || $resetToken === '' || mb_strlen($newPassword) < 6) {
        voxi_json(['ok' => false, 'error' => 'Укажите новый пароль не менее 6 символов'], 400);
    }

    $resetHash = hash('sha256', $resetToken);
    $stmt = $pdo->prepare(
        'SELECT * FROM users WHERE email = ? AND reset_token_hash = ? AND reset_token_expires_at > NOW() LIMIT 1'
    );
    $stmt->execute([$email, $resetHash]);
    $userRow = $stmt->fetch();

    if (!is_array($userRow)) {
        voxi_json(['ok' => false, 'error' => 'Ссылка для сброса пароля устарела или недействительна'], 400);
    }

    $newHash = password_hash($newPassword, PASSWORD_BCRYPT);
    $pdo->prepare(
        'UPDATE users SET password_hash = ?, reset_token_hash = NULL, reset_token_expires_at = NULL WHERE id = ?'
    )->execute([$newHash, $userRow['id']]);

    // Отзываем все старые активные сессии пользователя при смене пароля
    $pdo->prepare('DELETE FROM user_sessions WHERE user_id = ?')->execute([$userRow['id']]);

    voxi_issue_session($pdo, (string)$userRow['id']);
    $bundle = voxi_load_workspace_bundle($pdo, $userRow);
    voxi_json(array_merge(['ok' => true], $bundle));
}

// Все дальнейшие действия требуют авторизованной сессии
$authUser = voxi_find_authenticated_user($pdo);
if (!$authUser) {
    voxi_json(['ok' => false, 'error' => 'Сессия истекла, пожалуйста войдите заново'], 401);
}
$userId = (string)$authUser['id'];

// --- POST ?action=change_password (Смена пароля авторизованным клиентом в кабинете) ---
if ($action === 'change_password') {
    voxi_enforce_rate_limit('change_password', 5, 60);
    $currentPassword = (string)($body['currentPassword'] ?? '');
    $newPassword = (string)($body['newPassword'] ?? '');
    if ($currentPassword === '' || mb_strlen($newPassword) < 6) {
        voxi_json(['ok' => false, 'error' => 'Укажите текущий пароль и новый пароль (не менее 6 символов)'], 400);
    }
    if (!password_verify($currentPassword, (string)$authUser['password_hash'])) {
        voxi_json(['ok' => false, 'error' => 'Текущий пароль указан неверно'], 400);
    }
    $newHash = password_hash($newPassword, PASSWORD_BCRYPT);
    $pdo->prepare('UPDATE users SET password_hash = ?, updated_at = NOW() WHERE id = ?')
        ->execute([$newHash, $userId]);
    // Отзываем старые сессии и сразу перевыпускаем свежую HttpOnly-сессию для текущего устройства
    $pdo->prepare('DELETE FROM user_sessions WHERE user_id = ?')->execute([$userId]);
    voxi_issue_session($pdo, $userId);
    voxi_json(['ok' => true, 'message' => 'Пароль успешно обновлён']);
}

// --- POST ?action=get_call_logs (Пагинация и фильтрация журнала звонков клиента сверх первых 50) ---
if ($action === 'get_call_logs') {
    $page = max(1, (int)($body['page'] ?? 1));
    $limit = min(100, max(10, (int)($body['limit'] ?? 50)));
    $offset = ($page - 1) * $limit;
    $status = trim((string)($body['status'] ?? ''));
    $dateFrom = trim((string)($body['dateFrom'] ?? ''));
    $dateTo = trim((string)($body['dateTo'] ?? ''));
    $search = mb_substr(trim((string)($body['search'] ?? '')), 0, 120);
    $includeTests = !empty($body['includeTests']);

    $where = ['user_id = ?'];
    $params = [$userId];

    if (!$includeTests) {
        $where[] = "id NOT LIKE 'call-live-%'";
        $where[] = "id NOT LIKE 'test-%'";
    }
    if (in_array($status, ['lead_captured', 'consultation', 'forwarded', 'spam', 'voicemail_detected'], true)) {
        $where[] = 'status = ?';
        $params[] = $status;
    }
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateFrom)) {
        $where[] = 'call_timestamp >= ?';
        $params[] = $dateFrom . ' 00:00:00';
    }
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateTo)) {
        $where[] = 'call_timestamp <= ?';
        $params[] = $dateTo . ' 23:59:59';
    }
    if ($search !== '') {
        $like = '%' . $search . '%';
        $where[] = '(caller_number LIKE ? OR caller_name LIKE ? OR summary LIKE ?)';
        $params[] = $like;
        $params[] = $like;
        $params[] = $like;
    }

    $whereSql = implode(' AND ', $where);
    $stmtCount = $pdo->prepare("SELECT COUNT(*) FROM call_logs WHERE {$whereSql}");
    $stmtCount->execute($params);
    $total = (int)$stmtCount->fetchColumn();

    $stmtPage = $pdo->prepare(
        "SELECT * FROM call_logs WHERE {$whereSql} ORDER BY call_timestamp DESC, created_at DESC LIMIT {$limit} OFFSET {$offset}"
    );
    $stmtPage->execute($params);
    $items = [];
    foreach ($stmtPage->fetchAll() as $row) {
        $items[] = voxi_format_call_log_row($row);
    }

    voxi_json([
        'ok' => true,
        'callLogs' => $items,
        'total' => $total,
        'page' => $page,
        'limit' => $limit,
        'hasMore' => ($offset + count($items)) < $total,
    ]);
}

// --- POST ?action=update_call_lead_status (Отметка обработки заявки клиентом: Новый / В работе / Обработан) ---
if ($action === 'update_call_lead_status') {
    $callId = trim((string)($body['callId'] ?? ''));
    $handledStatus = trim((string)($body['handledStatus'] ?? ''));
    if ($callId === '' || !in_array($handledStatus, ['new', 'in_progress', 'done'], true)) {
        voxi_json(['ok' => false, 'error' => 'Некорректные параметры статуса заявки'], 400);
    }
    $stmtCall = $pdo->prepare('SELECT captured_data FROM call_logs WHERE id = ? AND user_id = ? LIMIT 1');
    $stmtCall->execute([$callId, $userId]);
    $row = $stmtCall->fetch();
    if (!is_array($row)) {
        voxi_json(['ok' => false, 'error' => 'Звонок не найден'], 404);
    }
    $captured = json_decode((string)($row['captured_data'] ?? '{}'), true);
    if (!is_array($captured)) {
        $captured = [];
    }
    $captured['handledStatus'] = $handledStatus;
    $pdo->prepare('UPDATE call_logs SET captured_data = ? WHERE id = ? AND user_id = ?')
        ->execute([json_encode($captured, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $callId, $userId]);
    voxi_json(['ok' => true, 'callId' => $callId, 'handledStatus' => $handledStatus]);
}

// --- POST ?action=update_my_quick_notes (Безопасные оперативные заметки руководителя без правки systemPrompt) ---
if ($action === 'update_my_quick_notes') {
    voxi_enforce_rate_limit('quick_notes', 20, 60);

    $cleanText = static function ($raw, int $maxLen): string {
        $s = str_replace(["\r", "\n", "\t"], ' ', trim((string)$raw));
        $s = preg_replace('/\s{2,}/u', ' ', $s) ?? $s;
        return mb_substr(trim($s), 0, $maxLen);
    };

    $dailyPromo = $cleanText($body['dailyPromo'] ?? '', 240);
    $temporaryHours = $cleanText($body['temporaryHours'] ?? '', 160);
    $dutyRaw = trim((string)($body['dutyTransferPhone'] ?? ''));
    $dutyDigits = preg_replace('/\D+/', '', $dutyRaw) ?? '';
    $dutyNormalized = '';
    if ($dutyRaw !== '') {
        if (strlen($dutyDigits) === 12 && str_starts_with($dutyDigits, '375')) {
            $dutyNormalized = '+' . $dutyDigits;
        } elseif (preg_match('/^\d{2,6}$/', $dutyDigits)) {
            $dutyNormalized = $dutyDigits;
        } else {
            voxi_json([
                'ok' => false,
                'error' => 'Укажите белорусский номер (+375...) или внутренний добавочный (2–6 цифр), либо оставьте поле пустым.',
            ], 400);
        }
    }

    $stmtA = $pdo->prepare('SELECT id, config_json FROM assistants WHERE user_id = ? LIMIT 1');
    $stmtA->execute([$userId]);
    $aRow = $stmtA->fetch();
    if (!is_array($aRow)) {
        voxi_json(['ok' => false, 'error' => 'Профиль ассистента ещё настраивается инженером.'], 404);
    }

    $extra = !empty($aRow['config_json']) ? json_decode((string)$aRow['config_json'], true) : [];
    if (!is_array($extra)) {
        $extra = [];
    }
    $quickNotes = [
        'dailyPromo' => $dailyPromo,
        'temporaryHours' => $temporaryHours,
        'dutyTransferPhone' => $dutyNormalized,
        'updatedAt' => date('c'),
    ];
    $extra['quickNotes'] = $quickNotes;

    $pdo->prepare('UPDATE assistants SET config_json = ?, updated_at = NOW() WHERE user_id = ?')
        ->execute([json_encode($extra, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $userId]);

    voxi_json(['ok' => true, 'quickNotes' => $quickNotes]);
}

// --- POST ?action=toggle_my_bot (Единственный переключатель, доступный самому клиенту: пауза / запуск линии) ---
if ($action === 'toggle_my_bot') {
    $isSuspended = ((string)($authUser['billing_status'] ?? 'active')) === 'suspended';
    if ($isSuspended) {
        $clientLimitInt = (int)round(voxi_user_credit_limit_byn($authUser));
        voxi_json(['ok' => false, 'error' => "Линия приостановлена из-за достижения порога постоплаты {$clientLimitInt} BYN. Пожалуйста, оплатите текущий счёт."], 403);
    }
    $nextActive = !empty($body['isActive']) ? 1 : 0;
    $stmtCheck = $pdo->prepare('SELECT id FROM assistants WHERE user_id = ? LIMIT 1');
    $stmtCheck->execute([$userId]);
    if ($stmtCheck->fetch()) {
        $pdo->prepare('UPDATE assistants SET is_active = ?, updated_at = NOW() WHERE user_id = ?')
            ->execute([$nextActive, $userId]);
    } else {
        $companyName = (string)($authUser['company_name'] ?: 'Компания РБ');
        $niche = (string)($authUser['niche'] ?: 'auto_service');
        $voice = ($niche === 'auto_service') ? 'maxim' : 'anna';
        $voiceLabel = $voice === 'maxim' ? 'Максим' : 'Анна';
        $agentId = voxi_uuid();
        $firstMsg = "Здравствуйте! Вас приветствует компания «{$companyName}», голосовой ИИ-ассистент {$voiceLabel}. Разговор записывается в целях контроля качества. Чем могу вам помочь?";
        $agentConfig = [
            'id' => $agentId,
            'name' => "{$voiceLabel} — {$companyName}",
            'niche' => $niche,
            'businessActivity' => (string)($authUser['business_sphere'] ?? ''),
            'voice' => $voice,
            'speechRate' => 1.0,
            'formality' => 'friendly',
            'companyName' => $companyName,
            'city' => 'Минск',
            'address' => '',
            'phone' => (string)($authUser['owner_phone'] ?? ''),
            'workingHours' => 'Пн-Вс с 09:00 до 21:00',
            'pricingAndServices' => '',
            'knowledgeBase' => '',
            'firstMessage' => $firstMsg,
            'systemPrompt' => '',
            'isActive' => (bool)$nextActive,
        ];
        $pdo->prepare(
            'INSERT INTO assistants (
               id, user_id, name, niche, voice, speech_rate, formality,
               company_name, city, address, phone, working_hours,
               pricing_and_services, knowledge_base, first_message, system_prompt,
               config_json, is_active
             ) VALUES (?, ?, ?, ?, ?, 1.00, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $agentId,
            $userId,
            $agentConfig['name'],
            $niche,
            $voice,
            'friendly',
            $companyName,
            'Минск',
            '',
            (string)($authUser['owner_phone'] ?? ''),
            $agentConfig['workingHours'],
            '',
            '',
            $firstMsg,
            '',
            json_encode($agentConfig, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            $nextActive,
        ]);
    }
    voxi_json(['ok' => true, 'isActive' => (bool)$nextActive]);
}

voxi_json(['ok' => false, 'error' => 'Unknown action'], 400);
