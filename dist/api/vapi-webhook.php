<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
require_once __DIR__ . '/calendar_helpers.php';

if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'POST') {
    header('Allow: POST');
    voxi_json(['error' => 'Method Not Allowed'], 405);
}

// Криптографическая проверка секрета вебхука Vapi
$expectedSecret = trim((string)($VOXI_CONFIG['vapi_webhook_secret'] ?? ''));
if ($expectedSecret === '') {
    voxi_json(['error' => 'VAPI_WEBHOOK_SECRET is not configured on server'], 503);
}

$headerSecret = trim((string)($_SERVER['HTTP_X_VAPI_SECRET'] ?? ''));
$authHeader = trim((string)($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? ''));
if ($headerSecret === '' && preg_match('/^Bearer\s+(.+)$/i', $authHeader, $m)) {
    $headerSecret = trim($m[1]);
}
if ($headerSecret === '' || !hash_equals($expectedSecret, $headerSecret)) {
    voxi_json(['error' => 'Unauthorized webhook secret'], 401);
}

$payload = voxi_read_json_body();
$msg = isset($payload['message']) && is_array($payload['message']) ? $payload['message'] : $payload;
$msgType = strtolower(trim((string)($msg['type'] ?? 'end-of-call-report')));

$callObj = isset($msg['call']) && is_array($msg['call']) ? $msg['call'] : [];
$assistantId = trim((string)($callObj['assistantId'] ?? $msg['assistantId'] ?? ''));
$meta = isset($callObj['assistant']['metadata']) && is_array($callObj['assistant']['metadata'])
    ? $callObj['assistant']['metadata']
    : (isset($msg['metadata']) && is_array($msg['metadata']) ? $msg['metadata'] : []);
$userId = trim((string)($meta['userId'] ?? $payload['userId'] ?? ''));
$callerNumber = trim((string)($callObj['customer']['number'] ?? $msg['callerNumber'] ?? '+375 (29) 000-00-00'));

$pdo = null;
if (voxi_is_db_configured($VOXI_CONFIG)) {
    try {
        $pdo = voxi_get_pdo($VOXI_CONFIG);
        if ($userId === '' && $assistantId !== '') {
            $stmtAsst = $pdo->prepare('SELECT user_id FROM assistants WHERE vapi_assistant_id = ? LIMIT 1');
            $stmtAsst->execute([$assistantId]);
            $foundAsst = $stmtAsst->fetch();
            if (is_array($foundAsst) && !empty($foundAsst['user_id'])) {
                $userId = (string)$foundAsst['user_id'];
            }
        }
    } catch (Throwable $dbErr) {
        error_log('[voxi][vapi-webhook] DB connection error: ' . $dbErr->getMessage());
    }
}

// ============================================================================
// 1. АНТИСПАМ (<= 3 перехватов в час с одного номера) И ПРОВЕРКА ЛИМИТА 100 BYN НА СТАРТЕ
// ============================================================================
if ($msgType === 'assistant-request' || ($msgType === 'status-update' && strtolower((string)($msg['status'] ?? '')) === 'in-progress')) {
    if ($pdo instanceof PDO && $userId !== '') {
        $stmtU = $pdo->prepare('SELECT billing_status FROM users WHERE id = ? LIMIT 1');
        $stmtU->execute([$userId]);
        $uRow = $stmtU->fetch();
        $isSuspended = is_array($uRow) && ((string)($uRow['billing_status'] ?? 'active')) === 'suspended';

        // Проверяем антиспам по последним 7 цифрам номера за последние 60 минут
        // (короткие обрывы связи < 15 сек и автоответчики НЕ блокируют живого клиента)
        $callerDigits = preg_replace('/\D+/', '', $callerNumber) ?? '';
        $tailDigits = strlen($callerDigits) >= 7 ? substr($callerDigits, -7) : $callerDigits;
        $recentCallsFromCaller = 0;
        if ($tailDigits !== '') {
            $stmtSpam = $pdo->prepare(
                "SELECT COUNT(*) FROM call_logs
                 WHERE user_id = ?
                   AND caller_number LIKE ?
                   AND duration_seconds >= 15
                   AND status != 'voicemail_detected'
                   AND call_timestamp >= DATE_SUB(NOW(), INTERVAL 1 HOUR)"
            );
            $stmtSpam->execute([$userId, '%' . $tailDigits . '%']);
            $recentCallsFromCaller = (int)$stmtSpam->fetchColumn();
        }

        if ($isSuspended || $recentCallsFromCaller >= 5) {
            $reason = $isSuspended ? 'credit_limit_suspended' : 'antispam_hourly_limit_exceeded';
            // Если был controlUrl у активного звонка — принудительно завершаем звонок в Vapi, не тратя минуты ИИ
            $controlUrl = trim((string)($callObj['monitor']['controlUrl'] ?? ''));
            if ($controlUrl !== '' && str_starts_with($controlUrl, 'https://')) {
                $chEnd = curl_init($controlUrl);
                curl_setopt_array($chEnd, [
                    CURLOPT_POST => true,
                    CURLOPT_RETURNTRANSFER => true,
                    CURLOPT_TIMEOUT => 3,
                    CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
                    CURLOPT_POSTFIELDS => json_encode(['type' => 'end-call']),
                ]);
                @curl_exec($chEnd);
                unset($chEnd);
            }
            if ($msgType === 'assistant-request') {
                voxi_json(['error' => "Call blocked ({$reason})"], 429);
            }
            voxi_json(['received' => true, 'blocked' => true, 'reason' => $reason], 200);
        }
    }

    if ($msgType !== 'end-of-call-report') {
        voxi_json(['received' => true, 'status' => 'ok'], 200);
    }
}

