<?php
declare(strict_types=1);

/**
 * Единый защищённый постоплатный биллинг Voxi.by:
 * - Настройка под ключ: 0.00 BYN
 * - Ежемесячная абонплата: 0.00 BYN/мес (VOXI_FIXED_SUBSCRIPTION_BYN)
 * - Единая ставка: 0.65 BYN/мин (VOXI_FIXED_RATE_PER_MINUTE, честная посекундная тарификация после 5 сек)
 * - Мягкое предупреждение на 80.00 BYN (VOXI_SOFT_WARNING_LIMIT_BYN): SMS + Telegram со ссылкой оплаты в 1 клик БЕЗ остановки бота
 * - Защитный порог постоплаты (кредитный лимит): 100.00 BYN (VOXI_FIXED_CREDIT_LIMIT_BYN) — временная пауза до оплаты счёта
 * - Закрытие месяца 1-го числа в 00:05 + 7 календарных дней на оплату без блокировки
 */

function voxi_user_subscription_fee(array $userRow): float
{
    return VOXI_FIXED_SUBSCRIPTION_BYN;
}

function voxi_get_or_create_open_invoice(PDO $pdo, array $userRow, ?string $periodYm = null): array
{
    $userId = (string)$userRow['id'];
    $ym = $periodYm ?: date('Y-m');

    $stmt = $pdo->prepare('SELECT * FROM monthly_invoices WHERE user_id = ? AND period_ym = ? LIMIT 1');
    $stmt->execute([$userId, $ym]);
    $row = $stmt->fetch();
    if (is_array($row)) {
        return $row;
    }

    if (!isset($userRow['rate_per_minute'])) {
        $stmtRate = $pdo->prepare('SELECT rate_per_minute FROM users WHERE id = ? LIMIT 1');
        $stmtRate->execute([$userId]);
        $rateRow = $stmtRate->fetch();
        if (is_array($rateRow)) {
            $userRow['rate_per_minute'] = $rateRow['rate_per_minute'];
        }
    }
    $rate = voxi_user_rate_per_minute($userRow);
    $subFee = VOXI_FIXED_SUBSCRIPTION_BYN;
    $invId = voxi_uuid();
    $shortId = strtoupper(substr(str_replace('-', '', $userId), 0, 4));
    $invNum = 'СЧ-' . str_replace('-', '', $ym) . '-' . $shortId;

    $stmtIns = $pdo->prepare(
        'INSERT IGNORE INTO monthly_invoices (
           id, user_id, period_ym, invoice_number,
           billable_minutes, free_minutes_used, rate_per_minute,
           minutes_amount_byn, subscription_fee_byn, paid_early_byn, total_amount_byn, status
         ) VALUES (?, ?, ?, ?, 0.00, 0.00, ?, 0.00, ?, 0.00, ?, ?)'
    );
    $stmtIns->execute([$invId, $userId, $ym, $invNum, $rate, $subFee, $subFee, 'open']);

    $stmt->execute([$userId, $ym]);
    $created = $stmt->fetch();
    return is_array($created) ? $created : [];
}

/**
 * Находит приоритетный неоплаченный счёт клиента, доступный к оплате через bePaid (>= 0.50 BYN):
 * сначала просроченные (overdue), затем выставленные (issued), затем текущий открытый (open).
 */
function voxi_find_priority_payable_invoice(PDO $pdo, string $userId, ?string $fallbackInvoiceId = null): ?array
{
    $minPay = defined('VOXI_MIN_PAYMENT_BYN') ? VOXI_MIN_PAYMENT_BYN : 0.50;
    $stmt = $pdo->prepare(
        "SELECT * FROM monthly_invoices
         WHERE user_id = ?
           AND status IN ('overdue', 'issued', 'open')
           AND ROUND(total_amount_byn - paid_early_byn, 2) >= (? + 0)
         ORDER BY FIELD(status, 'overdue', 'issued', 'open'), period_ym ASC
         LIMIT 1"
    );
    $stmt->execute([$userId, $minPay]);
    $row = $stmt->fetch();
    if (is_array($row)) {
        return $row;
    }

    if ($fallbackInvoiceId !== null && $fallbackInvoiceId !== '') {
        $stmtFb = $pdo->prepare('SELECT * FROM monthly_invoices WHERE id = ? AND user_id = ? LIMIT 1');
        $stmtFb->execute([$fallbackInvoiceId, $userId]);
        $fb = $stmtFb->fetch();
        if (is_array($fb)) {
            return $fb;
        }
    }

    return null;
}

