<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

/**
 * Загрузка полного состояния личного кабинета пользователя из MySQL (ISPmanager)
 */
function voxi_load_workspace_bundle(PDO $pdo, array $userRow): array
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
            'vapiAssistantId' => $agentRow['vapi_assistant_id'] ?: ($extra['vapiAssistantId'] ?? null),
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
        $durSec = (int)($r['duration_seconds'] ?? 0);
        $mins = intdiv($durSec, 60);
        $secs = str_pad((string)($durSec % 60), 2, '0', STR_PAD_LEFT);
        $captured = json_decode((string)($r['captured_data'] ?? '{}'), true);
        $transcript = json_decode((string)($r['transcript'] ?? '[]'), true);
        $tsFormatted = !empty($r['call_timestamp'])
            ? date('Y-m-d H:i', strtotime((string)$r['call_timestamp']))
            : date('Y-m-d H:i');

        $callLogs[] = [
            'id' => (string)$r['id'],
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

    return [
        'user' => $formattedUser,
        'agent' => $agent,
        'sipSettings' => $sipSettings,
        'telegramSettings' => $telegramSettings,
        'webhookSettings' => $webhookSettings,
        'callLogs' => $callLogs,
    ];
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

function voxi_verify_admin_request(array $cfg, array $body = []): bool
{
    $masterPin = trim((string)($cfg['admin_master_pin'] ?? ''));
    if ($masterPin === '') {
        return false;
    }
    $provided = trim((string)($_SERVER['HTTP_X_ADMIN_TOKEN'] ?? ($body['adminToken'] ?? '')));
    if ($provided !== '' && str_contains($provided, '.')) {
        [$expStr, $sig] = explode('.', $provided, 2);
        if (ctype_digit($expStr) && (int)$expStr >= time()) {
            $expected = voxi_get_admin_hmac_token($cfg, (int)$expStr);
            if ($expected !== '' && hash_equals($expected, "{$expStr}.{$sig}")) {
                return true;
            }
        }
    }
    $pin = trim((string)($body['pin'] ?? ''));
    if ($pin !== '' && hash_equals($masterPin, $pin)) {
        return true;
    }
    return false;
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
        voxi_json(['ok' => false, 'error' => 'ADMIN_MASTER_PIN не настроен на сервере'], 503);
    }
    $loginBody = voxi_read_json_body();
    if (!voxi_verify_admin_request($VOXI_CONFIG, $loginBody)) {
        voxi_json(['ok' => false, 'error' => 'Неверный мастер PIN-код или пароль администратора'], 401);
    }
    voxi_json([
        'ok' => true,
        'adminToken' => voxi_get_admin_hmac_token($VOXI_CONFIG),
        'dbConfigured' => voxi_is_db_configured($VOXI_CONFIG),
    ]);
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

    // 1. Все зарегистрированные клиенты (включая сводку по постоплате)
    voxi_close_month_and_check_overdue($pdo);

    $stmtUsers = $pdo->query(
        'SELECT u.*, a.city AS agent_city, a.phone AS agent_phone, a.voice AS agent_voice, a.is_active AS agent_active,
                a.vapi_assistant_id,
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
            'phone' => (string)($u['agent_phone'] ?: ($u['sip_caller_id'] ?: '+375 (29) 000-00-00')),
            'email' => (string)$u['email'],
            'niche' => (string)($u['niche'] ?: 'driving_school'),
            'city' => (string)($u['agent_city'] ?: 'Минск'),
            'balanceMinutes' => round((float)($u['balance_minutes'] ?? 0), 2),
            'spentMinutesTotal' => round((float)($u['spent_minutes'] ?? 0), 2),
            'spentBynTotal' => round((float)($u['spent_total_byn'] ?? 0), 2),
            'ratePerMinute' => round((float)($u['rate_per_minute'] ?? 0.45), 2),
            'numberRentalMode' => ((string)($u['number_rental_mode'] ?? 'rental')) === 'own_sip' ? 'own_sip' : 'rental',
            'monthlySubscriptionByn' => voxi_user_subscription_fee($u),
            'creditLimitByn' => round((float)($u['credit_limit_byn'] ?? 100.00), 2),
            'billingStatus' => (string)($u['billing_status'] ?? 'active'),
            'unpaidDebtByn' => $debtByUser[$uid] ?? 0.0,
            'currentMonthMinutes' => is_array($curInv) ? round((float)$curInv['billable_minutes'], 2) : 0.0,
            'currentMonthAmountByn' => is_array($curInv) ? round((float)$curInv['total_amount_byn'], 2) : voxi_user_subscription_fee($u),
            'sipProvider' => in_array(($u['sip_provider'] ?? ''), ['mts', 'a1', 'beltelecom', 'life'], true)
                ? (string)$u['sip_provider']
                : 'a1',
            'sipStatus' => in_array((string)($u['sip_status'] ?? ''), ['connected', 'pending', 'error', 'disconnected'], true)
                ? (string)$u['sip_status']
                : ($assignedDid !== '' ? 'connected' : 'disconnected'),
            'assignedDid' => $assignedDid,
            'sipServer' => (string)($u['sip_server'] ?: 'sip.a1.by:5060'),
            'sipLogin' => (string)($u['sip_login'] ?? ''),
            'vapiAssistantId' => (string)($u['vapi_assistant_id'] ?? ''),
            'isActive' => !isset($u['agent_active']) || (bool)$u['agent_active'],
            'createdAt' => !empty($u['created_at']) ? date('d.m.Y', strtotime((string)$u['created_at'])) : date('d.m.Y'),
            'contractNumber' => 'ДГ-' . date('Y') . '/' . substr($uid, 0, 4),
        ];
    }

    // 2. Реальные платежи (исключая бесплатные стартовые бонусы 0 BYN, но включая абонплату 15 BYN за номер)
    $stmtTx = $pdo->query(
        "SELECT t.*, u.company_name, u.email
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
            'unp' => '',
            'amountByn' => round((float)($tx['amount_byn'] ?? 0), 2),
            'minutesAdded' => round((float)($tx['minutes'] ?? 0), 1),
            'paymentMethod' => $mappedMethod,
            'status' => 'successful',
            'invoiceNumber' => $txInvNum,
            'createdAt' => !empty($tx['created_at']) ? date('d.m.Y H:i', strtotime((string)$tx['created_at'])) : date('d.m.Y H:i'),
            'actGenerated' => true,
        ];
    }

    // 3. Последние звонки по всем клиентам
    $stmtCalls = $pdo->query(
        'SELECT c.*, u.company_name, a.voice AS agent_voice, i.sip_server
         FROM call_logs c
         INNER JOIN users u ON u.id = c.user_id
         LEFT JOIN assistants a ON a.user_id = c.user_id
         LEFT JOIN integrations i ON i.user_id = c.user_id
         ORDER BY c.call_timestamp DESC
         LIMIT 50'
    );
    $callRows = $stmtCalls ? $stmtCalls->fetchAll() : [];
    $telephonyLogs = [];
    foreach ($callRows as $c) {
        $rawStatus = (string)($c['status'] ?? 'lead_captured');
        $mappedStatus = 'lead_captured';
        if ($rawStatus === 'forwarded') {
            $mappedStatus = 'transferred';
        } elseif ($rawStatus === 'voicemail_detected') {
            $mappedStatus = 'amd_filtered';
        }
        $telephonyLogs[] = [
            'id' => (string)$c['id'],
            'companyName' => (string)($c['company_name'] ?: 'Клиент Voxi.by'),
            'callerPhone' => (string)($c['caller_number'] ?: '+375 (29) 000-00-00'),
            'sipTrunk' => (string)($c['sip_server'] ?: 'sip.mts.by'),
            'durationSeconds' => (int)($c['duration_seconds'] ?? 0),
            'costByn' => round((float)($c['cost_byn'] ?? 0), 2),
            'status' => $mappedStatus,
            'assistantVoice' => (($c['agent_voice'] ?? 'anna') === 'maxim') ? 'maxim' : 'anna',
            'timestamp' => !empty($c['call_timestamp']) ? date('H:i:s', strtotime((string)$c['call_timestamp'])) : date('H:i:s'),
            'transcriptSnippet' => mb_substr((string)($c['summary'] ?: 'Голосовой диалог успешно обработан ИИ-ассистентом'), 0, 220),
        ];
    }

    // 4. Ежемесячные счета (постоплата)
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
        $monthlyInvoices[] = [
            'id' => (string)$ir['id'],
            'userId' => (string)$ir['user_id'],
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
            'remainingDueByn' => round(max(0.0, $total - $paidEarly), 2),
            'status' => (string)$ir['status'],
            'issuedAt' => $ir['issued_at'] ? date('d.m.Y', strtotime((string)$ir['issued_at'])) : null,
            'dueDate' => $ir['due_date'] ? date('d.m.Y', strtotime((string)$ir['due_date'])) : null,
            'paidAt' => $ir['paid_at'] ? date('d.m.Y H:i', strtotime((string)$ir['paid_at'])) : null,
        ];
    }

    voxi_json([
        'ok' => true,
        'dbConnected' => true,
        'clients' => $clients,
        'transactions' => $transactions,
        'telephonyLogs' => $telephonyLogs,
        'monthlyInvoices' => $monthlyInvoices,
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

    $rate = (float)($targetUser['rate_per_minute'] ?? 0.45);
    if ($rate <= 0) {
        $rate = 0.45;
    }
    $amountByn = round($minutesToAdd * $rate, 2);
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
            'admin_refill',
            $minutesToAdd,
            $amountByn,
            'bank_transfer_act',
            "Начисление минут администратором (+{$minutesToAdd} мин)",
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
    $isActive = !empty($body['isActive']) ? 1 : 0;
    if ($targetClientId !== '') {
        $pdo->prepare('UPDATE assistants SET is_active = ?, updated_at = NOW() WHERE user_id = ?')
            ->execute([$isActive, $targetClientId]);
    }
    voxi_json(['ok' => true]);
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

    $assignedDid = mb_substr(trim((string)($body['assignedDid'] ?? '')), 0, 64);
    $sipProvider = in_array(($body['sipProvider'] ?? 'a1'), ['a1', 'mts', 'beltelecom', 'life'], true)
        ? (string)$body['sipProvider']
        : 'a1';
    $sipServer = mb_substr(trim((string)($body['sipServer'] ?? 'sip.a1.by:5060')), 0, 191);
    $sipLogin = mb_substr(trim((string)($body['sipLogin'] ?? '')), 0, 191);
    $sipPassword = trim((string)($body['sipPassword'] ?? ''));
    $vapiAssistantId = mb_substr(trim((string)($body['vapiAssistantId'] ?? '')), 0, 128);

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

    $sipJson['provider'] = $sipProvider;
    $sipJson['sipServer'] = $sipServer;
    $sipJson['sipLogin'] = $sipLogin;
    if ($sipPassword !== '') {
        $sipJson['sipPassword'] = $sipPassword;
    }
    $sipJson['assignedDid'] = $assignedDid;
    $sipJson['byoSipMode'] = false;
    $sipJson['status'] = 'connected';

    $callerId = (string)($sipJson['callerId'] ?? $assignedDid);

    $stmtUpsert = $pdo->prepare(
        'INSERT INTO integrations (
           id, user_id, sip_provider, sip_server, sip_login, sip_caller_id, sip_status, sip_json
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           sip_provider = VALUES(sip_provider),
           sip_server = VALUES(sip_server),
           sip_login = VALUES(sip_login),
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
        'connected',
        json_encode($sipJson, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
    ]);

    if ($vapiAssistantId !== '') {
        $pdo->prepare('UPDATE assistants SET vapi_assistant_id = ?, updated_at = NOW() WHERE user_id = ?')
            ->execute([$vapiAssistantId, $targetClientId]);
    }

    voxi_json([
        'ok' => true,
        'clientId' => $targetClientId,
        'assignedDid' => $assignedDid,
        'sipServer' => $sipServer,
        'sipLogin' => $sipLogin,
        'vapiAssistantId' => $vapiAssistantId,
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

    $stmtInv = $pdo->prepare('SELECT * FROM monthly_invoices WHERE id = ? LIMIT 1');
    $stmtInv->execute([$invoiceId]);
    $inv = $stmtInv->fetch();
    if (!is_array($inv)) {
        voxi_json(['ok' => false, 'error' => 'Счёт не найден'], 404);
    }

    $remaining = round(max(0.0, (float)$inv['total_amount_byn'] - (float)$inv['paid_early_byn']), 2);
    $pdo->beginTransaction();
    try {
        $pdo->prepare(
            "UPDATE monthly_invoices
             SET paid_early_byn = total_amount_byn,
                 status = 'paid',
                 issued_at = COALESCE(issued_at, NOW()),
                 paid_at = NOW(),
                 updated_at = NOW()
             WHERE id = ?"
        )->execute([$invoiceId]);

        if ($remaining > 0) {
            $pdo->prepare(
                'INSERT INTO minute_transactions (id, user_id, type, minutes, amount_byn, payment_method, description)
                 VALUES (?, ?, ?, ?, ?, ?, ?)'
            )->execute([
                voxi_uuid(),
                (string)$inv['user_id'],
                'invoice_payment',
                (float)$inv['billable_minutes'],
                $remaining,
                'bank_transfer_act',
                "Оплата счёта {$inv['invoice_number']} отмечена администратором",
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

// --- POST ?action=admin_update_client_billing ---
if ($action === 'admin_update_client_billing') {
    if (!voxi_verify_admin_request($VOXI_CONFIG, $body)) {
        voxi_json(['ok' => false, 'error' => 'Требуется авторизация администратора'], 401);
    }
    $targetClientId = trim((string)($body['clientId'] ?? ''));
    if ($targetClientId === '') {
        voxi_json(['ok' => false, 'error' => 'Не указан ID клиента'], 400);
    }

    $creditLimit = max(10.0, round((float)($body['creditLimitByn'] ?? 100.0), 2));
    $ratePerMinute = max(0.10, round((float)($body['ratePerMinute'] ?? 0.45), 2));
    $rentalMode = ((string)($body['numberRentalMode'] ?? 'rental')) === 'own_sip' ? 'own_sip' : 'rental';
    $subFee = $rentalMode === 'own_sip' ? 0.00 : 15.00;
    $billingStatus = in_array(($body['billingStatus'] ?? 'active'), ['active', 'grace', 'suspended'], true)
        ? (string)$body['billingStatus']
        : 'active';

    $pdo->prepare(
        'UPDATE users
         SET credit_limit_byn = ?,
             rate_per_minute = ?,
             number_rental_mode = ?,
             monthly_subscription_byn = ?,
             billing_status = ?,
             updated_at = NOW()
         WHERE id = ?'
    )->execute([$creditLimit, $ratePerMinute, $rentalMode, $subFee, $billingStatus, $targetClientId]);

    // Обновим абонплату в текущем открытом счёте месяца
    $pdo->prepare(
        "UPDATE monthly_invoices
         SET subscription_fee_byn = ?,
             rate_per_minute = ?,
             total_amount_byn = minutes_amount_byn + ?,
             updated_at = NOW()
         WHERE user_id = ? AND period_ym = ? AND status = 'open'"
    )->execute([$subFee, $ratePerMinute, $subFee, $targetClientId, date('Y-m')]);

    if ($billingStatus === 'active') {
        $pdo->prepare('UPDATE assistants SET is_active = 1, updated_at = NOW() WHERE user_id = ?')
            ->execute([$targetClientId]);
    } elseif ($billingStatus === 'suspended') {
        $pdo->prepare('UPDATE assistants SET is_active = 0, updated_at = NOW() WHERE user_id = ?')
            ->execute([$targetClientId]);
    }

    voxi_json(['ok' => true]);
}

// --- POST ?action=signup ---
if ($action === 'signup') {
    voxi_enforce_rate_limit('signup', 8, 60);
    $email = mb_strtolower(trim((string)($body['email'] ?? '')));
    $password = (string)($body['password'] ?? '');
    $companyName = trim((string)($body['companyName'] ?? ''));
    if ($companyName === '') {
        $companyName = 'Моя компания РБ';
    }
    $companyName = mb_substr($companyName, 0, 200);

    if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        voxi_json(['ok' => false, 'error' => 'Пожалуйста, введите корректный адрес электронной почты'], 400);
    }
    if (mb_strlen($password) < 6) {
        voxi_json(['ok' => false, 'error' => 'Пароль должен содержать не менее 6 символов'], 400);
    }

    $chk = $pdo->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
    $chk->execute([$email]);
    if ($chk->fetch()) {
        voxi_json([
            'ok' => false,
            'error' => 'Пользователь с таким email уже зарегистрирован. Пожалуйста, выполните вход',
        ], 409);
    }

    $userId = voxi_uuid();
    $passwordHash = password_hash($password, PASSWORD_BCRYPT);

    $pdo->beginTransaction();
    try {
        $insUser = $pdo->prepare(
            "INSERT INTO users (id, email, password_hash, company_name, niche, balance_minutes, rate_per_minute, spent_minutes, spent_total_byn, number_rental_mode, monthly_subscription_byn, consent_99z_accepted_at)
             VALUES (?, ?, ?, ?, ?, 15.00, 0.45, 0.00, 0.00, 'own_sip', 0.00, NOW())"
        );
        $insUser->execute([$userId, $email, $passwordHash, $companyName, 'custom']);

        $insTx = $pdo->prepare(
            'INSERT INTO minute_transactions (id, user_id, type, minutes, amount_byn, payment_method, description)
             VALUES (?, ?, ?, 15.00, 0.00, ?, ?)'
        );
        $insTx->execute([
            voxi_uuid(),
            $userId,
            'gift',
            'signup_bonus',
            'Приветственные 15 минут при регистрации в Voxi.by',
        ]);

        $pdo->commit();
    } catch (Throwable $txErr) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('[voxi][db][signup] transaction failed: ' . $txErr->getMessage());
        voxi_json([
            'ok' => false,
            'error' => 'Не удалось завершить регистрацию аккаунта. Пожалуйста, повторите попытку через пару секунд.',
        ], 500);
    }

    try {
        voxi_issue_session($pdo, $userId);
        $stmtUser = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
        $stmtUser->execute([$userId]);
        $createdUser = $stmtUser->fetch();

        $formattedCreatedUser = voxi_format_user_session($createdUser);
        $formattedCreatedUser['billing'] = voxi_build_billing_summary($pdo, $createdUser);
    } catch (Throwable $postErr) {
        error_log('[voxi][db][signup] post-signup session/billing error: ' . $postErr->getMessage());
        voxi_json([
            'ok' => false,
            'error' => 'Аккаунт создан, но возникла ошибка при открытии сессии. Пожалуйста, войдите по email и паролю.',
        ], 500);
    }

    // Мгновенное уведомление создателю платформы в Telegram о новом клиенте
    $safeEmail = htmlspecialchars($email, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $safeCompany = htmlspecialchars($companyName, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $nowStr = date('d.m.Y H:i:s');
    $msgText = "🎉 <b>Новый пользователь на сайте Voxi.by!</b>\n\n"
             . "🏢 Компания: <b>{$safeCompany}</b>\n"
             . "📧 Email: <code>{$safeEmail}</code>\n"
             . "🕒 Время: <b>{$nowStr}</b>\n"
             . "🎁 Стартовый бонус: <b>15 минут</b> начислен\n"
             . "🆔 ID: <code>{$userId}</code>\n\n"
             . "👉 <a href=\"https://voxi.by/#admin\">Открыть панель администратора</a>";
    @voxi_notify_admin_telegram($msgText);

    voxi_json([
        'ok' => true,
        'user' => $formattedCreatedUser,
        'agent' => null,
        'sipSettings' => null,
        'telegramSettings' => null,
        'webhookSettings' => null,
        'callLogs' => [],
    ]);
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

// --- POST ?action=save_agent ---
if ($action === 'save_agent') {
    $agent = isset($body['agent']) && is_array($body['agent']) ? $body['agent'] : [];
    if (empty($agent)) {
        voxi_json(['ok' => false, 'error' => 'Не переданы настройки ассистента'], 400);
    }

    // Строгая изоляция между клиентами (Tenant Isolation):
    // никогда не доверяем клиентскому agent['id'], привязываем запись строго к user_id текущей сессии
    $stmtExisting = $pdo->prepare('SELECT id FROM assistants WHERE user_id = ? LIMIT 1');
    $stmtExisting->execute([$userId]);
    $existingRow = $stmtExisting->fetch();
    $agentId = (is_array($existingRow) && !empty($existingRow['id']))
        ? (string)$existingRow['id']
        : voxi_uuid();

    $name = mb_substr(trim((string)($agent['name'] ?? 'Голосовой ассистент')), 0, 200);
    $niche = mb_substr(trim((string)($agent['niche'] ?? 'driving_school')), 0, 64);
    $voice = mb_substr(trim((string)($agent['voice'] ?? 'anna')), 0, 32);
    $speechRate = max(0.7, min(1.3, (float)($agent['speechRate'] ?? 1.0)));
    $formality = in_array(($agent['formality'] ?? ''), ['formal', 'friendly'], true)
        ? (string)$agent['formality']
        : 'friendly';
    $companyName = mb_substr(trim((string)($agent['companyName'] ?? $authUser['company_name'])), 0, 200);
    $city = mb_substr(trim((string)($agent['city'] ?? 'Минск')), 0, 120);
    $address = mb_substr(trim((string)($agent['address'] ?? '')), 0, 250);
    $phone = mb_substr(trim((string)($agent['phone'] ?? '')), 0, 64);
    $workingHours = mb_substr(trim((string)($agent['workingHours'] ?? '')), 0, 250);
    $pricing = (string)($agent['pricingAndServices'] ?? '');
    $kb = (string)($agent['knowledgeBase'] ?? '');
    $firstMsg = (string)($agent['firstMessage'] ?? '');
    $sysPrompt = (string)($agent['systemPrompt'] ?? '');
    $vapiId = !empty($agent['vapiAssistantId']) ? mb_substr((string)$agent['vapiAssistantId'], 0, 128) : null;
    $isSuspended = ((string)($authUser['billing_status'] ?? 'active')) === 'suspended';
    $isActive = $isSuspended ? 0 : (!isset($agent['isActive']) || (bool)$agent['isActive'] ? 1 : 0);
    if ($isSuspended) {
        $agent['isActive'] = false;
    }
    $agent['id'] = $agentId;
    $configJson = json_encode($agent, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

    if (is_array($existingRow)) {
        $stmt = $pdo->prepare(
            'UPDATE assistants SET
               name = ?,
               niche = ?,
               voice = ?,
               speech_rate = ?,
               formality = ?,
               company_name = ?,
               city = ?,
               address = ?,
               phone = ?,
               working_hours = ?,
               pricing_and_services = ?,
               knowledge_base = ?,
               first_message = ?,
               system_prompt = ?,
               config_json = ?,
               vapi_assistant_id = ?,
               is_active = ?,
               updated_at = NOW()
             WHERE user_id = ?'
        );
        $stmt->execute([
            $name, $niche, $voice, $speechRate, $formality,
            $companyName, $city, $address, $phone, $workingHours,
            $pricing, $kb, $firstMsg, $sysPrompt,
            $configJson, $vapiId, $isActive,
            $userId,
        ]);
    } else {
        $stmt = $pdo->prepare(
            'INSERT INTO assistants (
               id, user_id, name, niche, voice, speech_rate, formality,
               company_name, city, address, phone, working_hours,
               pricing_and_services, knowledge_base, first_message, system_prompt,
               config_json, vapi_assistant_id, is_active
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $agentId, $userId, $name, $niche, $voice, $speechRate, $formality,
            $companyName, $city, $address, $phone, $workingHours,
            $pricing, $kb, $firstMsg, $sysPrompt,
            $configJson, $vapiId, $isActive,
        ]);
    }

    $pdo->prepare('UPDATE users SET company_name = ?, niche = ?, updated_at = NOW() WHERE id = ?')
        ->execute([$companyName, $niche, $userId]);

    voxi_json(['ok' => true, 'agentId' => $agentId]);
}

// --- POST ?action=save_integrations ---
if ($action === 'save_integrations') {
    $stmtCur = $pdo->prepare('SELECT * FROM integrations WHERE user_id = ? LIMIT 1');
    $stmtCur->execute([$userId]);
    $existing = $stmtCur->fetch();

    $sip = isset($body['sipSettings']) && is_array($body['sipSettings'])
        ? $body['sipSettings']
        : (is_array($existing) && !empty($existing['sip_json']) ? json_decode((string)$existing['sip_json'], true) : []);
    $tg = isset($body['telegramSettings']) && is_array($body['telegramSettings'])
        ? $body['telegramSettings']
        : (is_array($existing) && !empty($existing['telegram_json']) ? json_decode((string)$existing['telegram_json'], true) : []);
    $wh = isset($body['webhookSettings']) && is_array($body['webhookSettings'])
        ? $body['webhookSettings']
        : (is_array($existing) && !empty($existing['webhook_json']) ? json_decode((string)$existing['webhook_json'], true) : []);

    $sipProvider = mb_substr((string)($sip['provider'] ?? 'mts'), 0, 64);
    $sipServer = mb_substr((string)($sip['sipServer'] ?? 'sip.mts.by:5060'), 0, 191);
    $sipLogin = mb_substr((string)($sip['sipLogin'] ?? ''), 0, 191);
    $sipCaller = mb_substr((string)($sip['callerId'] ?? ''), 0, 64);
    $sipStatus = mb_substr((string)($sip['status'] ?? 'disconnected'), 0, 32);

    $tgChatId = mb_substr((string)($tg['chatId'] ?? ''), 0, 128);
    $tgEnabled = !empty($tg['isEnabled']) ? 1 : 0;

    $whUrl = trim(mb_substr((string)($wh['webhookUrl'] ?? ''), 0, 512));
    $whEnabled = !empty($wh['isEnabled']) ? 1 : 0;
    if ($whUrl !== '') {
        $ssrfErr = voxi_validate_webhook_safety($whUrl);
        if ($ssrfErr !== null) {
            voxi_json(['ok' => false, 'error' => $ssrfErr], 400);
        }
    }

    $stmt = $pdo->prepare(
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
    );
    $stmt->execute([
        voxi_uuid(),
        $userId,
        $sipProvider,
        $sipServer,
        $sipLogin,
        $sipCaller,
        $sipStatus,
        json_encode($sip, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        $tgChatId,
        $tgEnabled,
        json_encode($tg, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        $whUrl,
        $whEnabled,
        json_encode($wh, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
    ]);

    voxi_json(['ok' => true]);
}

// --- POST ?action=record_call ---
if ($action === 'record_call') {
    $log = isset($body['callLog']) && is_array($body['callLog']) ? $body['callLog'] : [];
    if (empty($log)) {
        voxi_json(['ok' => false, 'error' => 'Не переданы данные звонка'], 400);
    }

    $callId = mb_substr(trim((string)($log['id'] ?? ('call-' . time() . '-' . random_int(100, 999)))), 0, 64);
    $niche = mb_substr((string)($log['niche'] ?? 'driving_school'), 0, 64);
    $callerNumber = mb_substr(trim((string)($log['callerNumber'] ?? '+375 (29) 000-00-00')), 0, 64);
    $callerName = mb_substr(trim((string)($log['callerName'] ?? 'Клиент')), 0, 191);
    $durationSec = min(7200, max(0, (int)($log['durationSeconds'] ?? 0)));
    $status = in_array(($log['status'] ?? ''), ['lead_captured', 'consultation', 'forwarded', 'spam', 'voicemail_detected'], true)
        ? (string)$log['status']
        : 'consultation';
    $dealValueByn = max(0.0, (float)($log['dealValueByn'] ?? 0));
    $summary = (string)($log['summary'] ?? '');
    $captured = is_array($log['capturedData'] ?? null) ? $log['capturedData'] : [];
    if (!empty($log['sentiment'])) {
        $captured['sentiment'] = $log['sentiment'];
    }
    if (!empty($log['tags']) && is_array($log['tags'])) {
        $captured['tags'] = $log['tags'];
    }
    if (isset($log['followUpSent'])) {
        $captured['followUpSent'] = (bool)$log['followUpSent'];
        $captured['followUpChannel'] = (string)($log['followUpChannel'] ?? 'none');
        $captured['followUpText'] = (string)($log['followUpText'] ?? '');
    }
    if (!empty($log['transferDetails']) && is_array($log['transferDetails'])) {
        $captured['transferDetails'] = $log['transferDetails'];
    }
    if (!empty($log['amdDetails']) && is_array($log['amdDetails'])) {
        $captured['amdDetails'] = $log['amdDetails'];
    }
    $capturedJson = json_encode($captured, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $transcriptJson = json_encode($log['transcript'] ?? [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

    // Браузерный эндпоинт record_call сохраняет только тестовые/демо журналы звонков.
    // Реальное списание боевых минут выполняется исключительно серверным vapi-webhook.php.
    $usedMinutes = 0.0;
    $costByn = 0.0;

    $pdo->beginTransaction();
    try {
        $chk = $pdo->prepare('SELECT id FROM call_logs WHERE id = ? LIMIT 1');
        $chk->execute([$callId]);
        if (!$chk->fetch()) {
            $ins = $pdo->prepare(
                'INSERT INTO call_logs (
                   id, user_id, niche, caller_number, caller_name, call_timestamp,
                   duration_seconds, cost_byn, status, deal_value_byn, summary,
                   captured_data, transcript
                 ) VALUES (?, ?, ?, ?, ?, NOW(), ?, ?, ?, ?, ?, ?, ?)'
            );
            $ins->execute([
                $callId,
                $userId,
                $niche,
                $callerNumber,
                $callerName,
                $durationSec,
                $costByn,
                $status,
                $dealValueByn,
                $summary,
                $capturedJson,
                $transcriptJson,
            ]);
        }
        $pdo->commit();
    } catch (Throwable $err) {
        $pdo->rollBack();
        throw $err;
    }

    $stmtFresh = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $stmtFresh->execute([$userId]);
    $freshUser = $stmtFresh->fetch();
    $formattedFresh = voxi_format_user_session($freshUser);
    $formattedFresh['billing'] = voxi_build_billing_summary($pdo, $freshUser);

    voxi_json([
        'ok' => true,
        'user' => $formattedFresh,
    ]);
}

// --- POST ?action=update_number_rental_mode ---
if ($action === 'update_number_rental_mode') {
    try {
        $rentalMode = ((string)($body['numberRentalMode'] ?? 'rental')) === 'own_sip' ? 'own_sip' : 'rental';
        $subFee = $rentalMode === 'own_sip' ? 0.00 : 15.00;

        $pdo->prepare(
            'UPDATE users
             SET number_rental_mode = ?,
                 monthly_subscription_byn = ?,
                 updated_at = NOW()
             WHERE id = ?'
        )->execute([$rentalMode, $subFee, $userId]);

        // Пересчитаем абонплату в текущем открытом счёте месяца
        $stmtU = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
        $stmtU->execute([$userId]);
        $freshUser = $stmtU->fetch();
        if (!is_array($freshUser)) {
            $freshUser = $authUser;
        }

        try {
            voxi_get_or_create_open_invoice($pdo, $freshUser);
            $pdo->prepare(
                "UPDATE monthly_invoices
                 SET subscription_fee_byn = ?,
                     total_amount_byn = COALESCE(minutes_amount_byn, 0.00) + ?,
                     updated_at = NOW()
                 WHERE user_id = ? AND period_ym = ? AND status = 'open'"
            )->execute([$subFee, $subFee, $userId, date('Y-m')]);
        } catch (Throwable $se) {
            error_log('update_number_rental_mode invoice update non-fatal error: ' . $se->getMessage());
        }

        $formattedFresh = voxi_format_user_session($freshUser);
        try {
            $formattedFresh['billing'] = voxi_build_billing_summary($pdo, $freshUser);
        } catch (Throwable $be) {
            error_log('update_number_rental_mode billing summary non-fatal error: ' . $be->getMessage());
        }

        if ($rentalMode === 'rental' && function_exists('voxi_notify_admin_telegram')) {
            try {
                $stmtInt = $pdo->prepare('SELECT sip_json FROM integrations WHERE user_id = ? LIMIT 1');
                $stmtInt->execute([$userId]);
                $intRow = $stmtInt->fetch();
                $sipData = is_array($intRow) && !empty($intRow['sip_json']) ? json_decode((string)$intRow['sip_json'], true) : [];
                $assignedDid = is_array($sipData) ? trim((string)($sipData['assignedDid'] ?? '')) : '';
                if ($assignedDid === '') {
                    $clientEmail = (string)($freshUser['email'] ?? '');
                    $clientCompany = (string)($freshUser['company_name'] ?? 'Компания РБ');
                    @voxi_notify_admin_telegram(
                        "📞 <b>Запрос на выделение номера А1 ВАТС</b>\n"
                        . "Компания: <b>{$clientCompany}</b>\n"
                        . "Email: <code>{$clientEmail}</code>\n"
                        . "Режим: аренда номера (15 BYN/мес)"
                    );
                }
            } catch (Throwable $ne) {
                error_log('update_number_rental_mode telegram notify error: ' . $ne->getMessage());
            }
        }

        voxi_json([
            'ok' => true,
            'user' => $formattedFresh,
        ]);
    } catch (Throwable $e) {
        error_log('update_number_rental_mode fatal error: ' . $e->getMessage());
        voxi_json([
            'ok' => false,
            'error' => 'Не удалось обновить режим номера. Попробуйте позже.',
        ], 500);
    }
}

voxi_json(['ok' => false, 'error' => 'Unknown action'], 400);