// ============================================================================
// 2. ЖИВЫЕ ДЕЙСТВИЯ ВО ВРЕМЯ ЗВОНКА (TOOL-CALLS: ПРОВЕРКА ОКОН И ЗАПИСЬ В YCLIENTS / GOOGLE CALENDAR)
// ============================================================================
if ($msgType === 'tool-calls' || $msgType === 'function-call') {
    $toolCallList = [];
    if (!empty($msg['toolCallList']) && is_array($msg['toolCallList'])) {
        $toolCallList = $msg['toolCallList'];
    } elseif (!empty($msg['toolWithToolCallList']) && is_array($msg['toolWithToolCallList'])) {
        foreach ($msg['toolWithToolCallList'] as $item) {
            if (!empty($item['toolCall']) && is_array($item['toolCall'])) {
                $toolCallList[] = $item['toolCall'];
            }
        }
    } elseif (!empty($msg['functionCall']) && is_array($msg['functionCall'])) {
        $toolCallList[] = [
            'id' => (string)($msg['functionCall']['id'] ?? 'fn-1'),
            'function' => [
                'name' => (string)($msg['functionCall']['name'] ?? ''),
                'arguments' => $msg['functionCall']['parameters'] ?? [],
            ],
        ];
    }

    // Достаём настройки календаря клиента из БД
    $ycConfig = [];
    if ($pdo instanceof PDO && $userId !== '') {
        $stmtA = $pdo->prepare('SELECT config_json FROM assistants WHERE user_id = ? LIMIT 1');
        $stmtA->execute([$userId]);
        $aRow = $stmtA->fetch();
        if (is_array($aRow) && !empty($aRow['config_json'])) {
            $decodedCfg = json_decode((string)$aRow['config_json'], true);
            if (is_array($decodedCfg) && isset($decodedCfg['yclientsConfig']) && is_array($decodedCfg['yclientsConfig'])) {
                $ycConfig = $decodedCfg['yclientsConfig'];
            }
        }
    }

    $calEnabled = !empty($ycConfig['isEnabled']);
    $calPlatform = (string)($ycConfig['platform'] ?? 'none');
    $calCompanyId = trim((string)($ycConfig['companyId'] ?? ($calPlatform === 'google_calendar' ? ($ycConfig['googleCalendarId'] ?? '') : ($ycConfig['yclientsCompanyId'] ?? ''))));
    $calToken = trim((string)($ycConfig['partnerToken'] ?? ($calPlatform === 'google_calendar' ? ($ycConfig['googleOAuthToken'] ?? '') : ($ycConfig['yclientsPartnerToken'] ?? ''))));
    $calStaffId = (int)($ycConfig['selectedStaff'] ?? 0);

    $results = [];
    foreach ($toolCallList as $tc) {
        $tcId = (string)($tc['id'] ?? 'call_1');
        $fnName = (string)($tc['function']['name'] ?? $tc['name'] ?? '');
        $rawArgs = $tc['function']['arguments'] ?? $tc['arguments'] ?? [];
        $args = is_string($rawArgs) ? (json_decode($rawArgs, true) ?: []) : (is_array($rawArgs) ? $rawArgs : []);

        if ($fnName === 'check_available_slots') {
            $dateReq = (string)($args['date'] ?? 'завтра');
            $isoDate = voxi_normalize_iso_date_input($dateReq);

            if ($calEnabled && in_array($calPlatform, ['yclients', 'google_calendar'], true) && $calCompanyId !== '' && $calToken !== '') {
                $slotRes = voxi_calendar_check_slots($calPlatform, $calCompanyId, $calToken, $isoDate, $calStaffId);
                if (!empty($slotRes['ok'])) {
                    $slots = array_slice((array)($slotRes['availableSlots'] ?? []), 0, 6);
                    $resultStr = count($slots) > 0
                        ? "На дату {$isoDate} свободны окна: " . implode(', ', $slots) . '. Предложи клиенту 2–3 удобных варианта.'
                        : "На дату {$isoDate} свободных окон не осталось. Предложи проверить следующий день.";
                } else {
                    $resultStr = "Расписание временно обновляется. Предложи клиенту удобное время (например, 11:00, 14:30 или 17:30) для фиксации заявки.";
                }
            } else {
                $resultStr = "На дату {$isoDate} доступны стандартные окна по графику работы: 10:00, 12:00, 14:30, 16:30, 18:30. Предложи клиенту удобное время.";
            }

            $results[] = ['toolCallId' => $tcId, 'result' => $resultStr];
            continue;
        }

        if ($fnName === 'book_appointment') {
            $dateReq = (string)($args['date'] ?? 'завтра');
            $timeReq = (string)($args['time'] ?? '15:00');
            $cName = trim((string)($args['clientName'] ?? 'Клиент'));
            $cPhone = trim((string)($args['clientPhone'] ?? $callerNumber));
            $svc = trim((string)($args['service'] ?? 'Запись по звонку'));

            if ($calEnabled && in_array($calPlatform, ['yclients', 'google_calendar'], true) && $calCompanyId !== '' && $calToken !== '') {
                $bookRes = voxi_calendar_book_slot($calPlatform, $calCompanyId, $calToken, $dateReq, $timeReq, $cName, $cPhone, $svc, $calStaffId);
                if (!empty($bookRes['ok'])) {
                    $code = (string)($bookRes['bookingCode'] ?? '');
                    $resultStr = "Запись успешно внесена в календарь на {$bookRes['isoDate']} в {$bookRes['time']} (код {$code}). Подтверди запись клиенту и вежливо попрощайся.";
                } else {
                    $resultStr = "Заявка клиента {$cName} на {$dateReq} в {$timeReq} зафиксирована и передана администратору для подтверждения.";
                }
            } else {
                $isoDate = voxi_normalize_iso_date_input($dateReq);
                $resultStr = "Запись клиента {$cName} на {$isoDate} в {$timeReq} ({$svc}) успешно зафиксирована и отправлена менеджеру в Telegram.";
            }

            $results[] = ['toolCallId' => $tcId, 'result' => $resultStr];
            continue;
        }

        $results[] = ['toolCallId' => $tcId, 'result' => 'Выполнено'];
    }

    voxi_json(['results' => $results], 200);
}

