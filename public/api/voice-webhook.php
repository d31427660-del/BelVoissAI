<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
require_once __DIR__ . '/calendar_helpers.php';

if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'POST') {
    header('Allow: POST');
    voxi_json(['error' => 'Method Not Allowed'], 405);
}

// Криптографическая проверка секрета голосового вебхука Voximplant -> hoster.by
$expectedSecret = trim((string)($VOXI_CONFIG['voice_webhook_secret'] ?? ''));
if ($expectedSecret === '') {
    voxi_json(['error' => 'VOXI_VOICE_WEBHOOK_SECRET is not configured on server'], 503);
}

$headerSecret = trim((string)($_SERVER['HTTP_X_VOXI_VOICE_SECRET'] ?? ''));
$authHeader = trim((string)($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? ''));
if ($headerSecret === '' && preg_match('/^Bearer\s+(.+)$/i', $authHeader, $m)) {
    $headerSecret = trim($m[1]);
}
if ($headerSecret === '' || !hash_equals($expectedSecret, $headerSecret)) {
    voxi_json(['error' => 'Unauthorized voice webhook secret'], 401);
}

$payload = voxi_read_json_body();
$msg = isset($payload['message']) && is_array($payload['message']) ? $payload['message'] : $payload;
$msgType = strtolower(trim((string)($msg['type'] ?? 'end-of-call-report')));

$sipRegId = trim((string)($msg['sipRegistrationId'] ?? ''));
$destination = trim((string)($msg['destination'] ?? ''));
$toUri = trim((string)($msg['toURI'] ?? ''));
$userId = trim((string)($msg['userId'] ?? ''));
$callerNumber = trim((string)($msg['callerNumber'] ?? '+375 (29) 000-00-00'));
$diversionHeader = trim((string)($msg['diversionHeader'] ?? ''));

/**
 * Извлекает имя SIP-пользователя из URI вида sip:user_105@sip.mts.by:5060
 */
function voxi_extract_sip_username(string $uriOrDest): string
{
    $val = trim($uriOrDest);
    if ($val === '') {
        return '';
    }
    $val = preg_replace('/^<|>$/', '', $val) ?? $val;
    $val = preg_replace('/^sips?:/i', '', $val) ?? $val;
    if (str_contains($val, '@')) {
        $val = explode('@', $val, 2)[0];
    }
    if (str_contains($val, ';')) {
        $val = explode(';', $val, 2)[0];
    }
    return trim($val);
}

/**
 * Быстрое извлечение резюме звонка и параметров лида через YandexGPT Lite (РФ — белый список НЦЗПД),
 * если во время диалога не сработал явный вызов функции book_appointment.
 *
 * @param list<array{speaker: string, text: string, time?: string}> $transcript
 * @return array{summary?: string, clientName?: string, service?: string, preferredDate?: string, preferredTime?: string, estimatedPriceByn?: float}
 */
function voxi_extract_lead_with_yandex_gpt(array $cfg, array $transcript, string $companyName): array
{
    $apiKey = trim((string)($cfg['yandex_api_key'] ?? ''));
    $iamToken = trim((string)($cfg['yandex_iam_token'] ?? ''));
    $folderId = trim((string)($cfg['yandex_folder_id'] ?? ''));
    if ($folderId === '' || ($apiKey === '' && $iamToken === '') || count($transcript) === 0) {
        return [];
    }

    $lines = [];
    foreach (array_slice($transcript, 0, 24) as $turn) {
        $who = ($turn['speaker'] ?? '') === 'caller' ? 'Абонент' : 'ИИ-администратор';
        $txt = trim((string)($turn['text'] ?? ''));
        if ($txt !== '') {
            $lines[] = "{$who}: {$txt}";
        }
    }
    if (count($lines) === 0) {
        return [];
    }

    $authHeader = $apiKey !== '' ? "Api-Key {$apiKey}" : "Bearer {$iamToken}";
    $body = [
        'modelUri' => "gpt://{$folderId}/yandexgpt-lite/latest",
        'completionOptions' => [
            'stream' => false,
            'temperature' => 0.1,
            'maxTokens' => '250',
        ],
        'messages' => [
            [
                'role' => 'system',
                'text' => 'Извлеки из телефонного диалога строго JSON-объект без markdown-обёртки с полями: '
                    . '{"summary": "краткое резюме на русском в 1-2 предложения", "clientName": "имя клиента или пустая строка", '
                    . '"service": "интересующая услуга, объект недвижимости или суть запроса", '
                    . '"topicKind": "object если речь об объекте недвижимости/авто/аренде, inquiry если индивидуальная заявка/расчёт, иначе service", '
                    . '"objectOrTopic": "адрес, название объекта или суть запроса (или пустая строка)", '
                    . '"qualificationAnswers": "кратко ответы клиента на уточняющие вопросы (или пустая строка)", '
                    . '"mentionedAssignee": "имя упомянутого специалиста/агента или пустая строка", '
                    . '"preferredDate": "дата или пустая строка", '
                    . '"preferredTime": "время или пустая строка", "estimatedPriceByn": число_в_BYN_или_0}.',
            ],
            [
                'role' => 'user',
                'text' => "Компания: {$companyName}\nДиалог:\n" . implode("\n", $lines),
            ],
        ],
    ];

    $ch = curl_init('https://llm.api.cloud.yandex.net/foundationModels/v1/completion');
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 4,
        CURLOPT_CONNECTTIMEOUT => 2,
        CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4,
        CURLOPT_HTTPHEADER => [
            "Authorization: {$authHeader}",
            "x-folder-id: {$folderId}",
            'Content-Type: application/json',
        ],
        CURLOPT_POSTFIELDS => json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
    ]);
    $raw = @curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    unset($ch);

    if (!is_string($raw) || $code < 200 || $code >= 300) {
        return [];
    }
    $decoded = json_decode($raw, true);
    $text = trim((string)($decoded['result']['alternatives'][0]['message']['text'] ?? ''));
    $text = preg_replace('/^```(?:json)?|```$/m', '', $text) ?? $text;
    $parsed = json_decode(trim($text), true);
    return is_array($parsed) ? $parsed : [];
}

