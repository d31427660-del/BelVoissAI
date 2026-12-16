# Аудиторский отчёт проекта Voxi.by

**Дата аудита:** 16 декабря 2026 г.  
**Охват:** ~31 500 строк кода (`src/`, `public/api/`, `voximplant/`, `database/`, `scripts/`, конфиги сборки и деплоя).  
**Цель аудита:** подготовка к боевому запуску и первым платящим B2B-клиентам в Республике Беларусь, продуктовый аудит воронки и тарифов, выявление блокеров, уязвимостей, противоречий и мёртвого кода.

---

## Executive Summary (Главные выводы)

**Сильная сторона проекта:** в Voxi.by уже заложена добротная инженерная база под рынок РБ:
- Посекундный биллинг и идемпотентность платежей bePaid/ЕРИП через `SELECT ... FOR UPDATE` и `external_uid` ([bepaid-webhook.php](file:///Users/jmaxess/Desktop/telerobot/public/api/bepaid-webhook.php)).
- Довызовный фильтр `0 BYN` до снятия трубки в сценарии Voximplant + Yandex Realtime API ([voxi-realtime-router.js](file:///Users/jmaxess/Desktop/telerobot/voximplant/voxi-realtime-router.js)).
- `HttpOnly`-сессии, SSRF-защита исходящих вебхуков с DNS-пиннингом `CURLOPT_RESOLVE` ([bootstrap.php](file:///Users/jmaxess/Desktop/telerobot/public/api/bootstrap.php)), SSG-пререндер 10 нишевых SEO-страниц ([prerender.mjs](file:///Users/jmaxess/Desktop/telerobot/scripts/prerender.mjs)).

**Главный диагноз:** проект пережил пивот от *Self-Serve конструктора с пакетами минут* к *Managed B2B-сервису «запуск под ключ» с постоплатой*. Из-за этого в кодовой базе одновременно живут два поколения архитектуры: остались открытые неавторизованные прокси к платным API, утечка секретов в клиентский эндпоинт `?action=me`, жёсткий хардкод лимита `100 BYN` в PHP-биллинге (ломающий заложенную в БД гибкость), расхождения по Закону РБ № 99-З и более 20 файлов мёртвого кода.

### Зафиксированная целевая модель (по итогам интервью `/grill-me`)
1. **Операционная модель — строго Managed B2B («под ключ»):** инженер настраивает SIP, модули и промпты в `#admin`. Клиенту в `/dashboard` нужны заявки/звонки, пауза линии в 1 клик, оплата счетов/акты и безопасные быстрые мелочи (смена акции или временного графика без риска сломать системный промпт).
2. **Zero Audio Storage (99-З):** аудиозаписи звонков не ведутся и не хранятся (только текстовая стенограмма и резюме ИИ на 90 дней). Все обещания «аудиозаписей» и фейковый синтетический плеер стенограмм удаляются.
3. **Демо и тестирование:** на лендинге остаётся веб-демо (приведённое к 2 реальным голосам Yandex LiveTTS `Марина` и `Кирилл` + быстрые кнопки без микрофона для Telegram WebView) и добавляется живой телефонный демо-номер `+375`. Из ЛК клиента браузерный симулятор `LiveBotTester` убирается.
4. **Интеграции и Закон РБ № 99-З:** Google Calendar оставляем (с корректировкой `/privacy` под ст. 9 Закона № 99-З как трансграничной передачи по поручению Заказчика), а Google Fonts переносим локально (`self-hosted woff2`), чтобы не слать IP каждого посетителя на серверы США.
5. **Биллинг:** на лендинге остаётся единый тариф `0 BYN/мес + 0.65 BYN/мин без НДС` и базовый потолок `100 BYN` (`80 BYN` предупреждение), но в `#admin` и PHP-биллинге включается возможность вручную менять лимит долга и ставку минуты для крупных клиентов. Хвосты старых пакетов (`pack_300`/`pack_1000`) и аренды номера вычищаются.

---

## Блок 1. ЧТО УПУЩЕНО В ПРОЕКТЕ (Блокеры запуска, продукта и воронки)

### [P0 · Безопасность и расходы] Отсутствие авторизации и обход CSRF на платных API-прокси
- **Обход `voxi_csrf_guard()`:** в [bootstrap.php](file:///Users/jmaxess/Desktop/telerobot/public/api/bootstrap.php#L139-L158) проверка `Origin` / `Referer` выполняется только *если заголовок присутствует* (`if ($source !== '')`). Любой скрипт через `curl -H "X-Requested-With: XMLHttpRequest"` проходит защиту без браузерной сессии.
- **Публичные платные эндпоинты без авторизации:** [chat.php](file:///Users/jmaxess/Desktop/telerobot/public/api/chat.php#L13-L40) (YandexGPT Lite, включая генерацию промптов `mode: 'generate_prompt'`, которая нужна только инженеру в `#admin`) и [tts.php](file:///Users/jmaxess/Desktop/telerobot/public/api/tts.php#L15-L50) (Yandex SpeechKit) открыты анонимно с защитой только по IP-лимиту. Ботнет с разных IP может выжечь квоту и баланс Yandex Cloud.
- **Бесконтрольная отправка SMS за счёт платформы:** в [dispatch-webhook.php](file:///Users/jmaxess/Desktop/telerobot/public/api/dispatch-webhook.php#L37-L103) (`action === 'caller_notification'`) отсутствует rate-limit, и любой авторизованный клиент может не передавать свой `apiKey`, отправляя произвольные SMS на любые номера через глобальный `SMS_BY_TOKEN` / `ROCKETSMS` платформы.
- **IDOR в Google Calendar:** [calendar.php](file:///Users/jmaxess/Desktop/telerobot/public/api/calendar.php#L37-L133) берёт `companyId` (ID календаря) напрямую из запроса клиента и подставляет глобальный `GOOGLE_SERVICE_ACCOUNT_JSON` платформы, что позволяет читать и создавать события в чужом календаре, расшаренном на сервисный аккаунт Voxi.
- **Злоупотребление Telegram-ботом:** [telephony.php](file:///Users/jmaxess/Desktop/telerobot/public/api/telephony.php#L37-L100) (`test_telegram`) позволяет авторизованному клиенту при пустом `botToken` отправлять сообщения от имени официального бота платформы на произвольный `chatId`.

### [P0 · Маркетинг и воронка] Полное отсутствие веб-аналитики и трекинга конверсий
- В [index.html](file:///Users/jmaxess/Desktop/telerobot/index.html) и `src/` не подключены Яндекс.Метрика и события воронки (`submit_lead`, открытие демо, расчёт в калькуляторе ROI, клик по телефону/Telegram).
- При этом [CookieConsentBanner.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/CookieConsentBanner.tsx#L180-L195) уже спрашивает согласие пользователя на «Аналитические cookie», которые фактически ничем не используются. Без трекинга невозможно оценивать окупаемость рекламы в РБ.

### [P0 · Конверсия лендинга] Отсутствие живого телефонного демо-номера `+375`
- На лендинге ([Hero.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/landing/Hero.tsx)) есть только кнопка браузерного демо с микрофоном. Владельцы СТО, клиник и автошкол в РБ хотят позвонить с обычного мобильного телефона на реальный белорусский номер `+375...` (с автосбросом через 60–90 сек и антиспамом), чтобы вживую услышать задержку ~1 сек, качество речи и перебивание (barge-in) в реальной телефонной линии.

### [P1 · Эксплуатация и биллинг] Недокументированный контур SMS-уведомлений РБ
- Автоматические SMS о достижении порога `80 BYN` и паузе на `100 BYN` со ссылкой оплаты в 1 клик ([billing_helpers.php](file:///Users/jmaxess/Desktop/telerobot/public/api/billing_helpers.php#L278-L325)) вызывают `voxi_send_sms()` ([bootstrap.php](file:///Users/jmaxess/Desktop/telerobot/public/api/bootstrap.php#L936-L995)), которая ожидает `SMS_BY_TOKEN` или `ROCKETSMS_USERNAME` / `ROCKETSMS_PASSWORD`.
- Эти переменные **отсутствуют** в [.env.example](file:///Users/jmaxess/Desktop/telerobot/.env.example), [config.php](file:///Users/jmaxess/Desktop/telerobot/public/api/config.php) и [README.md](file:///Users/jmaxess/Desktop/telerobot/README.md) — без них SMS тихо пишутся в `error_log` и не доходят до руководителя. Дополнительно у белорусских SMS-агрегаторов требуется заранее согласовать альфа-имя отправителя (2–3 недели).

### [P1 · Продукт ЛК] Нет безопасного мини-блока «Оперативное объявление / график» для клиента
- В [SimpleOverviewTab.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/SimpleOverviewTab.tsx#L400-L471) профиль бота полностью read-only. Клиенту не хватает изолированной формы из 2–3 безопасных полей (*«Акция / объявление на сегодня»*, *«Временный график работы на праздники»*, *«Номер дежурного для перевода»*), которые сохраняются отдельным эндпоинтом и подставляются в хвост системного промпта в [voice-webhook.php](file:///Users/jmaxess/Desktop/telerobot/public/api/voice-webhook.php#L444) без права менять базовый промпт.

### [P1 · Надёжность телефонии] Нет фонового мониторинга SIP-регистраций ВАТС в Voximplant
- В [telephony.php](file:///Users/jmaxess/Desktop/telerobot/public/api/telephony.php#L352) `sip_status = 'connected'` записывается один раз при настройке. Если клиент сменил пароль внутреннего номера в АТС А1/МТС или ВАТС потеряла регистрацию, платформа об этом не узнает — ни [cron-billing.php](file:///Users/jmaxess/Desktop/telerobot/public/api/cron-billing.php), ни `#admin` не опрашивают `GetSipRegistrations` и не шлют алерт инженеру в Telegram.

### [P1 · Бухгалтерия B2B РБ] Нехватка полных реквизитов Заказчика для счетов и Актов № 13
- В таблице `users` ([bootstrap.php](file:///Users/jmaxess/Desktop/telerobot/public/api/bootstrap.php#L398-L422)) и форме создания клиента в [AdminPanel.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminPanel.tsx#L141-L160) есть только `company_name` и `unp`. Для выставления безналичных счетов и формирования односторонних Актов по постановлению Минфина РБ № 13 ([BillingTab.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/BillingTab.tsx#L153-L160)) бухгалтерии ООО требуются также юридический адрес, расчётный счёт (IBAN), БИК банка и ФИО/основание подписанта.

### [P2 · Масштабирование ЛК] Жёсткий `LIMIT 50` в журнале звонков без пагинации
- В [db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php#L76) всегда загружаются только последние 50 записей `call_logs`. Для активного медцентра или шиномонтажа в сезон 50 звонков — это 1–2 дня работы; старые заявки за месяц выпадают из интерфейса и CSV-экспорта.

---

## Блок 2. ЧТО ТРЕБУЕТ ДОРАБОТКИ (Баги, уязвимости, противоречия)

### [P0 · Утечка секретов] `GET /api/db?action=me` отдаёт пароли и API-ключи в браузер клиента
- В [db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php#L19-L72) и [db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php#L293-L300) функция `voxi_load_workspace_bundle()` отдаёт клиенту в браузер сырые `assistants.config_json` и `integrations.*_json`.
- В результате через DevTools клиент видит свой открытый `sipPassword` от ВАТС, `yclientsPartnerToken`, `googleOAuthToken`, `webhookSettings.secretKey`, `telegramSettings.botToken`, `callerNotification.apiKey` и внутренний `systemPrompt`. Для `?action=me` эти поля нужно вырезать/маскировать на сервере, оставляя полный вывод только для `admin_get_client_workspace`.

### [P0 · Биллинг B2B] Жёсткий хардкод `0.65 BYN` и `100 BYN` ломает гибкость для крупных клиентов
- В [billing_helpers.php](file:///Users/jmaxess/Desktop/telerobot/public/api/billing_helpers.php#L178-L256), [db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php#L925-L943) (`admin_update_client_billing`) и `voxi_format_user_session()` ([bootstrap.php](file:///Users/jmaxess/Desktop/telerobot/public/api/bootstrap.php#L753)) используются жёсткие константы `VOXI_FIXED_RATE_PER_MINUTE` и `VOXI_FIXED_CREDIT_LIMIT_BYN`, которые при каждом звонке **перезаписывают** значения `users.rate_per_minute` и `users.credit_limit_byn` в БД обратно на `0.65` и `100.00`.
- **Что доработать:**
  - Читать ставку и лимит из строки `users` (используя `0.65` и `100.00` как значения по умолчанию).
  - Порог мягкого SMS-предупреждения считать как 80% от индивидуального `credit_limit_byn`.
  - Добавить управление лимитом и ставкой в `#admin`.
  - Во фронтенде ЛК ([DashboardLayout.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/DashboardLayout.tsx#L189), [SimpleOverviewTab.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/SimpleOverviewTab.tsx#L83), [BillingTab.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/BillingTab.tsx#L17-L18)) брать значения из `user.billing.creditLimitByn` и `user.ratePerMinute` вместо зашитых `100` и `0.65`.

### [P0 · Закон РБ № 99-З] Устранение противоречий с Google Fonts и Google Calendar
- **Google Fonts:** в [index.html](file:///Users/jmaxess/Desktop/telerobot/index.html#L37-L42) и [.htaccess](file:///Users/jmaxess/Desktop/telerobot/.htaccess#L42) шрифты `Inter`, `Manrope`, `JetBrains Mono` загружаются с серверов Google США при открытии страницы (до согласия на cookie). Необходимо скачать их в `public/fonts/*.woff2`, подключить локально через `@font-face` и убрать `fonts.googleapis.com` / `fonts.gstatic.com` из CSP.
- **Google Calendar и `/privacy`:** в [Footer.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/Footer.tsx#L34-L35) и FAQ в [index.html](file:///Users/jmaxess/Desktop/telerobot/index.html#L131) заявлено *«Серверы США не используются»*, что противоречит работе [calendar_helpers.php](file:///Users/jmaxess/Desktop/telerobot/public/api/calendar_helpers.php). Формулировку нужно уточнить по ст. 9 Закона № 99-З: базовое хранение БД (РБ, `hoster.by`) и потоковая обработка речи (РФ/ЕАЭС: `Voximplant.ru`, `Yandex Cloud`) выполняются без серверов США; трансграничная передача данных записи в Google Calendar происходит только в случае, если сам Заказчик (Оператор ПДн) выбрал и подключил эту интеграцию.

### [P0 · Честность UX] Удаление обещаний «аудиозаписей» и фейкового плеера озвучки стенограмм
- В [telegram-webhook.php](file:///Users/jmaxess/Desktop/telerobot/public/api/telegram-webhook.php#L220) бот обещает присылать *«аудиозаписи звонков прямо в ваш Telegram»*, хотя аудио не пишется.
- В [SimpleOverviewTab.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/SimpleOverviewTab.tsx#L114-L142) и [LeadsTab.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/LeadsTab.tsx#L154) кнопка Play (`▶`) зачитывает текст стенограммы двумя синтетическими голосами роботов. Для B2B-руководителя это выглядит как имитация записи. Нужно заменить кнопку `▶` на раскрытие текстовой стенограммы («Читать диалог») и явно подавать отсутствие аудиофайлов как плюс конфиденциальности по 99-З.

### [P1 · Веб-демо на лендинге] Синхронизация голосов с телефонией и работа в Telegram WebView
- В реальной телефонии ([voice-webhook.php](file:///Users/jmaxess/Desktop/telerobot/public/api/voice-webhook.php#L384)) используются только **2 голоса Yandex LiveTTS:** `marina` и `kirill`.
- На лендинге ([VoiceTestModal.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/VoiceTestModal.tsx), [tts.php](file:///Users/jmaxess/Desktop/telerobot/public/api/tts.php#L31-L36), [manifest.json](file:///Users/jmaxess/Desktop/telerobot/public/voices/manifest.json)) сейчас 4 голоса (`anna`→`alena`, `dmitry`→`filipp`, `polina`→`marina`, `maxim`→`ermil`). Нужно привести веб-демо строго к 2 реальным голосам (`Марина` и `Кирилл`), обновить семплы и сделать быстрые кнопки-реплики основным сценарием для мобильных браузеров Telegram/Instagram, где распознавание речи браузера (`webkitSpeechRecognition`) нестабильно.

### [P1 · Телефония Voximplant] `callerid` при SIP-переводе и род в `endCallMessage`
- В [voxi-realtime-router.js](file:///Users/jmaxess/Desktop/telerobot/voximplant/voxi-realtime-router.js#L268-L271) при переводе на внешний `+375...` номер передаётся `callerid: callerNumber` (номер звонящего абонента). Белорусские операторы ВАТС (А1, МТС, Белтелеком) в большинстве случаев блокируют исходящий SIP-вызов с чужим А-номером (`403 Forbidden`, антиспуфинг). Для внешних номеров нужно подставлять `sip_caller_id` линии клиента, а номер звонящего передавать в Telegram-карточке.
- В [voice-webhook.php](file:///Users/jmaxess/Desktop/telerobot/public/api/voice-webhook.php#L443) `endCallMessage` жёстко написано в женском роде (*«Я передала ваш контакт...»*) — нужно учитывать мужской голос (`Я передал...`).

### [P1 · Экономия SMS] Переход на короткие ссылки оплаты `/pay/<id>/<token>`
- В [.htaccess](file:///Users/jmaxess/Desktop/telerobot/.htaccess#L83) уже настроена маршрутизация коротких ссылок `/pay/<id>/<token>`, но `voxi_build_one_click_pay_url()` в [billing_helpers.php](file:///Users/jmaxess/Desktop/telerobot/public/api/billing_helpers.php#L96-L101) по-прежнему генерирует длинный URL `/api/pay?i=...&t=...`, увеличивая число платных сегментов в кириллических SMS.

### [P2 · Гигиена бэкенда] Приватное хранилище временных файлов и рефакторинг монолитов
- Файлы rate-limit (`voxi_rl_*.json`), маркеры схемы и список отозванных токенов админа (`voxi_admin_revoked_tokens.json`) лежат в общем `/tmp` (`sys_get_temp_dir()` в [bootstrap.php](file:///Users/jmaxess/Desktop/telerobot/public/api/bootstrap.php#L314)). На shared-хостинге их надёжнее перенести в приватную директорию или таблицу MySQL.
- Крупные монолиты [AdminPanel.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminPanel.tsx) (2 953 строки) и [db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php) (2 255 строк) стоит поэтапно разбить на модули, а [README.md](file:///Users/jmaxess/Desktop/telerobot/README.md) и [ispmanager_mysql_schema.sql](file:///Users/jmaxess/Desktop/telerobot/database/ispmanager_mysql_schema.sql) — актуализировать.

---

## Блок 3. ЧТО ВОВСЕ НЕ НУЖНО (Мёртвый код, хвосты старых версий и лишние зависимости)

### 1. Браузерный симулятор в ЛК клиента и клиентская инжекция звонков
- [LiveBotTester.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/LiveBotTester.tsx) (757 строк) — убрать из [DashboardLayout.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/DashboardLayout.tsx).
- Эндпоинт `POST /api/db?action=record_call` ([db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php#L2089-L2177)), `ispRecordCall` в [ispDbClient.ts](file:///Users/jmaxess/Desktop/telerobot/src/lib/ispDbClient.ts) и браузерный `fetch('/api/dispatch-webhook')` в [App.tsx](file:///Users/jmaxess/Desktop/telerobot/src/App.tsx#L476-L522) (реальные звонки и CRM-вебхуки полностью обрабатывает серверный [voice-webhook.php](file:///Users/jmaxess/Desktop/telerobot/public/api/voice-webhook.php)).

### 2. Хвосты Self-Serve модели, предоплатных пакетов и аренды номеров
- Неиспользуемые пропсы `onSaveAgent`, `onSaveSip`, `onSaveTelegram`, `onSaveWebhook`, `onOpenVoiceTest` в [DashboardLayout.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/DashboardLayout.tsx#L19-L36) и мёртвые обработчики в [App.tsx](file:///Users/jmaxess/Desktop/telerobot/src/App.tsx#L726-L772) (сервер отклоняет их с `403`).
- Устаревшие действия в [db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php): `?action=signup` (строка 1681), `?action=save_agent` (строка 1914), `?action=save_integrations` (строка 2011), `?action=update_number_rental_mode` (строка 2180) + `ispUpdateNumberRentalMode` в [ispDbClient.ts](file:///Users/jmaxess/Desktop/telerobot/src/lib/ispDbClient.ts).
- Остатки пакетов минут: `pendingPackageId` (`'pack_300' | 'pack_1000'`) в [App.tsx](file:///Users/jmaxess/Desktop/telerobot/src/App.tsx#L201), ветка пакетного `topup` в [bepaid-webhook.php](file:///Users/jmaxess/Desktop/telerobot/public/api/bepaid-webhook.php#L221-L230), лишний параметр `minutes` в [robots.txt](file:///Users/jmaxess/Desktop/telerobot/public/robots.txt#L12).
- Лишние голоса `dmitry` и `polina` и более половины файлов в `public/voices/` (оставить только семплы 2 реальных голосов).

### 3. Фейковый TTS-плеер и клиентские дубликаты серверных сервисов
- Логика `handlePlayAudio` в [SimpleOverviewTab.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/SimpleOverviewTab.tsx#L114-L142) и [LeadsTab.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/LeadsTab.tsx#L154), колонка `audio_url` в `call_logs`.
- [calendarSlotService.ts](file:///Users/jmaxess/Desktop/telerobot/src/lib/calendarSlotService.ts) (216 строк — не импортируется в `src/`, только в тестовом скрипте) и [callerNotificationService.ts](file:///Users/jmaxess/Desktop/telerobot/src/lib/callerNotificationService.ts) (156 строк — отправка SMS должна выполняться только на сервере).

### 4. Неиспользуемые UI- и Motion-компоненты (~20 файлов мёртвого кода)
- **Вся папка `src/components/ui/` (8 файлов, 0 импортов в `src/`):** `accordion.tsx`, `badge.tsx`, `button.tsx`, `card.tsx`, `dialog.tsx`, `input.tsx`, `separator.tsx`, `tabs.tsx`, а также [components.json](file:///Users/jmaxess/Desktop/telerobot/components.json).
- **10 неиспользуемых файлов в `src/components/motion/`:** `MagneticButton.tsx`, `MarkerText.tsx`, `MorphIsland.tsx`, `NotificationStack.tsx`, `ReadAlong.tsx`, `RollLink.tsx`, `StepProgress.tsx`, `StorageMeter.tsx`, `VoiceInputButton.tsx`, `WordRoll.tsx` (и их реэкспорты в [motion/index.ts](file:///Users/jmaxess/Desktop/telerobot/src/components/motion/index.ts)).
- [BeforeAfterComparison.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/landing/BeforeAfterComparison.tsx) (257 строк) и [GuideModal.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/GuideModal.tsx) (191 строка) — нигде не подключены.

### 5. Лишние зависимости и сборочный мусор
- Удалить из `dependencies` в [package.json](file:///Users/jmaxess/Desktop/telerobot/package.json#L18-L29): `@radix-ui/react-accordion`, `@radix-ui/react-dialog`, `@radix-ui/react-slot`, `@radix-ui/react-tabs`, `class-variance-authority` (используются только в мёртвой `src/components/ui/`), а также `lucide-react` (заменив единственную иконку `ChevronDown` в [FaqAndPilotCta.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/landing/FaqAndPilotCta.tsx#L7) на `AltArrowDownIcon` из `@solar-icons/react`).
- Перенести `msedge-tts` из `dependencies` в `devDependencies` (или удалить после перехода на эталонные семплы Yandex LiveTTS).
- Вынести ~1 100 строк dev-моков API из [vite.config.ts](file:///Users/jmaxess/Desktop/telerobot/vite.config.ts) (1 195 строк / 51 КБ) в отдельный dev-модуль.
- Удалить `voxi-ispmanager.zip` (5.9 МБ) и `.DS_Store` из рабочего дерева.

---

## Блок 4. Пошаговый чек-лист подготовки к боевому запуску

- [ ] **Этап 1 (P0 · Перед запуском рекламы, 1–2 дня):**
  1. Убрать секретные поля (`sipPassword`, токены, `systemPrompt`) из ответа `GET /api/db?action=me`.
  2. Усилить `voxi_csrf_guard()` (не пропускать мутирующие запросы без `Origin`/`Referer` с браузерной сессией), закрыть авторизацией `/api/chat` (`generate_prompt` — только `#admin`), добавить rate-limit и запрет дефолтного токена платформы в `caller_notification`, исправить IDOR в `calendar.php` и `test_telegram` в `telephony.php`.
  3. Перевести PHP-биллинг и `#admin` на индивидуальные `credit_limit_byn` и `rate_per_minute` из таблицы `users` (по умолчанию `100 BYN` и `0.65 BYN/мин`).
  4. Локализовать шрифты (`public/fonts/*.woff2`) и обновить текст `/privacy` под ст. 9 Закона № 99-З для Google Calendar.
  5. Убрать упоминания «аудиозаписей» из Telegram-бота/документации и заменить кнопку `▶` в ЛК на просмотр текстовой стенограммы.
  6. Подключить Яндекс.Метрику (с учётом согласия на аналитические cookie) и цели воронки.

- [ ] **Этап 2 (P1 · Конверсия и надёжность первых клиентов, 2–3 дня):**
  1. Вывести на лендинг живой демо-номер `+375...` (с лимитом длительности и антиспамом) + привести веб-демо к 2 реальным голосам (`Марина`, `Кирилл`) и кнопкам без микрофона.
  2. Зарегистрировать альфа-имя в SMS.by / RocketSMS, прописать ключи в `.env.example` / `config.php`, переключить `voxi_build_one_click_pay_url()` на короткий URL `/pay/<id>/<token>`.
  3. Исправить `callerid` при внешнем SIP-переводе в `voxi-realtime-router.js` и род в `endCallMessage`.
  4. Добавить полные реквизиты Заказчика (юр. адрес, IBAN, БИК, подписант) для Актов № 13 и счетов, а также мини-блок «Оперативное объявление / временный график» в ЛК клиента.

- [ ] **Этап 3 (P2 · Чистка кодовой базы и масштабирование):**
  1. Удалить `LiveBotTester.tsx` из ЛК, `action=record_call`, `signup`, `save_agent`, `save_integrations`, `update_number_rental_mode` и хвосты `pack_300`/`pack_1000`.
  2. Удалить мёртвые папки `src/components/ui/*`, 10 неиспользуемых файлов `src/components/motion/*`, `BeforeAfterComparison.tsx`, `GuideModal.tsx`, `calendarSlotService.ts`, `callerNotificationService.ts` и лишние npm-пакеты (`@radix-ui/*`, `lucide-react`, `class-variance-authority`).
  3. Добавить пагинацию `call_logs` в `db.php`, cron-мониторинг `GetSipRegistrations` в Voximplant, перенести temp-файлы из `/tmp` в приватную папку/БД и разгрузить `vite.config.ts`.
