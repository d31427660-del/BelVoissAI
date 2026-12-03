# Настройка шлюза Voximplant.ru + Yandex Realtime API (Схема 1 — ВАТС клиента)

Весь телефонный трафик всех клиентов Voxi.by обслуживается **одним универсальным сценарием** [voxi-realtime-router.js](file:///Users/jmaxess/Desktop/telerobot/voximplant/voxi-realtime-router.js). Создавать отдельные сценарии или правила под каждого клиента не требуется.

## Шаг 1. Настройка в панели `voximplant.ru` (1 раз при запуске платформы)

1. Создайте приложение в `voximplant.ru` (например, `voxi-by`) и запишите его `Application ID` (`VOXIMPLANT_APPLICATION_ID`).
2. Внутри приложения откройте **Сценарии** -> создайте сценарий `voxi-realtime-router` и вставьте содержимое файла `voximplant/voxi-realtime-router.js`.
3. Откройте **Маршрутизация (Rules)** -> создайте **одно правило** `all_inbound` с маской `.*`, привяжите к нему сценарий `voxi-realtime-router` и запишите его `Rule ID` (`VOXIMPLANT_RULE_ID`).
4. В разделе **Настройки -> Secrets** добавьте 4 секрета:
   - `yandex_api_key` — API-ключ сервисного аккаунта Yandex Cloud (`yc.ai.foundationModels.execute`);
   - `yandex_folder_id` — ID каталога Yandex Cloud;
   - `voxi_webhook_url` — `https://voxi.by/api/voice-webhook`;
   - `voxi_webhook_secret` — длинная случайная строка (совпадает с `VOXI_VOICE_WEBHOOK_SECRET` в `.env` на `hoster.by`).
5. В разделе **Сервисные аккаунты / API-ключи** скопируйте `Account ID` и `API Key` (либо выпустите JSON сервисного ключа) и пропишите их в `.env` на `hoster.by`.

## Шаг 2. Подключение нового B2B-клиента (Схема 1 — через ВАТС)

1. Клиент в личном кабинете своей Виртуальной АТС (**А1**, **МТС**, **Unitalk**, **Битрикс24**) создаёт внутренний SIP-номер (например, `105`) и ставит маршрут входящих звонков на него (при занятости / после 10 сек неответа / в нерабочее время).
2. Вы вводите `SIP-сервер`, `SIP-логин` и `SIP-пароль` этого внутреннего номера в мастер-панели `https://voxi.by/#admin` и нажимаете **«Подключить SIP-линию (Voximplant + Yandex Realtime)»**.
3. Бэкенд `/api/telephony` сам регистрирует SIP-линию в `Voximplant.ru` и привязывает её к правилу `all_inbound`. Все последующие правки прайс-листа и расписания в кабинете клиента применяются на линии мгновенно.