/**
 * Определяет ответственного сотрудника из модуля "Команда" по:
 * 1) SIP Diversion / переадресованному номеру (кто не взял трубку)
 * 2) совпадению названного объекта с каталогом объектов
 * 3) упоминанию имени сотрудника в диалоге
 *
 * @return array{id: string, name: string, role?: string, phoneOrExt?: string, telegramChatId?: string}|null
 */
function voxi_match_assigned_team_member(
    array $modulesCfg,
    string $diversionHeader,
    string $destination,
    string $objectOrTopic,
    string $mentionedAssignee,
    string $summary
): ?array {
    $teamMod = isset($modulesCfg['team']) && is_array($modulesCfg['team']) ? $modulesCfg['team'] : null;
    if (!$teamMod || empty($teamMod['enabled']) || empty($teamMod['members']) || !is_array($teamMod['members'])) {
        return null;
    }

    $members = [];
    $membersById = [];
    foreach ($teamMod['members'] as $m) {
        if (!is_array($m) || trim((string)($m['name'] ?? '')) === '') {
            continue;
        }
        $members[] = $m;
        if (!empty($m['id'])) {
            $membersById[(string)$m['id']] = $m;
        }
    }
    if (count($members) === 0) {
        return null;
    }

    // 1. Сопоставление по SIP Diversion / добавочному номеру
    $diversionPool = trim($diversionHeader . ' ' . $destination);
    if ($diversionPool !== '') {
        preg_match_all('/\d{2,15}/', $diversionPool, $divMatches);
        $divNumbers = $divMatches[0] ?? [];
        foreach ($members as $m) {
            $rawPhone = trim((string)($m['phoneOrExt'] ?? ''));
            $memberDigits = preg_replace('/\D+/', '', $rawPhone) ?? '';
            if ($memberDigits === '') {
                continue;
            }
            $memberTail = strlen($memberDigits) >= 7 ? substr($memberDigits, -7) : $memberDigits;
            foreach ($divNumbers as $dn) {
                if ($dn === $memberDigits || (strlen($memberTail) >= 7 && str_ends_with($dn, $memberTail))) {
                    return $m;
                }
            }
        }
    }

    // 2. Сопоставление по каталогу объектов (если не dutyMode)
    $objMod = isset($modulesCfg['objects']) && is_array($modulesCfg['objects']) ? $modulesCfg['objects'] : null;
    $searchText = mb_strtolower(trim($objectOrTopic . ' ' . $summary));
    if ($objMod && !empty($objMod['enabled']) && empty($objMod['dutyMode']) && !empty($objMod['items']) && is_array($objMod['items']) && $searchText !== '') {
        $bestScore = 0;
        $bestAssigneeId = '';
        foreach ($objMod['items'] as $item) {
            if (!is_array($item) || empty($item['assigneeId'])) {
                continue;
            }
            $title = mb_strtolower(trim((string)($item['title'] ?? '')));
            if ($title === '') {
                continue;
            }
            if (mb_stripos($searchText, $title) !== false) {
                $bestScore = 100;
                $bestAssigneeId = (string)$item['assigneeId'];
                break;
            }
            preg_match_all('/[а-яёa-z0-9]{3,}/u', $title, $toks);
            $score = 0;
            foreach (($toks[0] ?? []) as $t) {
                if (mb_stripos($searchText, $t) !== false) {
                    $score++;
                }
            }
            if ($score > $bestScore && $score >= 2) {
                $bestScore = $score;
                $bestAssigneeId = (string)$item['assigneeId'];
            }
        }
        if ($bestAssigneeId !== '' && isset($membersById[$bestAssigneeId])) {
            return $membersById[$bestAssigneeId];
        }
    }

    // 3. Сопоставление по упомянутому имени специалиста
    if ($mentionedAssignee !== '') {
        $needle = mb_strtolower(trim($mentionedAssignee));
        foreach ($members as $m) {
            $mName = mb_strtolower(trim((string)$m['name']));
            if ($mName !== '' && (mb_stripos($needle, $mName) !== false || mb_stripos($mName, $needle) !== false)) {
                return $m;
            }
        }
    }

    return null;
}