function voxi_calculate_unpaid_debt(PDO $pdo, string $userId): float
{
    $stmt = $pdo->prepare(
        "SELECT COALESCE(SUM(GREATEST(0, total_amount_byn - paid_early_byn)), 0) AS debt
         FROM monthly_invoices
         WHERE user_id = ? AND status IN ('open', 'issued', 'overdue')"
    );
    $stmt->execute([$userId]);
    $row = $stmt->fetch();
    return round((float)($row['debt'] ?? 0), 2);
}

function voxi_build_one_click_pay_url(string $invoiceId, string $userId): string
{
    $baseUrl = voxi_public_site_base_url();
    $token = voxi_generate_invoice_pay_token($invoiceId, $userId);
    return "{$baseUrl}/api/pay?i=" . rawurlencode($invoiceId) . '&t=' . rawurlencode($token);
}

function voxi_resolve_owner_contact_phone(PDO $pdo, array $userRow): string
{
    $ownerPhone = trim((string)($userRow['owner_phone'] ?? ''));
    if ($ownerPhone !== '') {
        return $ownerPhone;
    }
    $stmtA = $pdo->prepare('SELECT phone FROM assistants WHERE user_id = ? LIMIT 1');
    $stmtA->execute([(string)$userRow['id']]);
    $aRow = $stmtA->fetch();
    return is_array($aRow) ? trim((string)($aRow['phone'] ?? '')) : '';
}

function voxi_notify_client_telegram(PDO $pdo, string $userId, string $htmlText): void
{
    global $VOXI_CONFIG;
    $stmtInt = $pdo->prepare('SELECT telegram_json FROM integrations WHERE user_id = ? LIMIT 1');
    $stmtInt->execute([$userId]);
    $intRow = $stmtInt->fetch();
    if (!is_array($intRow) || empty($intRow['telegram_json'])) {
        return;
    }
    $tg = json_decode((string)$intRow['telegram_json'], true);
    if (!is_array($tg) || empty($tg['isEnabled'])) {
        return;
    }
    $botToken = trim((string)($tg['botToken'] ?? ($VOXI_CONFIG['telegram_bot_token'] ?? '')));
    $chatId = trim((string)($tg['chatId'] ?? ''));
    if ($botToken === '' || $chatId === '') {
        return;
    }
    $ch = curl_init("https://api.telegram.org/bot{$botToken}/sendMessage");
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 5,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_POSTFIELDS => json_encode([
            'chat_id' => $chatId,
            'text' => $htmlText,
            'parse_mode' => 'HTML',
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
    ]);
    @curl_exec($ch);
    unset($ch);
}

/**
 * Списывает минуты звонка по единой ставке 0.65 BYN/мин в текущий открытый счёт месяца.
 * Проверяет порог постоплаты 100.00 BYN и при достижении ставит бота на паузу + шлёт SMS в 1 клик.
 */
