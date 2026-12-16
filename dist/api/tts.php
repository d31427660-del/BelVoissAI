<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
voxi_csrf_guard(true);

$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
if ($method !== 'GET' && $method !== 'POST') {
    header('Allow: GET, POST');
    http_response_code(405);
    exit('Method Not Allowed');
}

$body = $method === 'POST' ? voxi_read_json_body() : [];
$isAdmin = voxi_verify_admin_request($VOXI_CONFIG, $body, false);

if (!$isAdmin) {
    // Защита квоты Yandex SpeechKit: не более 20 запросов в минуту на IP и общий часовой лимит
    voxi_enforce_rate_limit('tts', 20, 60);
    voxi_enforce_global_rate_limit('yandex_tts_hourly', 500, 3600);
}

$rawText = trim((string)($_GET['text'] ?? $body['text'] ?? ''));
$voiceParam = strtolower(trim((string)($_GET['voice'] ?? $body['voice'] ?? 'anna')));

if ($rawText === '') {
    http_response_code(400);
    exit('Missing text parameter');
}

$cleanText = preg_replace('/\bBYN\b/iu', 'рублей', $rawText) ?? $rawText;
$cleanText = str_replace(['"', '«', '»', '&', '<', '>'], ' ', $cleanText);
$cleanText = trim(preg_replace('/\s+/u', ' ', $cleanText) ?? $cleanText);
$cleanText = mb_substr($cleanText, 0, $isAdmin ? 600 : 320);

// Ровно 2 реальных голоса телефонии Yandex LiveTTS (женский Марина / мужской Кирилл)
// Для совместимости со SpeechKit TTS v1 используется marina (жен.) и ermil (муж.)
$normalizedVoice = ($voiceParam === 'maxim' || $voiceParam === 'kirill') ? 'maxim' : 'anna';
$voiceMapYandex = [
    'anna' => ['voice' => 'marina'],
    'maxim' => ['voice' => 'ermil', 'emotion' => 'good'],
];

$yandexApiKey = trim((string)($VOXI_CONFIG['yandex_api_key'] ?? ''));
$yandexIamToken = trim((string)($VOXI_CONFIG['yandex_iam_token'] ?? ''));
$yandexFolderId = trim((string)($VOXI_CONFIG['yandex_folder_id'] ?? ''));
$authHeader = $yandexApiKey !== '' ? "Api-Key {$yandexApiKey}" : "Bearer {$yandexIamToken}";
$cbHash = substr(hash('sha256', "{$yandexFolderId}|{$authHeader}"), 0, 12);
$cbFile = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . "voxi_yc_tts_cb_{$cbHash}.txt";
$ycCircuitBroken = is_file($cbFile) && time() < (int)@file_get_contents($cbFile);

$rawSpeed = (float)($_GET['speed'] ?? $body['speed'] ?? 1.05);
$safeSpeed = number_format(max(0.7, min(1.3, $rawSpeed > 0 ? $rawSpeed : 1.05)), 2, '.', '');

// 1. Primary: Yandex SpeechKit TTS v1
if (!$ycCircuitBroken && ($yandexApiKey !== '' || ($yandexIamToken !== '' && $yandexFolderId !== ''))) {
    $profile = $voiceMapYandex[$normalizedVoice] ?? $voiceMapYandex['anna'];
    $params = [
        'text' => $cleanText,
        'lang' => 'ru-RU',
        'voice' => $profile['voice'],
        'speed' => $safeSpeed,
        'format' => 'mp3',
    ];
    if (!empty($profile['emotion'])) {
        $params['emotion'] = $profile['emotion'];
    }
    if ($yandexApiKey === '' && $yandexFolderId !== '') {
        $params['folderId'] = $yandexFolderId;
    }

    $ch = curl_init('https://tts.api.cloud.yandex.net/speech/v1/tts:synthesize');
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4,
        CURLOPT_CONNECTTIMEOUT_MS => 2500,
        CURLOPT_TIMEOUT_MS => 4500,
        CURLOPT_HTTPHEADER => [
            "Authorization: {$authHeader}",
            'Content-Type: application/x-www-form-urlencoded',
        ],
        CURLOPT_POSTFIELDS => http_build_query($params),
    ]);

    $audioBytes = curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    unset($ch);

    if (is_string($audioBytes) && $audioBytes !== '' && $httpCode >= 200 && $httpCode < 300) {
        http_response_code(200);
        header('Content-Type: audio/mpeg');
        header('Cache-Control: public, max-age=86400');
        header('X-TTS-Provider: yandex-speechkit');
        header('Content-Length: ' . strlen($audioBytes));
        echo $audioBytes;
        exit;
    }

    if ($httpCode === 401 || $httpCode === 403) {
        @file_put_contents($cbFile, (string)(time() + 15));
    }
}

// 2. Fallback: Neural TTS relay (если Yandex ключ ещё не прописан на хостинге)
$fallbackUrl = trim((string)($VOXI_CONFIG['fallback_tts_url'] ?? ''));
$fallbackSafe = $fallbackUrl !== '' ? voxi_resolve_safe_webhook($fallbackUrl) : ['error' => 'empty', 'resolve' => []];
if ($fallbackUrl !== '' && $fallbackSafe['error'] === null) {
    $target = $fallbackUrl
        . '?voice=' . rawurlencode($voiceParam)
        . '&text=' . rawurlencode($cleanText);

    $ch = curl_init($target);
    $fbOpts = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
        CURLOPT_CONNECTTIMEOUT_MS => 1200,
        CURLOPT_TIMEOUT_MS => 2300,
    ];
    if (!empty($fallbackSafe['resolve'])) {
        $fbOpts[CURLOPT_RESOLVE] = $fallbackSafe['resolve'];
    }
    curl_setopt_array($ch, $fbOpts);
    $audioBytes = curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    unset($ch);

    if (is_string($audioBytes) && $audioBytes !== '' && $httpCode >= 200 && $httpCode < 300) {
        http_response_code(200);
        header('Content-Type: audio/mpeg');
        header('Cache-Control: public, max-age=3600');
        header('X-TTS-Provider: neural-fallback');
        header('Content-Length: ' . strlen($audioBytes));
        echo $audioBytes;
        exit;
    }
}

http_response_code(503);
exit('TTS synthesis unavailable');