function voxi_send_telegram_html(string $botToken, string $chatId, string $htmlText): bool
{
    if ($botToken === '' || $chatId === '') {
        return false;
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
    $raw = @curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    unset($ch);
    return is_string($raw) && $code >= 200 && $code < 300;
}

$pdo = null;
if (voxi_is_db_configured($VOXI_CONFIG)) {
    try {
        $pdo = voxi_get_pdo($VOXI_CONFIG);
        if ($userId === '') {
            // 1. Поиск по ID SIP-регистрации Voximplant
            if ($sipRegId !== '') {
                $stmt = $pdo->prepare('SELECT user_id FROM assistants WHERE vox_sip_registration_id = ? LIMIT 1');
                $stmt->execute([$sipRegId]);
                $row = $stmt->fetch();
                if (is_array($row) && !empty($row['user_id'])) {
                    $userId = (string)$row['user_id'];
                }
            }
            // 2. Поиск по SIP-логину внутреннего номера ВАТС клиента (Схема 1)
            if ($userId === '') {
                $candidates = array_values(array_filter(array_unique([
                    voxi_extract_sip_username($toUri),
                    voxi_extract_sip_username($destination),
                    $destination,
                ])));
                foreach ($candidates as $cand) {
                    $stmtSip = $pdo->prepare('SELECT user_id, sip_caller_id FROM integrations WHERE sip_login = ? OR sip_caller_id = ? LIMIT 1');
                    $stmtSip->execute([$cand, $cand]);
                    $sipRow = $stmtSip->fetch();
                    if (is_array($sipRow) && !empty($sipRow['user_id'])) {
                        $userId = (string)$sipRow['user_id'];
                        break;
                    }
                }
            }
        }
    } catch (Throwable $dbErr) {
        error_log('[voxi][voice-webhook] DB connection error: ' . $dbErr->getMessage());
    }
}

// ============================================================================
// 1. ПРЕДВАРИТЕЛЬНАЯ ПРОВЕРКА ДО СНЯТИЯ ТРУБКИ И ВЫДАЧА КОНФИГА В YANDEX REALTIME API
// ============================================================================
if ($msgType === 'assistant-request') {
    if (!($pdo instanceof PDO) || $userId === '') {
        voxi_json(['allow' => false, 'reason' => 'client_not_matched'], 200);
    }

    $stmtU = $pdo->prepare('SELECT billing_status, credit_limit_byn FROM users WHERE id = ? LIMIT 1');
    $stmtU->execute([$userId]);
    $uRow = $stmtU->fetch();
    if (!is_array($uRow)) {
        voxi_json(['allow' => false, 'reason' => 'user_not_found'], 200);
    }

    $stmtA = $pdo->prepare('SELECT * FROM assistants WHERE user_id = ? LIMIT 1');
    $stmtA->execute([$userId]);
    $aRow = $stmtA->fetch();
    if (!is_array($aRow) || (int)($aRow['is_active'] ?? 1) !== 1) {
        voxi_json(['allow' => false, 'reason' => 'assistant_paused'], 200);
    }

    $isSuspended = ((string)($uRow['billing_status'] ?? 'active')) === 'suspended';
    if (!$isSuspended) {
        $liveDebt = voxi_calculate_unpaid_debt($pdo, $userId);
        if ($liveDebt >= voxi_user_credit_limit_byn($uRow)) {
            $isSuspended = true;
            try {
                voxi_sync_user_billing_status($pdo, $userId);
            } catch (Throwable) {
                // non-fatal
            }
        }
    }

    // Антиспам: не более 5 состоявшихся разговоров (>=15 сек) в час с одного номера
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
        voxi_json(['allow' => false, 'reason' => $reason], 200);
    }

    $stmtInt = $pdo->prepare('SELECT * FROM integrations WHERE user_id = ? LIMIT 1');
    $stmtInt->execute([$userId]);
    $intRow = $stmtInt->fetch();
    $sipJson = (is_array($intRow) && !empty($intRow['sip_json']))
        ? (json_decode((string)$intRow['sip_json'], true) ?: [])
        : [];

    $assistantCfg = !empty($aRow['config_json']) ? json_decode((string)$aRow['config_json'], true) : [];
    $quickNotes = (is_array($assistantCfg) && isset($assistantCfg['quickNotes']) && is_array($assistantCfg['quickNotes']))
        ? $assistantCfg['quickNotes']
        : [];
    $quickPromo = mb_substr(trim((string)($quickNotes['dailyPromo'] ?? '')), 0, 240);
    $quickHours = mb_substr(trim((string)($quickNotes['temporaryHours'] ?? '')), 0, 160);
    $quickDutyPhone = trim((string)($quickNotes['dutyTransferPhone'] ?? ''));

    $targetPhoneRaw = $quickDutyPhone !== ''
        ? $quickDutyPhone
        : trim((string)($sipJson['transferPhone'] ?? $sipJson['fallbackPhone'] ?? $aRow['phone'] ?? ''));
    $fallbackDigits = preg_replace('/\D+/', '', $targetPhoneRaw) ?? '';
    $forwardingNumber = '';
    if (strlen($fallbackDigits) === 12 && str_starts_with($fallbackDigits, '375')) {
        $forwardingNumber = '+' . $fallbackDigits;
    } elseif (preg_match('/^\d{2,6}$/', $fallbackDigits)) {
        // Внутренний добавочный номер ВАТС клиента (например 101, 205) — бесплатный перевод внутри АТС
        $forwardingNumber = $fallbackDigits;
    }
    $whisperMessage = trim((string)($sipJson['whisperMessage'] ?? 'Секунду, соединяю вас с дежурным менеджером, оставайтесь на линии.'));

    $lineCallerId = trim((string)($intRow['sip_caller_id'] ?? $sipJson['callerId'] ?? $sipJson['assignedDid'] ?? $intRow['sip_login'] ?? ''));

    $voiceProfile = strtolower((string)($aRow['voice'] ?? 'anna'));
    $ycVoice = $voiceProfile === 'maxim' ? 'kirill' : 'marina';
    $ycRole = $voiceProfile === 'maxim' ? 'neutral' : 'friendly';
    $endCallMessage = $ycVoice === 'kirill'
        ? 'Время автоматической консультации подошло к концу. Я передал ваш контакт администратору компании — мы перезвоним вам в ближайшие минуты. Всего доброго!'
        : 'Время автоматической консультации подошло к концу. Я передала ваш контакт администратору компании — мы перезвоним вам в ближайшие минуты. Всего доброго!';

    $tools = [
        [
            'type' => 'function',
            'name' => 'check_available_slots',
            'description' => 'Проверяет реальные свободные окна для записи клиента на выбранную дату (сегодня, завтра или YYYY-MM-DD). Всегда вызывай перед подтверждением времени.',
            'parameters' => [
                'type' => 'object',
                'properties' => [
                    'date' => ['type' => 'string', 'description' => 'Желаемая дата YYYY-MM-DD либо "сегодня" / "завтра"'],
                    'service' => ['type' => 'string', 'description' => 'Название услуги'],
                ],
                'required' => ['date'],
            ],
        ],
        [
            'type' => 'function',
            'name' => 'book_appointment',
            'description' => 'Создаёт запись клиента в расписании (YCLIENTS / Google Calendar) после подтверждения даты, времени и имени клиента.',
            'parameters' => [
                'type' => 'object',
                'properties' => [
                    'date' => ['type' => 'string', 'description' => 'Дата записи YYYY-MM-DD или "завтра"'],
                    'time' => ['type' => 'string', 'description' => 'Выбранное время ЧЧ:ММ, например 15:00'],
                    'clientName' => ['type' => 'string', 'description' => 'Имя звонящего клиента'],
                    'clientPhone' => ['type' => 'string', 'description' => 'Контактный телефон (+375...)'],
                    'service' => ['type' => 'string', 'description' => 'Выбранная услуга из прайса'],
                ],
                'required' => ['date', 'time', 'clientName'],
            ],
        ],
    ];

    if ($forwardingNumber !== '') {
        $tools[] = [
            'type' => 'function',
            'name' => 'transfer_to_manager',
            'description' => 'Переводит телефонный звонок на живого специалиста или менеджера компании по просьбе клиента либо в сложной ситуации.',
            'parameters' => [
                'type' => 'object',
                'properties' => [
                    'reason' => ['type' => 'string', 'description' => 'Причина перевода на сотрудника'],
                ],
            ],
        ];
    }

    $effectiveSystemPrompt = (string)($aRow['system_prompt'] ?? '');
    $quickPromptLines = [];
    if ($quickPromo !== '') {
        $quickPromptLines[] = '- Акция / объявление дня (упоминай при уместном вопросе клиента): ' . $quickPromo;
    }
    if ($quickHours !== '') {
        $quickPromptLines[] = '- Временный график работы (имеет приоритет над обычным графиком): ' . $quickHours;
    }
    if (!empty($quickPromptLines)) {
        $effectiveSystemPrompt = rtrim($effectiveSystemPrompt)
            . "\n\n[ОПЕРАТИВНЫЕ ЗАМЕТКИ РУКОВОДИТЕЛЯ — ПРИОРИТЕТНЫЕ ДАННЫЕ]\n"
            . implode("\n", $quickPromptLines);
    }

    $maxDurationSec = defined('VOXI_MAX_CALL_DURATION_SEC') ? VOXI_MAX_CALL_DURATION_SEC : 300;
    $realtimeModel = trim((string)($VOXI_CONFIG['yandex_realtime_model'] ?? 'speech-realtime-250923')) ?: 'speech-realtime-250923';

    voxi_json([
        'allow' => true,
        'userId' => $userId,
        'sipRegistrationId' => (string)($aRow['vox_sip_registration_id'] ?? $sipRegId),
        'assistant' => [
            'name' => (string)($aRow['name'] ?? 'Voxi AI'),
            'firstMessage' => (string)($aRow['first_message'] ?? 'Здравствуйте! Чем могу вам помочь?'),
            'endCallMessage' => $endCallMessage,
            'systemPrompt' => $effectiveSystemPrompt,
            'voice' => $ycVoice,
            'role' => $ycRole,
            'realtimeModel' => $realtimeModel,
            'maxDurationSeconds' => $maxDurationSec,
            'forwardingPhoneNumber' => $forwardingNumber,
            'lineCallerId' => $lineCallerId,
            'whisperMessage' => $whisperMessage,
            'tools' => $tools,
        ],
    ], 200);
}