function voxi_record_postpaid_usage(
    PDO $pdo,
    string $userId,
    float $usedMinutes,
    string $callId,
    string $callerNumber,
    int $durationSec
): array {
    if ($usedMinutes <= 0) {
        return ['freeUsed' => 0.0, 'billableMinutes' => 0.0, 'billableCost' => 0.0, 'limitExceeded' => false];
    }

    $stmtU = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1 FOR UPDATE');
    $stmtU->execute([$userId]);
    $userRow = $stmtU->fetch();
    if (!is_array($userRow)) {
        return ['freeUsed' => 0.0, 'billableMinutes' => 0.0, 'billableCost' => 0.0, 'limitExceeded' => false];
    }

    $prevUnpaidDebt = voxi_calculate_unpaid_debt($pdo, $userId);

    $freeRemaining = max(0.0, (float)($userRow['balance_minutes'] ?? 0));
    $freeUsed = round(min($freeRemaining, $usedMinutes), 2);
    $billableMinutes = round(max(0.0, $usedMinutes - $freeUsed), 2);

    $rate = voxi_user_rate_per_minute($userRow);
    $creditLimit = voxi_user_credit_limit_byn($userRow);
    $softWarningLimit = voxi_user_soft_warning_limit_byn($userRow);

    // Сначала блокируем/создаём текущий счёт месяца и пересчитываем точную накопленную сумму,
    // чтобы итоговая строка Акта (billable_minutes * 0.65 == total_amount_byn) всегда сходилась до копейки.
    $invoice = voxi_get_or_create_open_invoice($pdo, $userRow);
    $invoiceId = (string)($invoice['id'] ?? '');
    $billableCost = round($billableMinutes * $rate, 2);

    if ($invoiceId !== '') {
        $stmtInvLock = $pdo->prepare('SELECT * FROM monthly_invoices WHERE id = ? LIMIT 1 FOR UPDATE');
        $stmtInvLock->execute([$invoiceId]);
        $lockedInv = $stmtInvLock->fetch();
        if (is_array($lockedInv)) {
            $invoice = $lockedInv;
        }

        $prevFreeUsed = (float)($invoice['free_minutes_used'] ?? 0);
        $prevBillableMins = (float)($invoice['billable_minutes'] ?? 0);
        $prevMinutesAmount = round((float)($invoice['minutes_amount_byn'] ?? 0), 2);

        $newFreeUsed = round($prevFreeUsed + $freeUsed, 2);
        $newBillableMins = round($prevBillableMins + $billableMinutes, 2);
        $newMinutesAmount = round($newBillableMins * $rate, 2);
        $billableCost = round(max(0.0, $newMinutesAmount - $prevMinutesAmount), 2);
        $newTotalAmount = $newMinutesAmount;

        // Если текущий счёт ошибочно имел статус paid (например, до фикса админки), возвращаем его в open при новом звонке
        $nextInvStatus = ((string)($invoice['status'] ?? 'open') === 'paid') ? 'open' : (string)($invoice['status'] ?? 'open');
        $resetPaidAt = ((string)($invoice['status'] ?? 'open') === 'paid');

        $pdo->prepare(
            'UPDATE monthly_invoices
             SET free_minutes_used = ?,
                 billable_minutes = ?,
                 rate_per_minute = ?,
                 subscription_fee_byn = 0.00,
                 minutes_amount_byn = ?,
                 total_amount_byn = ?,
                 status = ?,
                 paid_at = ' . ($resetPaidAt ? 'NULL' : 'paid_at') . ',
                 updated_at = NOW()
             WHERE id = ?'
        )->execute([$newFreeUsed, $newBillableMins, $rate, $newMinutesAmount, $newTotalAmount, $nextInvStatus, $invoiceId]);
    }

    $pdo->prepare(
        'UPDATE users
         SET balance_minutes = GREATEST(0, balance_minutes - ?),
             rate_per_minute = ?,
             credit_limit_byn = ?,
             monthly_subscription_byn = 0.00,
             number_rental_mode = \'own_sip\',
             spent_minutes = spent_minutes + ?,
             spent_total_byn = spent_total_byn + ?,
             updated_at = NOW()
         WHERE id = ?'
    )->execute([$freeUsed, $rate, $creditLimit, $usedMinutes, $billableCost, $userId]);

    $desc = "Обработка звонка {$callerNumber} ({$durationSec} сек, {$billableCost} BYN в счёт месяца)";
    $pdo->prepare(
        'INSERT INTO minute_transactions (id, user_id, type, minutes, amount_byn, payment_method, external_uid, description)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )->execute([
        voxi_uuid(),
        $userId,
        'call',
        -$usedMinutes,
        -$billableCost,
        'postpaid_monthly',
        $callId,
        $desc,
    ]);

    // Двухступенчатый контроль порога постоплаты:
    // 1) Мягкое уведомление на 80% лимита (бот продолжает принимать вызовы без остановки)
    // 2) Защитная пауза на индивидуальном credit_limit_byn до оплаты текущего счёта в 1 клик
    $unpaidDebt = voxi_calculate_unpaid_debt($pdo, $userId);
    $limitExceeded = $unpaidDebt >= $creditLimit;
    $softWarningTriggered = !$limitExceeded && $prevUnpaidDebt < $softWarningLimit && $unpaidDebt >= $softWarningLimit;

    if ($softWarningTriggered && (string)($userRow['billing_status'] ?? 'active') !== 'suspended') {
        $stmtSaved = $pdo->prepare(
            "SELECT COUNT(*) FROM call_logs
             WHERE user_id = ?
               AND id NOT LIKE 'call-live-%'
               AND id NOT LIKE 'test-%'
               AND call_timestamp >= DATE_FORMAT(NOW(), '%Y-%m-01')"
        );
        $stmtSaved->execute([$userId]);
        $savedCallsCount = max(1, (int)$stmtSaved->fetchColumn());

        $priorityInv = voxi_find_priority_payable_invoice($pdo, $userId, $invoiceId);
        $payTargetInvId = is_array($priorityInv) && !empty($priorityInv['id']) ? (string)$priorityInv['id'] : $invoiceId;
        $payUrl = $payTargetInvId !== ''
            ? voxi_build_one_click_pay_url($payTargetInvId, $userId)
            : (voxi_public_site_base_url() . '/dashboard');

        $limitInt = (int)round($creditLimit);
        $smsText = "Voxi.by: текущий счёт достиг {$unpaidDebt} BYN из порога {$limitInt} BYN (обработано {$savedCallsCount} звонков). "
            . "ИИ-администратор продолжает работу без остановки. Погасите счёт заранее в 1 клик: {$payUrl}";

        $ownerPhone = voxi_resolve_owner_contact_phone($pdo, $userRow);
        if ($ownerPhone !== '') {
            @voxi_send_sms($ownerPhone, $smsText);
        }

        $safePayUrl = htmlspecialchars($payUrl, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        @voxi_notify_client_telegram(
            $pdo,
            $userId,
            "ℹ️ <b>Текущий счёт достиг {$unpaidDebt} BYN (порог постоплаты — {$limitInt} BYN)</b>\n\n"
            . "ИИ-администратор принял <b>{$savedCallsCount} звонков</b> и <b>продолжает работать без остановки</b>.\n\n"
            . "👉 <a href=\"{$safePayUrl}\">Оплатить текущий счёт заранее в 1 клик (ЕРИП / карта)</a>, чтобы на отметке {$limitInt} BYN линия не встала на паузу."
        );
    }

    if ($limitExceeded && (string)($userRow['billing_status'] ?? 'active') !== 'suspended') {
        $pdo->prepare("UPDATE users SET billing_status = 'suspended', updated_at = NOW() WHERE id = ?")
            ->execute([$userId]);
        $pdo->prepare('UPDATE assistants SET is_active = 0, updated_at = NOW() WHERE user_id = ?')
            ->execute([$userId]);

        $stmtSaved = $pdo->prepare(
            "SELECT COUNT(*) FROM call_logs
             WHERE user_id = ?
               AND id NOT LIKE 'call-live-%'
               AND id NOT LIKE 'test-%'
               AND call_timestamp >= DATE_FORMAT(NOW(), '%Y-%m-01')"
        );
        $stmtSaved->execute([$userId]);
        $savedCallsCount = max(1, (int)$stmtSaved->fetchColumn());

        $priorityInv = voxi_find_priority_payable_invoice($pdo, $userId, $invoiceId);
        $payTargetInvId = is_array($priorityInv) && !empty($priorityInv['id']) ? (string)$priorityInv['id'] : $invoiceId;
        $payUrl = $payTargetInvId !== ''
            ? voxi_build_one_click_pay_url($payTargetInvId, $userId)
            : (voxi_public_site_base_url() . '/dashboard');

        $limitInt = (int)round($creditLimit);
        $smsText = "Voxi.by: достигнут защитный порог постоплаты {$limitInt} BYN (принято {$savedCallsCount} звонков, к оплате {$unpaidDebt} BYN). "
            . "ИИ-администратор временно поставлен на паузу. Оплатите счёт в 1 клик для мгновенного возобновления: {$payUrl}";

        $ownerPhone = voxi_resolve_owner_contact_phone($pdo, $userRow);
        if ($ownerPhone !== '') {
            @voxi_send_sms($ownerPhone, $smsText);
        }

        $safePayUrl = htmlspecialchars($payUrl, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        @voxi_notify_client_telegram(
            $pdo,
            $userId,
            "⚠️ <b>Достигнут порог постоплаты ({$limitInt} BYN) — линия на паузе</b>\n\n"
            . "ИИ-администратор принял <b>{$savedCallsCount} звонков</b> в этом месяце.\n"
            . "Сумма к оплате: <b>{$unpaidDebt} BYN</b>.\n\n"
            . "👉 <a href=\"{$safePayUrl}\">Оплатить счёт в 1 клик (ЕРИП / карта)</a> — приём звонков включится автоматически сразу после оплаты."
        );

        $company = htmlspecialchars((string)($userRow['company_name'] ?? 'Клиент'), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $unpStr = trim((string)($userRow['unp'] ?? ''));
        @voxi_notify_admin_telegram(
            "⚠️ <b>Достигнут порог постоплаты {$limitInt} BYN (пауза)!</b>\n\n"
            . "🏢 Компания: <b>{$company}</b>" . ($unpStr !== '' ? " (УНП {$unpStr})" : '') . "\n"
            . "📞 Обработанных звонков: <b>{$savedCallsCount}</b>\n"
            . "💳 Текущий счёт: <b>{$unpaidDebt} BYN</b>\n"
            . "📲 SMS со ссылкой оплаты в 1 клик отправлено руководителю ({$ownerPhone})."
        );
    }

    return [
        'freeUsed' => $freeUsed,
        'billableMinutes' => $billableMinutes,
        'billableCost' => $billableCost,
        'limitExceeded' => $limitExceeded,
        'unpaidDebtByn' => $unpaidDebt,
    ];
}

/**
 * Синхронизирует статус клиента в обе стороны:
 * - восстанавливает 'active' и включает бота, если нет просроченных счетов и долг < 100 BYN;
 * - переводит в 'suspended' и ставит бота на паузу, если есть просрочка или долг >= 100 BYN (например, после возврата платежа).
 */
function voxi_sync_user_billing_status(PDO $pdo, string $userId): void
{
    $stmtU = $pdo->prepare('SELECT billing_status, credit_limit_byn FROM users WHERE id = ? LIMIT 1');
    $stmtU->execute([$userId]);
    $u = $stmtU->fetch();
    if (!is_array($u)) {
        return;
    }

    $stmtOver = $pdo->prepare("SELECT COUNT(*) FROM monthly_invoices WHERE user_id = ? AND status = 'overdue'");
    $stmtOver->execute([$userId]);
    $overdueCount = (int)$stmtOver->fetchColumn();

    $debt = voxi_calculate_unpaid_debt($pdo, $userId);
    $creditLimit = voxi_user_credit_limit_byn($u);
    $wasSuspended = ((string)($u['billing_status'] ?? 'active')) === 'suspended';

    if ($overdueCount === 0 && $debt < $creditLimit) {
        $pdo->prepare("UPDATE users SET billing_status = 'active', updated_at = NOW() WHERE id = ?")
            ->execute([$userId]);
        if ($wasSuspended) {
            $pdo->prepare('UPDATE assistants SET is_active = 1, updated_at = NOW() WHERE user_id = ?')
                ->execute([$userId]);
        }
    } else {
        $pdo->prepare("UPDATE users SET billing_status = 'suspended', updated_at = NOW() WHERE id = ?")
            ->execute([$userId]);
        $pdo->prepare('UPDATE assistants SET is_active = 0, updated_at = NOW() WHERE user_id = ?')
            ->execute([$userId]);
    }
}

/**
 * Закрытие прошлых открытых месяцев 1-го числа (выставление счетов со сроком оплаты 7 дней + SMS со ссылкой оплаты)
 * и перевод просроченных (> 7 дней) счетов в статус overdue с паузой бота.
 * Вариант А: остаток 0.01..0.49 BYN (< порога эквайринга 0.50 BYN) автоматически переносится в счёт следующего месяца без блокировки.
 */
function voxi_close_month_and_check_overdue(PDO $pdo, ?string $forcePeriodYm = null): array
{
    $currentYm = date('Y-m');
    $minPay = defined('VOXI_MIN_PAYMENT_BYN') ? VOXI_MIN_PAYMENT_BYN : 0.50;
    $rate = VOXI_FIXED_RATE_PER_MINUTE;
    $closedCount = 0;
    $carriedOverCount = 0;
    $overdueSuspendedCount = 0;

    if ($forcePeriodYm !== null && preg_match('/^\d{4}-\d{2}$/', $forcePeriodYm)) {
        $stmtOpen = $pdo->prepare("SELECT * FROM monthly_invoices WHERE status = 'open' AND period_ym = ?");
        $stmtOpen->execute([$forcePeriodYm]);
    } else {
        $stmtOpen = $pdo->prepare("SELECT * FROM monthly_invoices WHERE status = 'open' AND period_ym < ?");
        $stmtOpen->execute([$currentYm]);
    }

    $openInvoices = $stmtOpen->fetchAll();
    foreach ($openInvoices as $inv) {
        $totalAmount = round((float)$inv['total_amount_byn'], 2);
        $paidEarly = round((float)$inv['paid_early_byn'], 2);
        $remainingDue = round(max(0.0, $totalAmount - $paidEarly), 2);
        $uid = (string)$inv['user_id'];

        if ($remainingDue <= 0.009) {
            $pdo->prepare(
                "UPDATE monthly_invoices
                 SET status = 'paid', issued_at = COALESCE(issued_at, NOW()), paid_at = COALESCE(paid_at, NOW()), updated_at = NOW()
                 WHERE id = ?"
            )->execute([$inv['id']]);
        } elseif ($remainingDue < $minPay) {
            // Перенос микро-остатка (< 0.50 BYN) в открытый счёт следующего месяца без блокировки линии
            $targetYm = ((string)$inv['period_ym'] === $currentYm)
                ? date('Y-m', strtotime($currentYm . '-01 +1 month'))
                : $currentYm;
            $invRate = round((float)($inv['rate_per_minute'] ?? 0), 2);
            if ($invRate < 0.05) {
                $invRate = $rate;
            }
            $carryMinutes = round($remainingDue / $invRate, 2);
            $oldBillableMins = round((float)$inv['billable_minutes'], 2);
            $settledMinutes = round(max(0.0, $oldBillableMins - $carryMinutes), 2);
            $settledAmount = round($paidEarly, 2);

            $nextInv = voxi_get_or_create_open_invoice($pdo, ['id' => $uid], $targetYm);
            if (!empty($nextInv['id'])) {
                $nextRate = round((float)($nextInv['rate_per_minute'] ?? 0), 2);
                if ($nextRate < 0.05) {
                    $nextRate = $invRate;
                }
                $nextBillableMins = round((float)($nextInv['billable_minutes'] ?? 0) + $carryMinutes, 2);
                $nextMinutesAmount = round($nextBillableMins * $nextRate, 2);

                $pdo->prepare(
                    'UPDATE monthly_invoices
                     SET billable_minutes = ?,
                         minutes_amount_byn = ?,
                         total_amount_byn = ?,
                         updated_at = NOW()
                     WHERE id = ?'
                )->execute([$nextBillableMins, $nextMinutesAmount, $nextMinutesAmount, $nextInv['id']]);

                $pdo->prepare(
                    "UPDATE monthly_invoices
                     SET billable_minutes = ?,
                         minutes_amount_byn = ?,
                         total_amount_byn = ?,
                         paid_early_byn = ?,
                         status = 'paid',
                         issued_at = COALESCE(issued_at, NOW()),
                         paid_at = COALESCE(paid_at, NOW()),
                         updated_at = NOW()
                     WHERE id = ?"
                )->execute([$settledMinutes, $settledAmount, $settledAmount, $settledAmount, $inv['id']]);

                $pdo->prepare(
                    'INSERT INTO minute_transactions (id, user_id, type, minutes, amount_byn, payment_method, description)
                     VALUES (?, ?, ?, 0.00, 0.00, ?, ?)'
                )->execute([
                    voxi_uuid(),
                    $uid,
                    'carryover',
                    'postpaid_carryover',
                    "Перенос микро-остатка {$remainingDue} BYN ({$carryMinutes} мин) из {$inv['period_ym']} в счёт {$targetYm}",
                ]);
                $carriedOverCount++;
            }
        } else {
            $pdo->prepare(
                "UPDATE monthly_invoices
                 SET status = 'issued', issued_at = NOW(), due_date = DATE_ADD(NOW(), INTERVAL 7 DAY), updated_at = NOW()
                 WHERE id = ?"
            )->execute([$inv['id']]);

            // Отправляем руководителю SMS со счётом за закрытый месяц и ссылкой оплаты в 1 клик
            $stmtU = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
            $stmtU->execute([$uid]);
            $uRow = $stmtU->fetch();
            if (is_array($uRow)) {
                $ownerPhone = voxi_resolve_owner_contact_phone($pdo, $uRow);
                $payUrl = voxi_build_one_click_pay_url((string)$inv['id'], $uid);
                $minsStr = number_format((float)$inv['billable_minutes'], 1, '.', '');
                $dueStr = number_format($remainingDue, 2, '.', '');
                if ($ownerPhone !== '') {
                    @voxi_send_sms(
                        $ownerPhone,
                        "Voxi.by: счёт за {$inv['period_ym']} — {$dueStr} BYN ({$minsStr} мин). Оплатите в 1 клик (ЕРИП/карта) в течение 7 дней: {$payUrl}"
                    );
                }
            }
        }
        $closedCount++;
    }

    // Автоматически закрываем в paid выставленные счета, которые уже полностью погашены (например, поздним вебхуком ЕРИП)
    $pdo->exec(
        "UPDATE monthly_invoices
         SET status = 'paid', paid_at = COALESCE(paid_at, NOW()), updated_at = NOW()
         WHERE status = 'issued' AND (total_amount_byn - paid_early_byn) <= 0.009"
    );

    // Проверяем просроченные счета (> 7 дней после выставления и с реальным остатком >= 0.50 BYN)
    $stmtOver = $pdo->prepare(
        "SELECT id, user_id FROM monthly_invoices
         WHERE status = 'issued'
           AND due_date IS NOT NULL
           AND due_date < NOW()
           AND ROUND(total_amount_byn - paid_early_byn, 2) >= (? + 0)"
    );
    $stmtOver->execute([$minPay]);
    $overdueRows = $stmtOver->fetchAll();
    foreach ($overdueRows as $ov) {
        $pdo->prepare("UPDATE monthly_invoices SET status = 'overdue', updated_at = NOW() WHERE id = ?")
            ->execute([$ov['id']]);
        $pdo->prepare("UPDATE users SET billing_status = 'suspended', updated_at = NOW() WHERE id = ?")
            ->execute([$ov['user_id']]);
        $pdo->prepare('UPDATE assistants SET is_active = 0, updated_at = NOW() WHERE user_id = ?')
            ->execute([$ov['user_id']]);
        $overdueSuspendedCount++;
    }

    return [
        'closedCount' => $closedCount,
        'carriedOverCount' => $carriedOverCount,
        'overdueSuspendedCount' => $overdueSuspendedCount,
    ];
}

/**
 * Собирает полную сводку биллинга для личного кабинета клиента.
 */
function voxi_build_billing_summary(PDO $pdo, array $userRow): array
{
    $userId = (string)$userRow['id'];
    $currentYm = date('Y-m');

    voxi_get_or_create_open_invoice($pdo, $userRow, $currentYm);

    $stmtInv = $pdo->prepare(
        'SELECT * FROM monthly_invoices WHERE user_id = ? ORDER BY period_ym DESC LIMIT 12'
    );
    $stmtInv->execute([$userId]);
    $rows = $stmtInv->fetchAll();

    $invoices = [];
    $currentInvoice = null;
    $unpaidDebtByn = 0.0;
    $overdueCount = 0;

    foreach ($rows as $r) {
        $total = round((float)$r['total_amount_byn'], 2);
        $paidEarly = round((float)$r['paid_early_byn'], 2);
        $remaining = round(max(0.0, $total - $paidEarly), 2);
        $status = (string)$r['status'];

        if (in_array($status, ['open', 'issued', 'overdue'], true)) {
            $unpaidDebtByn += $remaining;
        }
        if ($status === 'overdue') {
            $overdueCount++;
        }

        $invId = (string)$r['id'];
        $item = [
            'id' => $invId,
            'periodYm' => (string)$r['period_ym'],
            'invoiceNumber' => (string)$r['invoice_number'],
            'billableMinutes' => round((float)$r['billable_minutes'], 2),
            'freeMinutesUsed' => round((float)$r['free_minutes_used'], 2),
            'ratePerMinute' => (round((float)($r['rate_per_minute'] ?? 0), 2) >= 0.05) ? round((float)$r['rate_per_minute'], 2) : voxi_user_rate_per_minute($userRow),
            'minutesAmountByn' => round((float)$r['minutes_amount_byn'], 2),
            'subscriptionFeeByn' => 0.0,
            'paidEarlyByn' => $paidEarly,
            'totalAmountByn' => $total,
            'remainingDueByn' => $remaining,
            'status' => $status,
            'payUrl' => $remaining >= 0.50 ? voxi_build_one_click_pay_url($invId, $userId) : null,
            'issuedAt' => $r['issued_at'] ? date('d.m.Y', strtotime((string)$r['issued_at'])) : null,
            'dueDate' => $r['due_date'] ? date('d.m.Y', strtotime((string)$r['due_date'])) : null,
            'paidAt' => $r['paid_at'] ? date('d.m.Y H:i', strtotime((string)$r['paid_at'])) : null,
        ];

        if ((string)$r['period_ym'] === $currentYm) {
            $currentInvoice = $item;
        }
        $invoices[] = $item;
    }

    return [
        'mode' => 'postpaid',
        'numberRentalMode' => 'own_sip',
        'monthlySubscriptionByn' => 0.0,
        'creditLimitByn' => voxi_user_credit_limit_byn($userRow),
        'billingStatus' => (string)($userRow['billing_status'] ?? 'active'),
        'freeMinutesRemaining' => round((float)($userRow['balance_minutes'] ?? 0), 2),
        'currentPeriodYm' => $currentYm,
        'currentInvoice' => $currentInvoice,
        'unpaidDebtByn' => round($unpaidDebtByn, 2),
        'overdueInvoicesCount' => $overdueCount,
        'invoices' => $invoices,
    ];
}
