<?php
declare(strict_types=1);

/**
 * Прямая оплата постоплатного счёта в 1 клик из SMS (/api/pay?i=<invoiceId>&t=<hmacToken>).
 * Проверяет криптографическую подпись счёта, создаёт серверный заказ в payment_orders
 * и сразу перенаправляет руководителя на страницу оплаты bePaid (Карта РБ + ЕРИП QR) без ввода пароля.
 */

require_once __DIR__ . '/bootstrap.php';

$invoiceId = trim((string)($_GET['i'] ?? $_GET['invoice'] ?? ''));
$token = strtolower(trim((string)($_GET['t'] ?? $_GET['token'] ?? '')));
$siteUrl = voxi_public_site_base_url();

if ($invoiceId === '' || $token === '' || !voxi_is_db_configured($VOXI_CONFIG)) {
    header("Location: {$siteUrl}/dashboard", true, 302);
    exit;
}

voxi_enforce_rate_limit('one_click_pay', 12, 60);

try {
    $pdo = voxi_get_pdo($VOXI_CONFIG);
    $stmt = $pdo->prepare(
        'SELECT m.*, u.email, u.company_name, u.unp, u.rate_per_minute AS user_rate_per_minute
         FROM monthly_invoices m
         INNER JOIN users u ON u.id = m.user_id
         WHERE m.id = ?
         LIMIT 1'
    );
    $stmt->execute([$invoiceId]);
    $inv = $stmt->fetch();

    if (!is_array($inv)) {
        header("Location: {$siteUrl}/dashboard", true, 302);
        exit;
    }

    $userId = (string)$inv['user_id'];
    if (!voxi_verify_invoice_pay_token($invoiceId, $userId, $token)) {
        http_response_code(403);
        header('Content-Type: text/plain; charset=utf-8');
        exit('Недействительная или устаревшая ссылка оплаты счёта.');
    }

    $minPay = defined('VOXI_MIN_PAYMENT_BYN') ? VOXI_MIN_PAYMENT_BYN : 0.50;
    $remaining = round(max(0.0, (float)$inv['total_amount_byn'] - (float)$inv['paid_early_byn']), 2);
    if ((string)$inv['status'] === 'paid' || $remaining < $minPay) {
        header("Location: {$siteUrl}/?payment=success", true, 302);
        exit;
    }

    $shopId = trim((string)($VOXI_CONFIG['bepaid_shop_id'] ?? ''));
    $secretKey = trim((string)($VOXI_CONFIG['bepaid_secret_key'] ?? ''));
    if ($shopId === '' || $secretKey === '') {
        header("Location: {$siteUrl}/?payment=unconfigured&pay_invoice=" . rawurlencode($invoiceId), true, 302);
        exit;
    }

    $orderId = voxi_uuid();
    $orderKind = ((string)$inv['status'] === 'open') ? 'early_payment' : 'invoice_payment';
    $effRate = round((float)($inv['rate_per_minute'] ?? 0), 2);
    if ($effRate < 0.05) {
        $effRate = voxi_user_rate_per_minute(['rate_per_minute' => $inv['user_rate_per_minute'] ?? 0]);
    }
    $minutes = round($remaining / $effRate, 2);
    $amountKopecks = (int)round($remaining * 100);
    $isTest = (bool)($VOXI_CONFIG['bepaid_test_mode'] ?? true);

    $pdo->prepare(
        'INSERT INTO payment_orders (id, user_id, invoice_id, order_kind, minutes, amount_kopecks, currency, status, is_test)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )->execute([$orderId, $userId, $invoiceId, $orderKind, $minutes, $amountKopecks, 'BYN', 'pending', $isTest ? 1 : 0]);

    $unp = trim((string)($inv['unp'] ?? ''));
    $unpSuffix = $unp !== '' ? " (УНП {$unp})" : '';
    $description = "Voxi.by — оплата счёта {$inv['invoice_number']} за {$inv['period_ym']}{$unpSuffix}";
    $email = trim((string)($inv['email'] ?? ''));
    $companyName = trim((string)($inv['company_name'] ?? ''));
    $eripServiceNo = trim((string)($VOXI_CONFIG['bepaid_erip_service_no'] ?? '')) ?: '99999999';
    $eripOrderId = substr(preg_replace('/\D+/', '', (string)hexdec(substr(str_replace('-', '', $orderId), 0, 12))) ?: (string)random_int(10000000, 99999999), 0, 12);

    $paymentTypes = ($isTest || $eripServiceNo !== '99999999') ? ['credit_card', 'erip'] : ['credit_card'];
    $checkout = [
        'test' => $isTest,
        'transaction_type' => 'payment',
        'attempts' => 3,
        'settings' => [
            'success_url' => "{$siteUrl}/?payment=success",
            'decline_url' => "{$siteUrl}/?payment=declined",
            'fail_url' => "{$siteUrl}/?payment=failed",
            'cancel_url' => "{$siteUrl}/?payment=cancelled",
            'notification_url' => "{$siteUrl}/api/bepaid-webhook",
            'language' => 'ru',
            'customer_fields' => ['visible' => ['email']],
        ],
        'order' => [
            'currency' => 'BYN',
            'amount' => $amountKopecks,
            'description' => $description,
            'tracking_id' => $orderId,
        ],
        'customer' => $email !== '' ? ['email' => $email] : new stdClass(),
        'payment_method' => [
            'types' => $paymentTypes,
        ],
    ];
    if (in_array('erip', $paymentTypes, true)) {
        $checkout['payment_method']['erip'] = [
            'order_id' => $eripOrderId,
            'account_number' => $unp !== '' ? $unp : ($email !== '' ? $email : $userId),
            'service_no' => $eripServiceNo,
            'service_info' => [
                $description,
                $companyName !== '' ? "Заказчик: {$companyName}{$unpSuffix}" : 'ИП Беляков К.О., УНП 193991846',
            ],
        ];
    }

    $basicAuth = base64_encode("{$shopId}:{$secretKey}");
    $checkoutBaseUrl = rtrim((string)($VOXI_CONFIG['bepaid_checkout_url'] ?? 'https://checkout.bepaid.by'), '/');
    $ch = curl_init("{$checkoutBaseUrl}/ctp/api/checkouts");
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 8,
        CURLOPT_HTTPHEADER => [
            "Authorization: Basic {$basicAuth}",
            'Content-Type: application/json',
            'Accept: application/json',
            'X-API-Version: 2',
        ],
        CURLOPT_POSTFIELDS => json_encode(['checkout' => $checkout], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
    ]);
    $rawResp = curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    unset($ch);

    $data = is_string($rawResp) ? json_decode($rawResp, true) : null;
    $redirectUrl = is_array($data) ? (string)($data['checkout']['redirect_url'] ?? '') : '';

    if ($httpCode >= 200 && $httpCode < 300 && $redirectUrl !== '') {
        header("Location: {$redirectUrl}", true, 302);
        exit;
    }

    $pdo->prepare("UPDATE payment_orders SET status = 'failed' WHERE id = ?")->execute([$orderId]);
    header("Location: {$siteUrl}/dashboard", true, 302);
    exit;
} catch (Throwable $e) {
    error_log('[voxi][one-click-pay] ' . $e->getMessage());
    header("Location: {$siteUrl}/dashboard", true, 302);
    exit;
}