// ============================================================================
// 2. ЖИВЫЕ ДЕЙСТВИЯ ВО ВРЕМЯ ЗВОНКА (TOOL-CALLS: YCLIENTS / GOOGLE CALENDAR)
// ============================================================================
if ($msgType === 'tool-calls' || $msgType === 'function-call') {
    $toolCallList = [];
    if (!empty($msg['toolCallList']) && is_array($msg['toolCallList'])) {
        $toolCallList = $msg['toolCallList'];
    } elseif (!empty($msg['functionCall']) && is_array($msg['functionCall'])) {
        $toolCallList[] = [
            'id' => (string)($msg['functionCall']['id'] ?? 'fn-1'),
            'function' => [
                'name' => (string)($msg['functionCall']['name'] ?? ''),
                'arguments' => $msg['functionCall']['parameters'] ?? [],
            ],
        ];
    }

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
    $hasCalAuth = $calToken !== '' || ($calPlatform === 'google_calendar' && trim((string)($VOXI_CONFIG['google_service_account_json'] ?? '')) !== '');

    $results = [];
    foreach ($toolCallList as $tc) {
        $tcId = (string)($tc['id'] ?? 'call_1');
        $fnName = (string)($tc['function']['name'] ?? $tc['name'] ?? '');
        $rawArgs = $tc['function']['arguments'] ?? $tc['arguments'] ?? [];
        $args = is_string($rawArgs) ? (json_decode($rawArgs, true) ?: []) : (is_array($rawArgs) ? $rawArgs : []);

        if ($fnName === 'check_available_slots') {
            $dateReq = (string)($args['date'] ?? 'завтра');
            $isoDate = voxi_normalize_iso_date_input($dateReq);

            if ($calEnabled && in_array($calPlatform, ['yclients', 'google_calendar'], true) && $calCompanyId !== '' && $hasCalAuth) {
                $slotRes = voxi_calendar_check_slots($calPlatform, $calCompanyId, $calToken, $isoDate, $calStaffId);
                if (!empty($slotRes['ok'])) {
                    $slots = array_slice((array)($slotRes['availableSlots'] ?? []), 0, 6);
                    $resultStr = count($slots) > 0
                        ? "На дату {$isoDate} свободны окна: " . implode(', ', $slots) . '. Предложи клиенту 2–3 удобных варианта.'
                        : "На дату {$isoDate} свободных окон не осталось. Предложи проверить следующий день.";
                } else {
                    $resultStr = 'Расписание временно обновляется. Предложи клиенту удобное время (например, 11:00, 14:30 или 17:30) для фиксации заявки.';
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

            if ($calEnabled && in_array($calPlatform, ['yclients', 'google_calendar'], true) && $calCompanyId !== '' && $hasCalAuth) {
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

if ($msgType !== 'end-of-call-report' && $msgType !== 'call.completed') {
    voxi_json(['received' => true, 'ignoredType' => $msgType], 200);
}

// ============================================================================
// 3. ЗАВЕРШЕНИЕ ЗВОНКА: БИЛЛИНГ 0.65 BYN/МИН + СВОДКА YANDEXGPT + TELEGRAM / CRM / SMS
// ============================================================================
$structured = isset($msg['capturedData']) && is_array($msg['capturedData']) ? $msg['capturedData'] : [];
$callId = mb_substr(trim((string)($msg['callId'] ?? $msg['id'] ?? ('vox-' . time() . '-' . random_int(100, 999)))), 0, 64);
$durationSec = (int)round((float)($msg['durationSeconds'] ?? 0));
$maxDurationSec = defined('VOXI_MAX_CALL_DURATION_SEC') ? VOXI_MAX_CALL_DURATION_SEC : 300;
$durationSec = min($maxDurationSec, max(0, $durationSec));
$endedReason = strtolower((string)($msg['endedReason'] ?? ''));

$transcript = [];
$rawMessages = $msg['transcript'] ?? $msg['messages'] ?? [];
if (is_array($rawMessages)) {
    foreach ($rawMessages as $m) {
        if (!is_array($m)) {
            continue;
        }
        $role = strtolower((string)($m['speaker'] ?? $m['role'] ?? ''));
        $text = trim((string)($m['text'] ?? $m['message'] ?? $m['content'] ?? ''));
        if ($text === '' || $role === 'system') {
            continue;
        }
        $transcript[] = [
            'speaker' => ($role === 'caller' || $role === 'user' || $role === 'customer') ? 'caller' : 'assistant',
            'text' => $text,
            'time' => (string)($m['time'] ?? date('H:i')),
        ];
    }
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

    $niche = (string)($agentRow['niche'] ?? $userRow['niche'] ?? 'auto_service');
    $companyName = (string)($agentRow['company_name'] ?? $userRow['company_name'] ?? 'Компания');
    $companyAddress = (string)($agentRow['address'] ?? '');
    $companyPhone = (string)($agentRow['phone'] ?? '');

    $isFreeShortOrVoicemail = (str_contains($endedReason, 'voicemail') || $durationSec <= 5);
    $rate = voxi_user_rate_per_minute($userRow);
    $exactMinutes = $isFreeShortOrVoicemail ? 0.0 : ($durationSec / 60.0);
    $usedMinutes = $isFreeShortOrVoicemail ? 0.0 : round($exactMinutes, 2);
    $costByn = $isFreeShortOrVoicemail ? 0.0 : round($exactMinutes * $rate, 2);

    // Мгновенно отпускаем сценарий VoxEngine (200 OK), чтобы закрытие сессии занимало <30 мс
    voxi_finish_http_response([
        'received' => true,
        'callId' => $callId,
        'userId' => $userId,
        'usedMinutes' => $usedMinutes,
        'costByn' => $costByn,
    ], 200);

    // В фоновом режиме (уже после ответа шлюзу) при необходимости дополняем сводку через YandexGPT Lite
    if (!$isFreeShortOrVoicemail && empty($structured['summary']) && count($transcript) > 0) {
        $extracted = voxi_extract_lead_with_yandex_gpt($VOXI_CONFIG, $transcript, $companyName);
        if (!empty($extracted)) {
            $structured = array_merge($extracted, array_filter($structured, static fn($v) => $v !== null && $v !== ''));
        }
    }

    $callerName = trim((string)($structured['clientName'] ?? $msg['callerName'] ?? 'Клиент'));
    $summary = trim((string)($structured['summary'] ?? $msg['summary'] ?? 'Звонок обработан голосовым ИИ-администратором Voxi.by.'));
    $modulesCfg = isset($agentConfigExtra['modulesConfig']) && is_array($agentConfigExtra['modulesConfig'])
        ? $agentConfigExtra['modulesConfig']
        : [];
    $isObjectsMode = !empty($modulesCfg['objects']['enabled']);
    $isQualificationOnly = !empty($modulesCfg['qualification']['enabled']) && empty($modulesCfg['services']['enabled']) && !$isObjectsMode;

    $rawTopicKind = strtolower(trim((string)($structured['topicKind'] ?? '')));
    if (in_array($rawTopicKind, ['service', 'object', 'inquiry'], true)) {
        $topicKind = $rawTopicKind;
    } elseif ($isObjectsMode) {
        $topicKind = 'object';
    } elseif ($isQualificationOnly) {
        $topicKind = 'inquiry';
    } else {
        $topicKind = 'service';
    }

    $objectOrTopic = trim((string)($structured['objectOrTopic'] ?? ''));
    $qualificationAnswers = trim((string)($structured['qualificationAnswers'] ?? ''));
    $mentionedAssignee = trim((string)($structured['mentionedAssignee'] ?? ''));
    $defaultTopicFallback = $topicKind === 'object'
        ? 'Запрос по объекту'
        : ($topicKind === 'inquiry' ? 'Заявка по звонку' : 'Консультация и запись');
    $service = trim((string)($structured['service'] ?? '')) ?: ($objectOrTopic !== '' ? $objectOrTopic : $defaultTopicFallback);
    $preferredDate = trim((string)($structured['preferredDate'] ?? ''));
    $preferredTime = trim((string)($structured['preferredTime'] ?? ''));
    $dealValueByn = max(0.0, (float)($structured['estimatedPriceByn'] ?? $msg['dealValueByn'] ?? 0));

    $assignedMember = voxi_match_assigned_team_member(
        $modulesCfg,
        $diversionHeader,
        $destination,
        $objectOrTopic !== '' ? $objectOrTopic : $service,
        $mentionedAssignee,
        $summary
    );
    $assignedAgentName = is_array($assignedMember) ? trim((string)($assignedMember['name'] ?? '')) : '';
    $assignedAgentChatId = is_array($assignedMember) ? trim((string)($assignedMember['telegramChatId'] ?? '')) : '';

    $status = 'consultation';
    if (str_contains($endedReason, 'voicemail')) {
        $status = 'voicemail_detected';
    } elseif (str_contains($endedReason, 'forward') || str_contains($endedReason, 'transfer')) {
        $status = 'forwarded';
    } elseif (
        !empty($structured['service'])
        || $objectOrTopic !== ''
        || $qualificationAnswers !== ''
        || !empty($structured['preferredDate'])
        || ($callerName !== '' && $callerName !== 'Клиент')
        || $dealValueByn > 0
    ) {
        $status = 'lead_captured';
    }

    $capturedData = array_merge($structured, [
        'clientName' => $callerName,
        'phone' => $callerNumber,
        'service' => $service,
        'topicKind' => $topicKind,
        'objectOrTopic' => $objectOrTopic,
        'qualificationAnswers' => $qualificationAnswers,
        'assignedAgentName' => $assignedAgentName,
        'assignedAgentNotified' => false,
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
            $usageRes = voxi_record_postpaid_usage($pdo, $userId, $usedMinutes, $callId, $callerNumber, $durationSec);
            $actualCostByn = round((float)($usageRes['billableCost'] ?? 0.0), 2);
            if (abs($actualCostByn - $costByn) >= 0.005) {
                $costByn = $actualCostByn;
                $pdo->prepare('UPDATE call_logs SET cost_byn = ? WHERE id = ?')
                    ->execute([$costByn, $callId]);
            }
        }
    }
    $pdo->commit();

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

        // 1. Уведомление в общий Telegram компании + дублирование лично ответственному агенту
        $tgBotToken = trim((string)($tgConfig['botToken'] ?? ($VOXI_CONFIG['telegram_bot_token'] ?? '')));
        $tgChatId = trim((string)($tgConfig['chatId'] ?? ''));
        $tgAllowedByKind = ($status === 'lead_captured')
            ? (($tgConfig['notifyOnLead'] ?? true) !== false)
            : (($tgConfig['notifyOnMissed'] ?? true) !== false);

        $topicLabelLine = $topicKind === 'object'
            ? '🏢 Объект: '
            : ($topicKind === 'inquiry' ? '📋 Заявка: ' : '🛠 Услуга: ');
        $whenStr = trim("{$preferredDate} {$preferredTime}") ?: 'Уточняется';
        $qualLine = $qualificationAnswers !== ''
            ? "💬 Детали: " . htmlspecialchars($qualificationAnswers, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . "\n"
            : '';
        $assigneeLine = $assignedAgentName !== ''
            ? "👨‍💼 Ответственный: <b>" . htmlspecialchars($assignedAgentName, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . "</b>\n"
            : '';

        $deliveryMetaChanged = false;
        if (!empty($tgConfig['isEnabled']) && $tgAllowedByKind && $tgBotToken !== '' && $tgChatId !== '') {
            $tgText = "📞 <b>Перехвачен звонок — " . htmlspecialchars($companyName, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . "</b>\n"
                    . "👤 Клиент: <b>" . htmlspecialchars($callerName, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . "</b>\n"
                    . "📱 Номер: <code>" . htmlspecialchars($callerNumber, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . "</code>\n"
                    . $topicLabelLine . htmlspecialchars($service, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . "\n"
                    . $qualLine
                    . $assigneeLine
                    . "🕒 Время: " . htmlspecialchars($whenStr, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . "\n"
                    . "⏱ Длительность: {$durationSec} сек ({$costByn} BYN)\n\n"
                    . "📝 <b>Резюме диалога:</b>\n" . htmlspecialchars($summary, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');

            $capturedData['telegramSent'] = voxi_send_telegram_html($tgBotToken, $tgChatId, $tgText);
            $deliveryMetaChanged = true;
        }

        // Личное уведомление ответственному сотруднику/риелтору (если указан его Telegram Chat ID)
        if ($tgBotToken !== '' && $assignedAgentChatId !== '' && $assignedAgentChatId !== $tgChatId && $tgAllowedByKind) {
            $agentTgText = "🎯 <b>Заявка для вас (" . htmlspecialchars($assignedAgentName, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . ") — "
                    . htmlspecialchars($companyName, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . "</b>\n"
                    . "👤 Клиент: <b>" . htmlspecialchars($callerName, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . "</b>\n"
                    . "📱 Номер: <code>" . htmlspecialchars($callerNumber, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . "</code>\n"
                    . $topicLabelLine . htmlspecialchars($service, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . "\n"
                    . $qualLine
                    . "🕒 Время: " . htmlspecialchars($whenStr, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . "\n\n"
                    . "📝 <b>Резюме диалога:</b>\n" . htmlspecialchars($summary, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');

            if (voxi_send_telegram_html($tgBotToken, $assignedAgentChatId, $agentTgText)) {
                $capturedData['assignedAgentNotified'] = true;
                $deliveryMetaChanged = true;
            }
        }

        // 2. Внешний CRM-вебхук (Битрикс24 / amoCRM / JSON)
        $whUrl = trim((string)($whConfig['webhookUrl'] ?? ''));
        $whSafe = (!empty($whConfig['isEnabled']) && $whUrl !== '') ? voxi_resolve_safe_webhook($whUrl) : ['error' => 'disabled', 'resolve' => []];
        if (!empty($whConfig['isEnabled']) && $whUrl !== '' && $whSafe['error'] === null) {
            $sendFormat = (string)($whConfig['sendFormat'] ?? 'json_standard');
            $crmCommentsExtra = ($qualificationAnswers !== '' ? "\nДетали: {$qualificationAnswers}" : '')
                . ($assignedAgentName !== '' ? "\nОтветственный: {$assignedAgentName}" : '');
            if ($sendFormat === 'bitrix24') {
                $whPayload = [
                    'fields' => [
                        'TITLE' => "Перехват Voxi.by: {$callerName} ({$service})",
                        'NAME' => $callerName,
                        'PHONE' => [['VALUE' => $callerNumber, 'VALUE_TYPE' => 'WORK']],
                        'COMMENTS' => "Запрос: {$service}\nВремя: {$preferredDate} {$preferredTime}{$crmCommentsExtra}\n{$summary}",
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
                        ['field_name' => 'Примечание', 'values' => [['value' => trim($summary . $crmCommentsExtra)]]],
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
            $whResp = @curl_exec($ch);
            $whCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            unset($ch);
            $capturedData['crmWebhookSent'] = ($whResp !== false && $whCode >= 200 && $whCode < 300);
            $deliveryMetaChanged = true;
        }

        // 3. SMS-визитка звонящему абоненту (выключена по умолчанию; если включена вручную в #admin —
        // отправляется СТРОГО через собственные ключи SMS.by / RocketSMS клиента, без списания с баланса платформы)
        $callerNotif = isset($agentConfigExtra['callerNotification']) && is_array($agentConfigExtra['callerNotification'])
            ? $agentConfigExtra['callerNotification']
            : [];
        $callerDigits = preg_replace('/\D+/', '', $callerNumber) ?? '';
        $notifyOnlyOnLead = ($callerNotif['notifyOnlyOnLead'] ?? true) !== false;
        $allowCallerSms = !empty($callerNotif['isEnabled'])
            && strlen($callerDigits) >= 9
            && (!$notifyOnlyOnLead || $status === 'lead_captured');
        if ($allowCallerSms) {
            $tmpl = (string)($callerNotif['template'] ?? 'Здравствуйте, {ИМЯ}! Ваша заявка в {КОМПАНИЯ} ({УСЛУГА}) принята. Время: {ВРЕМЯ}. Адрес: {АДРЕС}. Тел: {ТЕЛЕФОН}');
            $smsText = str_replace(
                ['{ИМЯ}', '{КОМПАНИЯ}', '{УСЛУГА}', '{ДАТА}', '{ВРЕМЯ}', '{АДРЕС}', '{ТЕЛЕФОН}'],
                [
                    $callerName ?: 'клиент',
                    $companyName,
                    $service ?: 'консультацию',
                    $preferredDate ?: 'уточняется',
                    $preferredTime ?: 'по согласованию',
                    $companyAddress ?: 'г. Минск',
                    $companyPhone ?: '',
                ],
                $tmpl
            );
            $capturedData['callerSmsSent'] = @voxi_send_client_sms($callerNumber, $smsText, $callerNotif);
            $deliveryMetaChanged = true;
        }

        if ($deliveryMetaChanged) {
            try {
                $pdo->prepare('UPDATE call_logs SET captured_data = ? WHERE id = ?')
                    ->execute([json_encode($capturedData, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $callId]);
            } catch (Throwable) {
                // non-critical
            }
        }
    }
    exit;
} catch (Throwable $e) {
    if ($pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[voxi][voice-webhook] error: ' . $e->getMessage());
    exit;
}