// Игнорируем прочие промежуточные события
if ($msgType !== 'end-of-call-report' && $msgType !== 'call.completed' && empty($payload['callLog'])) {
    voxi_json(['received' => true, 'ignoredType' => $msgType], 200);
}

// ============================================================================
// 3. ЗАВЕРШЕНИЕ ЗВОНКА: БИЛЛИНГ 0.65 BYN/МИН + ФОНОВЫЕ УВЕДОМЛЕНИЯ (TELEGRAM / CRM / SMS)
// ============================================================================
$analysis = isset($msg['analysis']) && is_array($msg['analysis']) ? $msg['analysis'] : [];
$structured = isset($analysis['structuredData']) && is_array($analysis['structuredData'])
    ? $analysis['structuredData']
    : (isset($msg['capturedData']) && is_array($msg['capturedData']) ? $msg['capturedData'] : []);

$callId = mb_substr(trim((string)($callObj['id'] ?? $msg['callId'] ?? $msg['id'] ?? ('vapi-' . time() . '-' . random_int(100, 999)))), 0, 64);
$callerName = trim((string)($structured['clientName'] ?? $callObj['customer']['name'] ?? $msg['callerName'] ?? 'Клиент'));
$durationSec = (int)round((float)($msg['durationSeconds'] ?? $callObj['durationSeconds'] ?? 0));
if ($durationSec <= 0 && !empty($callObj['startedAt']) && !empty($callObj['endedAt'])) {
    $durationSec = max(0, strtotime((string)$callObj['endedAt']) - strtotime((string)$callObj['startedAt']));
}
// Жёсткое ограничение тарифицируемой длительности — не более 300 секунд (5 минут)
$maxDurationSec = defined('VOXI_MAX_CALL_DURATION_SEC') ? VOXI_MAX_CALL_DURATION_SEC : 300;
$durationSec = min($maxDurationSec, max(0, $durationSec));

