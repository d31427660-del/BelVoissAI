<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
voxi_csrf_guard();

if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'POST') {
    header('Allow: POST');
    voxi_json(['error' => 'Method Not Allowed'], 405);
}

$shopId = trim((string)($VOXI_CONFIG['bepaid_shop_id'] ?? ''));
$secretKey = trim((string)($VOXI_CONFIG['bepaid_secret_key'] ?? ''));

if ($shopId === '' || $secretKey === '') {
    voxi_json([
        'configured' => false,
        'message' => 'Шлюз bePaid ещё не активирован (не заданы bepaid_shop_id и bepaid_secret_key в .env).',
    ], 503);
}

$body = voxi_read_json_body();
$invoiceId = trim((string)($body['invoiceId'] ?? ''));
$payToken = trim((string)($body['payToken'] ?? ''));
$payEarly = !empty($body['payEarly']);
$paymentMethod = (string)($body['paymentMethod'] ?? 'card');

if (!voxi_is_db_configured($VOXI_CONFIG)) {
    voxi_json(['configured' => false, 'error' => 'База данных не настроена'], 503);
}

try {
    $pdo = voxi_get_pdo($VOXI_CONFIG);
    $authUser = voxi_find_authenticated_user($pdo);

    // Поддержка оплаты в 1 клик по подписанной ссылке из SMS без входа в кабинет
    if (!$authUser && $invoiceId !== '' && $payToken !== '') {
        $stmtByInv = $pdo->prepare(
            'SELECT u.* FROM monthly_invoices m
             INNER JOIN users u ON u.id = m.user_id
             WHERE m.id = ? LIMIT 1'
        );
        $stmtByInv->execute([$invoiceId]);
        $candidateUser = $stmtByInv->fetch();
        if (is_array($candidateUser) && voxi_verify_invoice_pay_token($invoiceId, (string)$candidateUser['id'], $payToken)) {
            $authUser = $candidateUser;
        }
    }
} catch (Throwable) {
    voxi_json(['error' => 'Сервис временно недоступен'], 503);
}

if (!$authUser) {
    voxi_json(['error' => 'Войдите в личный кабинет или используйте ссылку из SMS для оплаты счёта'], 401);
}

voxi_enforce_rate_limit('bepaid_checkout', 10, 60);
$userId = (string)$authUser['id'];
$email = (string)$authUser['email'];
$companyName = (string)$authUser['company_name'];
$unp = trim((string)($authUser['unp'] ?? ''));

if ($invoiceId !== '') {
    $stmtInv = $pdo->prepare('SELECT * FROM monthly_invoices WHERE id = ? AND user_id = ? LIMIT 1');
    $stmtInv->execute([$invoiceId, $userId]);
    $inv = $stmtInv->fetch();
} elseif ($payEarly) {
    $inv = voxi_get_or_create_open_invoice($pdo, $authUser);
} else {
    // По умолчанию берём самый ранний неоплаченный счёт (issued/overdue) либо текущий open
    $stmtDue = $pdo->prepare(
        "SELECT * FROM monthly_invoices
         WHERE user_id = ? AND status IN ('overdue', 'issued', 'open')
         ORDER BY FIELD(status, 'overdue', 'issued', 'open'), period_ym ASC
         LIMIT 1"
    );
    $stmtDue->execute([$userId]);
    $inv = $stmtDue->fetch() ?: voxi_get_or_create_open_invoice($pdo, $authUser);
}

if (!is_array($inv) || empty($inv['id'])) {
    voxi_json(['error' => 'Счёт для оплаты не найден'], 404);
}
if ((string)$inv['status'] === 'paid') {
    voxi_json(['error' => 'Этот счёт уже полностью оплачен'], 400);
}

$minPay = defined('VOXI_MIN_PAYMENT_BYN') ? VOXI_MIN_PAYMENT_BYN : 0.50;
$remaining = round(max(0.0, (float)$inv['total_amount_byn'] - (float)$inv['paid_early_byn']), 2);
if ($remaining < $minPay) {
    voxi_json(['error' => 'Сумма к оплате по текущему счёту меньше 0.50 BYN'], 400);
}