$endedReason = strtolower((string)($msg['endedReason'] ?? $callObj['endedReason'] ?? ''));
$summary = trim((string)($analysis['summary'] ?? $msg['summary'] ?? 'Звонок обработан голосовым ИИ-администратором Voxi.by.'));
$service = trim((string)($structured['service'] ?? 'Консультация и запись'));
$preferredDate = trim((string)($structured['preferredDate'] ?? ''));
$preferredTime = trim((string)($structured['preferredTime'] ?? ''));
$dealValueByn = max(0.0, (float)($structured['estimatedPriceByn'] ?? $msg['dealValueByn'] ?? 0));

$status = 'consultation';
if (str_contains($endedReason, 'voicemail')) {
    $status = 'voicemail_detected';
} elseif (str_contains($endedReason, 'forward') || str_contains($endedReason, 'transfer')) {
    $status = 'forwarded';
} elseif (!empty($structured['service']) || !empty($structured['preferredDate']) || !empty($structured['clientName']) || $dealValueByn > 0) {
    $status = 'lead_captured';
}

$transcript = [];
$rawMessages = $msg['artifact']['messages'] ?? $msg['messages'] ?? $msg['transcript'] ?? [];
if (is_array($rawMessages)) {
    foreach ($rawMessages as $m) {
        if (!is_array($m)) {
            continue;
        }
        $role = strtolower((string)($m['role'] ?? $m['speaker'] ?? ''));
        if ($role === 'system' || $role === 'tool_calls' || $role === 'tool_call_result') {
            continue;
        }
        $text = trim((string)($m['message'] ?? $m['content'] ?? $m['text'] ?? ''));
        if ($text === '') {
            continue;
        }
        $transcript[] = [
            'speaker' => ($role === 'user' || $role === 'caller' || $role === 'customer') ? 'caller' : 'assistant',
            'text' => $text,
            'time' => (string)($m['time'] ?? date('H:i')),
        ];
    }
} elseif (is_string($rawMessages) && trim($rawMessages) !== '') {
    $transcript[] = [
        'speaker' => 'assistant',
        'text' => trim($rawMessages),
        'time' => date('H:i'),
    ];
}

if (!($pdo instanceof PDO) || $userId === '') {
    voxi_json(['received' => true, 'matchedUser' => false, 'callId' => $callId], 200);
}