$targetInvoiceId = (string)$inv['id'];
$orderKind = ((string)$inv['status'] === 'open') ? 'early_payment' : 'invoice_payment';
$effRate = round((float)($inv['rate_per_minute'] ?? 0), 2);
if ($effRate < 0.05) {
    $effRate = voxi_user_rate_per_minute($authUser);
}
$minutes = round($remaining / $effRate, 2);
$amountByn = $remaining;
$invNum = (string)$inv['invoice_number'];
$periodYm = (string)$inv['period_ym'];
$unpSuffix = $unp !== '' ? " (УНП {$unp})" : '';
$description = $orderKind === 'early_payment'
    ? "Voxi.by — оплата текущего счёта за {$periodYm} ({$invNum}){$unpSuffix}"
    : "Voxi.by — оплата счёта {$invNum} за {$periodYm}{$unpSuffix}";

$amountKopecks = (int)round($amountByn * 100);
$isTest = (bool)($VOXI_CONFIG['bepaid_test_mode'] ?? true);

$eripServiceNo = trim((string)($VOXI_CONFIG['bepaid_erip_service_no'] ?? ''));
if ($paymentMethod === 'erip' && !$isTest && ($eripServiceNo === '' || $eripServiceNo === '99999999')) {
    voxi_json([
        'configured' => false,
        'error' => 'Оплата через ЕРИП временно недоступна (не задан боевой номер услуги ЕРИП). Пожалуйста, оплатите банковской картой.',
    ], 503);
}
if ($eripServiceNo === '') {
    $eripServiceNo = '99999999';
}

$siteUrl = voxi_public_site_base_url();
$orderId = voxi_uuid();
$pdo->prepare(
    'INSERT INTO payment_orders (id, user_id, invoice_id, order_kind, minutes, amount_kopecks, currency, status, is_test)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
)->execute([$orderId, $userId, $targetInvoiceId, $orderKind, $minutes, $amountKopecks, 'BYN', 'pending', $isTest ? 1 : 0]);

$trackingId = $orderId;
$eripOrderId = substr(preg_replace('/\D+/', '', (string)hexdec(substr(str_replace('-', '', $orderId), 0, 12))) ?: (string)random_int(10000000, 99999999), 0, 12);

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
        'tracking_id' => $trackingId,
    ],
    'customer' => $email !== '' ? ['email' => $email] : new stdClass(),
];

if ($paymentMethod === 'erip') {
    $checkout['payment_method'] = [
        'types' => ['erip'],
        'erip' => [
            'order_id' => $eripOrderId,
            'account_number' => $unp !== '' ? $unp : ($email !== '' ? $email : $userId),
            'service_no' => $eripServiceNo,
            'service_info' => [
                $description,
                $companyName !== '' ? "Заказчик: {$companyName}{$unpSuffix}" : 'ИП Беляков К.О., УНП 193991846',
            ],
        ],
    ];
} else {
    $checkout['payment_method'] = [
        'types' => ['credit_card', 'erip'],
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
$redirectUrl = is_array($data) ? ($data['checkout']['redirect_url'] ?? '') : '';

if ($httpCode < 200 || $httpCode >= 300 || $redirectUrl === '') {
    try {
        $pdo->prepare("UPDATE payment_orders SET status = 'failed' WHERE id = ?")->execute([$orderId]);
    } catch (Throwable) {
        // non-fatal
    }
    voxi_json([
        'configured' => true,
        'error' => is_array($data) && !empty($data['message'])
            ? (string)$data['message']
            : 'Ошибка создания платёжной сессии bePaid',
    ], 502);
}

voxi_json([
    'configured' => true,
    'redirectUrl' => (string)$redirectUrl,
    'token' => (string)($data['checkout']['token'] ?? ''),
]);