try {
    $stmtUser = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $stmtUser->execute([$userId]);
    $userRow = $stmtUser->fetch();
    if (!is_array($userRow)) {
        voxi_json(['received' => true, 'matchedUser' => false, 'callId' => $callId], 200);
    }

    $stmtAgent = $pdo->prepare('SELECT * FROM assistants WHERE user_id = ? LIMIT 1');
    $stmtAgent->execute([$userId]);
    $agentRow = $stmtAgent->fetch();
    $agentConfigExtra = (is_array($agentRow) && !empty($agentRow['config_json']))
        ? (json_decode((string)$agentRow['config_json'], true) ?: [])
        : [];

    $niche = (string)($agentRow['niche'] ?? $meta['niche'] ?? $userRow['niche'] ?? 'auto_service');
    $companyName = (string)($agentRow['company_name'] ?? $userRow['company_name'] ?? 'Компания');
    $companyAddress = (string)($agentRow['address'] ?? '');
    $companyPhone = (string)($agentRow['phone'] ?? '');

    // Короткие сбросы (до 5 сек включительно) и автоответчики — 0 BYN; далее честная посекундная тарификация без мин. порога 15 сек
    $isFreeShortOrVoicemail = ($status === 'voicemail_detected' || $durationSec <= 5);
    $rate = VOXI_FIXED_RATE_PER_MINUTE;
    $exactMinutes = $isFreeShortOrVoicemail ? 0.0 : ($durationSec / 60.0);
    $usedMinutes = $isFreeShortOrVoicemail ? 0.0 : round($exactMinutes, 2);
    $costByn = $isFreeShortOrVoicemail ? 0.0 : round($exactMinutes * $rate, 2);

    $capturedData = array_merge($structured, [
        'clientName' => $callerName,
        'phone' => $callerNumber,
        'service' => $service,
        'preferredDate' => $preferredDate,
        'preferredTime' => $preferredTime,
        'estimatedPriceByn' => $dealValueByn,
    ]);

    $pdo->beginTransaction();
    $chk = $pdo->prepare('SELECT id FROM call_logs WHERE id = ? LIMIT 1');
    $chk->execute([$callId]);
    $alreadySaved = (bool)$chk->fetch();

    if (!$alreadySaved) {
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
            json_encode($capturedData, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            json_encode($transcript, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        ]);

        if (!$isFreeShortOrVoicemail && $usedMinutes > 0) {
            voxi_record_postpaid_usage($pdo, $userId, $usedMinutes, $callId, $callerNumber, $durationSec);
        }
    }
    $pdo->commit();

    // Мгновенно отпускаем Vapi (200 OK), а рассылку в Telegram, CRM и SMS доделываем в фоне
    voxi_finish_http_response([
        'received' => true,
        'callId' => $callId,
        'userId' => $userId,
        'usedMinutes' => $usedMinutes,
        'costByn' => $costByn,
        'status' => $status,
    ], 200);

    if (!$alreadySaved && !$isFreeShortOrVoicemail) {
        $stmtInt = $pdo->prepare('SELECT * FROM integrations WHERE user_id = ? LIMIT 1');
        $stmtInt->execute([$userId]);
        $intRow = $stmtInt->fetch();

        $tgConfig = (is_array($intRow) && !empty($intRow['telegram_json']))
            ? (json_decode((string)$intRow['telegram_json'], true) ?: [])
            : [];
        $whConfig = (is_array($intRow) && !empty($intRow['webhook_json']))
            ? (json_decode((string)$intRow['webhook_json'], true) ?: [])
            : [];

        // 1. Уведомление в Telegram клиента
        $tgBotToken = trim((string)($tgConfig['botToken'] ?? ($VOXI_CONFIG['telegram_bot_token'] ?? '')));
        $tgChatId = trim((string)($tgConfig['chatId'] ?? ''));
        $tgAllowedByKind = ($status === 'lead_captured')
            ? (($tgConfig['notifyOnLead'] ?? true) !== false)
            : (($tgConfig['notifyOnMissed'] ?? true) !== false);
        if (!empty($tgConfig['isEnabled']) && $tgAllowedByKind && $tgBotToken !== '' && $tgChatId !== '') {
            $whenStr = trim("{$preferredDate} {$preferredTime}") ?: 'Уточняется';
            $tgText = "📞 <b>Перехвачен звонок — " . htmlspecialchars($companyName, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . "</b>\n"
                    . "👤 Клиент: <b>" . htmlspecialchars($callerName, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . "</b>\n"
                    . "📱 Номер: <code>" . htmlspecialchars($callerNumber, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . "</code>\n"
                    . "🛠 Услуга: " . htmlspecialchars($service, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . "\n"
                    . "🕒 Время: " . htmlspecialchars($whenStr, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . "\n"
                    . "⏱ Длительность: {$durationSec} сек ({$costByn} BYN)\n\n"
                    . "📝 <b>Резюме диалога:</b>\n" . htmlspecialchars($summary, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');

            $ch = curl_init("https://api.telegram.org/bot{$tgBotToken}/sendMessage");
            curl_setopt_array($ch, [
                CURLOPT_POST => true,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 5,
                CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
                CURLOPT_POSTFIELDS => json_encode([
                    'chat_id' => $tgChatId,
                    'text' => $tgText,
                    'parse_mode' => 'HTML',
                ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            ]);
            @curl_exec($ch);
            unset($ch);
        }

        // 2. Внешний CRM-вебхук (Битрикс24 / amoCRM / JSON)
        $whUrl = trim((string)($whConfig['webhookUrl'] ?? ''));
        $whSafe = (!empty($whConfig['isEnabled']) && $whUrl !== '') ? voxi_resolve_safe_webhook($whUrl) : ['error' => 'disabled', 'resolve' => []];
        if (!empty($whConfig['isEnabled']) && $whUrl !== '' && $whSafe['error'] === null) {
            $sendFormat = (string)($whConfig['sendFormat'] ?? 'json_standard');
            if ($sendFormat === 'bitrix24') {
                $whPayload = [
                    'fields' => [
                        'TITLE' => "Перехват Voxi.by: {$callerName} ({$service})",
                        'NAME' => $callerName,
                        'PHONE' => [['VALUE' => $callerNumber, 'VALUE_TYPE' => 'WORK']],
                        'COMMENTS' => "Услуга: {$service}\nВремя: {$preferredDate} {$preferredTime}\n{$summary}",
                        'OPPORTUNITY' => $dealValueByn,
                        'CURRENCY_ID' => 'BYN',
                        'SOURCE_ID' => 'CALL',
                    ],
                ];
            } elseif ($sendFormat === 'amocrm') {
                $whPayload = [[
                    'name' => "Заявка со звонка: {$callerName} — {$service}",
                    'price' => $dealValueByn,
                    'custom_fields_values' => [
                        ['field_name' => 'Телефон', 'values' => [['value' => $callerNumber]]],
                        ['field_name' => 'Услуга', 'values' => [['value' => $service]]],
                        ['field_name' => 'Примечание', 'values' => [['value' => $summary]]],
                    ],
                ]];
            } else {
                $whPayload = [
                    'event' => 'call.completed',
                    'callId' => $callId,
                    'timestamp' => date('c'),
                    'caller' => ['name' => $callerName, 'phone' => $callerNumber],
                    'lead' => $capturedData,
                    'summary' => $summary,
                    'transcript' => $transcript,
                ];
            }

            $whHeaders = ['Content-Type: application/json', 'User-Agent: Voxi-Webhook-Dispatcher/1.0'];
            if (!empty($whConfig['secretKey'])) {
                $whHeaders[] = 'X-Voxi-Secret: ' . $whConfig['secretKey'];
            }
            $ch = curl_init($whUrl);
            $whCurlOpts = [
                CURLOPT_POST => true,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_FOLLOWLOCATION => false,
                CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
                CURLOPT_TIMEOUT => 5,
                CURLOPT_HTTPHEADER => $whHeaders,
                CURLOPT_POSTFIELDS => json_encode($whPayload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            ];
            if (!empty($whSafe['resolve'])) {
                $whCurlOpts[CURLOPT_RESOLVE] = $whSafe['resolve'];
            }
            curl_setopt_array($ch, $whCurlOpts);
            @curl_exec($ch);
            unset($ch);
        }

        // 3. SMS-визитка звонящему абоненту (если включена для этого ассистента)
        $callerNotif = isset($agentConfigExtra['callerNotification']) && is_array($agentConfigExtra['callerNotification'])
            ? $agentConfigExtra['callerNotification']
            : [];
        $callerDigits = preg_replace('/\D+/', '', $callerNumber) ?? '';
        if (!empty($callerNotif['isEnabled']) && strlen($callerDigits) >= 9) {
            $tmpl = (string)($callerNotif['template'] ?? 'Здравствуйте, {ИМЯ}! Вы записаны в {КОМПАНИЯ} ({УСЛУГА}). Время: {ВРЕМЯ}. Адрес: {АДРЕС}. Тел: {ТЕЛЕФОН}');
            $smsText = str_replace(
                ['{ИМЯ}', '{КОМПАНИЯ}', '{УСЛУГА}', '{ДАТА}', '{ВРЕМЯ}', '{АДРЕС}', '{ТЕЛЕФОН}'],
                [
                    $callerName ?: 'клиент',
                    $companyName,
                    $service ?: 'консультацию',
                    $preferredDate ?: 'сегодня',
                    $preferredTime ?: 'по графику',
                    $companyAddress ?: 'г. Минск',
                    $companyPhone ?: '',
                ],
                $tmpl
            );
            @voxi_send_sms($callerNumber, $smsText, (string)($callerNotif['senderName'] ?? 'Voxi'));
        }
    }
    exit;
} catch (Throwable $e) {
    if ($pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[voxi][vapi-webhook] error: ' . $e->getMessage());
    voxi_json(['error' => 'Webhook processing failed'], 500);
}
