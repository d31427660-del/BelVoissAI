# Аудиторский отчёт админ-панели (`#admin`) проекта Voxi.by

**Дата аудита:** 16 декабря 2026 г.  
**Охват:** мастер-панель администратора ([AdminPanel.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminPanel.tsx), [AdminOverviewBento.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminOverviewBento.tsx), [adminData.ts](file:///Users/jmaxess/Desktop/telerobot/src/lib/adminData.ts)), переиспользуемые вкладки конфигуратора ([SimpleAgentTab.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/SimpleAgentTab.tsx), [PhoneTab.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/PhoneTab.tsx), [LeadsTab.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/LeadsTab.tsx), [LiveBotTester.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/LiveBotTester.tsx)), клиент БД ([ispDbClient.ts](file:///Users/jmaxess/Desktop/telerobot/src/lib/ispDbClient.ts)), серверные API ([db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php), [telephony.php](file:///Users/jmaxess/Desktop/telerobot/public/api/telephony.php), [voice-webhook.php](file:///Users/jmaxess/Desktop/telerobot/public/api/voice-webhook.php), [dispatch-webhook.php](file:///Users/jmaxess/Desktop/telerobot/public/api/dispatch-webhook.php), [billing_helpers.php](file:///Users/jmaxess/Desktop/telerobot/public/api/billing_helpers.php), [bootstrap.php](file:///Users/jmaxess/Desktop/telerobot/public/api/bootstrap.php)) и схема БД ([ispmanager_mysql_schema.sql](file:///Users/jmaxess/Desktop/telerobot/database/ispmanager_mysql_schema.sql)).  
**Цель аудита:** выявить всё, что упущено для ежедневной работы оператора, требует доработки из-за багов/рассинхронов или является лишним грузом в `#admin`.

---

## Executive Summary (Главные выводы)

**Сильная база `#admin`:** в панели уже реализованы создание клиента «под ключ» из заявки, встроенный модульный конструктор сценария и прайса, диагностика `.env`, закрытие расчётного месяца и генератор HTML/PDF односторонних Актов по постановлению Минфина РБ № 13.

**Ключевые проблемы:** из-за поэтапного наращивания функций вокруг переиспользованных клиентских вкладок в `#admin` возникли конфликтующие сценарии настройки SIP (один из них ставит статус `connected` без реальной регистрации в Voximplant), критический баг расхода SMS-баланса платформы на клиентские визитки, искажение статусов звонков и KPI потолками `LIMIT 50 / 100`, а также нехватка базовых инструментов поддержки и бухгалтерии B2B РБ.

### Зафиксированная целевая модель `#admin` (по итогам интервью `/grill-me`)

1. **Модель доступа — строго один владелец (соло-основатель):** ролевая система (RBAC), отдельные аккаунты инженеров/менеджеров и сложный аудит-лог ролей не нужны; вход остаётся максимально простым по мастер-PIN, но токен сессии переносится из `sessionStorage` в `HttpOnly`-cookie.
2. **Воронка заявок (`lead_requests`) ведётся прямо в `#admin` (без внешней CRM):** выводятся уже собираемые бэкендом UTM-метки, страница входа и параметры демо (`leadContext`), добавляется поле короткой заметки по сделке и удаление спам/тест-заявок, а дублирование списка заявок со «Сводки» убирается.
3. **Единый конфигуратор клиента «под ключ»:** дублирующая быстрая модалка SIP из таблицы клиентов удаляется; настройка и синхронизация SIP с Voximplant объединяются внутри конфигуратора в один поток без потери черновиков между подвкладками (`1..4`). `LiveBotTester` остаётся в `#admin` как быстрая песочница промпта перед реальным прозвоном (с явной пометкой, что он работает через `chat.php` + `tts.php`, а не через `speech-realtime-250923`).
4. **Интеграции и экономика SMS/Viber в РБ:**
   - Системные биллинговые SMS руководителю о счетах и порогах 80/100 BYN (1–2 шт/мес) остаются за счёт платформы.
   - «SMS-визитки звонящим абонентам» (`callerNotification`) работают **строго через собственные ключи SMS.by / RocketSMS самого клиента** (без расхода глобального токена платформы) с кнопкой теста; недоделанный `Viber Business` удаляется.
   - Для CRM-вебхука в UI выводятся выбор формата (`Bitrix24` / `amoCRM` / `JSON`), поле `secretKey` (`X-Voxi-Secret`) и кнопка тестового пинга; клиентский список «Заявки со звонков» убирается из вкладки интеграций.
5. **Полный цикл бухгалтерии B2B РБ в `#admin`:** добавляются печатный **Счёт на безнал (р/с)** и расширенные реквизиты Заказчика (юр. адрес, IBAN, БИК, ФИО/основание подписанта) + IBAN Исполнителя в Акте № 13, кнопка копирования 1-click ссылки оплаты bePaid/ЕРИП, фиксация номера платёжки / частичной суммы при ручной оплате и ручная корректировка/скидка по счёту (списание тестовых минут).
6. **Инструменты ежедневной поддержки и контроля качества:** раскрытие полной стенограммы и статуса доставки лида во вкладке «Мониторинг звонков» (с фильтром по клиенту и пагинацией), живая проверка SIP-регистраций в Voximplant (`GetSipRegistrations`), удаление/архивация тестовых аккаунтов и тест-звонков, а также кнопка **«Открыть ЛК глазами клиента»** без сброса пароля директора.

---

## Раздел 1. ЧТО УПУЩЕНО В АДМИН-ПАНЕЛИ (Недостающие функции и операционные пробелы)

### 1. [P0 · Документооборот B2B РБ] Отсутствие печатного Счёта на безнал (р/с), полных реквизитов Заказчика и копирования 1-click ссылки оплаты
- В таблице счетов ([AdminPanel.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminPanel.tsx#L1848-L1870)) есть только «Акт (HTML/PDF)» постфактум и «Оплачен». Бухгалтерии белорусских ООО для оплаты через клиент-банк необходим **Счёт (счёт-фактура / протокол согласования цены)** с реквизитами Исполнителя.
- В таблице `users` ([ispmanager_mysql_schema.sql](file:///Users/jmaxess/Desktop/telerobot/database/ispmanager_mysql_schema.sql#L15-L39)) и формах создания/редактирования клиента ([AdminPanel.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminPanel.tsx#L2499-L2619)) хранятся только `company_name` и `unp` — отсутствуют юридический адрес, расчётный счёт (IBAN), БИК банка и ФИО/основание подписанта Заказчика.
- Бэкенд уже генерирует 1-click ссылку оплаты счёта без пароля (`voxi_build_one_click_pay_url` в [billing_helpers.php](file:///Users/jmaxess/Desktop/telerobot/public/api/billing_helpers.php#L104-L109)), но `admin_data` ([db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php#L538-L557)) не отдаёт `payUrl`, и в `#admin` нет кнопки скопировать ссылку на оплату ЕРИП/картой для быстрой отправки клиенту в мессенджер.

### 2. [P0 · Контроль качества] Невозможность открыть полную стенограмму и статус доставки лида во вкладке «Мониторинг звонков»
- В `admin_data` ([db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php#L481-L523)) выборка из `call_logs` обрезает сводку до 220 символов (`transcriptSnippet`) и не возвращает массив реплик `transcript`, извлечённые поля `captured_data` и статус доставки карточки в Telegram / CRM / календарь.
- Во вкладке «Мониторинг звонков» ([AdminPanel.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminPanel.tsx#L1945-L2063)) нет раскрытия диалога, фильтра по конкретной компании/дате и перехода к боту клиента. Кнопка `↗` на звонке в [AdminOverviewBento.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminOverviewBento.tsx#L534-L541) просто открывает общий список вкладки `telephony`.

### 3. [P1 · Поддержка клиентов] Нет входа «глазами клиента» (Admin Impersonation) без сброса пароля
- Пароли клиентов захешированы `bcrypt` ([db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php#L1273)). При обращении директора в поддержку единственный способ зайти в его `/dashboard` сейчас — нажать «Сбросить пароль» ([db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php#L1612-L1664)), что меняет пароль клиента и удаляет все его активные сессии (`DELETE FROM user_sessions`).
- Нужен эндпоинт `admin_impersonate_client` и кнопка «Открыть ЛК клиента» в `#admin`, открывающая кабинет компании в новой вкладке по правам администратора без сброса пароля.

### 4. [P1 · Телефония] Нет живой проверки статуса SIP-регистраций в Voximplant (`GetSipRegistrations`)
- В [bootstrap.php](file:///Users/jmaxess/Desktop/telerobot/public/api/bootstrap.php#L1172-L1176) `GetSipRegistrations` упомянут в комментарии к `voxi_voximplant_api_request`, но нигде не вызывается. Поле `sip_status = 'connected'` записывается однократно при настройке и не отражает реального разрыва регистрации на стороне ВАТС А1/МТС/Белтелеком (например, после смены пароля клиентом).

### 5. [P1 · Жизненный цикл и гигиена БД] Нет удаления/архивации тестовых клиентов и очистки тест-звонков
- В `#admin` нет удаления или архивации ошибочно созданных / тестовых аккаунтов и браузерных тест-звонков (`call-live-*`), из-за чего они навсегда остаются в таблице клиентов, счетах и статистике.

### 6. [P1 · Воронка в `#admin`] Потерянный контекст заявок с сайта (`leadContext`) и отсутствие заметок по сделке
- Эндпоинт `submit_lead` ([db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php#L1047-L1056)) уже сохраняет `sourcePage`, `sourceNiche`, `voiceTestNiche`, `voiceTestVoice` и UTM-метки в `lead_context_json`, а `admin_data` ([db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php#L567-L586)) передаёт `leadContext` на фронт. Однако в интерфейсе [AdminOverviewBento.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminOverviewBento.tsx#L226-L256) и [AdminPanel.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminPanel.tsx#L1488-L1558) эти данные нигде не выводятся, нет поля короткой заметки по сделке и нет удаления спам-заявок.

### 7. [P1 · Гибкость биллинга] Нет ручной корректировки счёта и учёта деталей безналичного платежа
- При ручной отметке «Оплачен» ([AdminPanel.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminPanel.tsx#L2415-L2465)) счёт закрывается только на всю сумму без поля для номера платёжного поручения, даты платежа или частичной оплаты; также нет возможности списать/сторнировать тестовые минуты пусконаладки из открытого счёта.

### 8. [P1 · Конфигуратор CRM/SMS] Скрытые в UI возможности бэкенда для Bitrix24 / amoCRM и теста SMS
- Бэкенд [dispatch-webhook.php](file:///Users/jmaxess/Desktop/telerobot/public/api/dispatch-webhook.php#L154-L200) и [voice-webhook.php](file:///Users/jmaxess/Desktop/telerobot/public/api/voice-webhook.php#L814-L854) уже поддерживают форматы `bitrix24`, `amocrm`, `json_standard` и заголовок `X-Voxi-Secret`, но в [LeadsTab.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/LeadsTab.tsx#L278-L285) эти параметры скрыты дефолтами — в UI нет выбора CRM, поля секретного ключа и кнопок «Тест CRM-вебхука» / «Тест SMS».

---

## Раздел 2. ЧТО ТРЕБУЕТ ДОРАБОТКИ (Баги, рассинхроны, уязвимости и UX-ошибки `#admin`)

### 1. [P0 · Критический баг расходов] `voice-webhook.php` игнорирует SMS-ключи клиента из `#admin` и тратит баланс платформы
- В настройках интеграций клиента ([LeadsTab.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/LeadsTab.tsx#L580-L704)) администратор задаёт провайдера и собственные ключи клиента (`callerNotification.provider`, `apiKey`, `apiLogin`).
- На реальном звонке [voice-webhook.php](file:///Users/jmaxess/Desktop/telerobot/public/api/voice-webhook.php#L875-L899) вызывает `voxi_send_sms($callerNumber, $smsText, $senderName)`, которая в [bootstrap.php](file:///Users/jmaxess/Desktop/telerobot/public/api/bootstrap.php#L1000-L1059) **не принимает ключи клиента** и использует только глобальные `SMS_BY_TOKEN` / `ROCKETSMS_*` из `.env` платформы. Это списывает стоимость кириллических SMS-визиток (~0.12–0.18 BYN за вызов) со счёта оператора Voxi вместо аккаунта клиента. Необходимо передавать строго учётные данные клиента и запретить fallback на глобальные ключи платформы как в `voice-webhook.php`, так и в [dispatch-webhook.php](file:///Users/jmaxess/Desktop/telerobot/public/api/dispatch-webhook.php#L43-L68).

### 2. [P0 · Конфликт и потеря данных] Два противоречащих интерфейса SIP и затирание несохранённых правок в конфигураторе
- Быстрая модалка «SIP-линия» (`admin_update_client_sip` в [db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php#L777-L871)) выставляет в БД `sip_status = 'connected'`, **не обращаясь к Voximplant API**, создавая ложный зелёный статус в таблице.
- Вкладка `2. Телефония` ([PhoneTab.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/PhoneTab.tsx#L219-L316)) сохраняет `callerId`, но не обновляет `assignedDid` (из-за чего клиент в сводке [AdminOverviewBento.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminOverviewBento.tsx#L78) продолжает числиться в «Без SIP-линии / DID») и не даёт выбрать оператора (`a1` / `mts` / `beltelecom` / `life`).
- Кнопка в шапке конфигуратора «Подключить SIP-линию (Yandex Realtime)» (`handlePublishVoiceSipLine` в [AdminPanel.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminPanel.tsx#L479-L510)) сохраняет в БД родительский стейт `clientAgent`/`clientSip`, **перезатирая несохранённые изменения** внутри открытой дочерней вкладки. При переключении между шагами `1 → 2 → 3 → 4` вкладки размонтируются без `onDraftChange`, что приводит к потере несохранённого прайса или промпта при переходе в `4. Живой тест диалога`.

### 3. [P0 · Искажение данных в Мониторинге и KPI] Склейка статусов звонков, потолки `LIMIT 50 / 100` и ложный график
- В `admin_data` ([db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php#L493-L500)) `$mappedStatus` по умолчанию равен `'lead_captured'` и меняется только для `forwarded` и `voicemail_detected`. Из-за этого **звонки со статусами `consultation` и `spam` отображаются в `#admin` как «Заявка зафиксирована»**.
- В [AdminOverviewBento.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminOverviewBento.tsx#L69) KPI «Реальные звонки» считается по длине массива `telephonyLogs` с жёстким `LIMIT 50` ([db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php#L488)), а «Выручка платформы» ([AdminPanel.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminPanel.tsx#L901-L903)) — по `transactions` с `LIMIT 100` ([db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php#L447)). Нужны реальные SQL-агрегаты (`COUNT` / `SUM`) и пагинация.
- В [AdminOverviewBento.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminOverviewBento.tsx#L80-L119): при `< 2` расчётных периодах график «Динамика начислений» соединяет линией `<polyline>` 5 разных компаний как временной тренд; а блок «Приближаются к лимиту 100 BYN» проверяет жёсткий порог `>= 80` вместо `>= 0.8 * (client.creditLimitByn || 100)`.

### 4. [P1 · Баги биллинга и Актов] Хардкод `0.65` при оплате, пропуск IBAN в Акте № 13 и рассинхрон паузы при долге
- В `admin_mark_invoice_paid` ([db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php#L931)) и `voxi_close_month_and_check_overdue` ([billing_helpers.php](file:///Users/jmaxess/Desktop/telerobot/public/api/billing_helpers.php#L411)) используется константа `VOXI_FIXED_RATE_PER_MINUTE` (`0.65`) вместо ставки счёта `$inv['rate_per_minute']`.
- В печатном шаблоне Акта № 13 (`buildAdminActHtml` в [AdminPanel.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminPanel.tsx#L788-L825)) пропущены р/с (IBAN `BY88ALFA30132G19399184600000`) и БИК Исполнителя, хотя они есть во вкладке настроек (стр. 2125); сами реквизиты ИП продублированы в трёх местах.
- `admin_toggle_client` ([db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php#L695-L774)) позволяет поставить `assistants.is_active = 1` клиенту со статусом `billing_status = 'suspended'`, но `voice-webhook.php` (стр. 330) всё равно отклонит его звонки до погашения долга или увеличения лимита.

### 5. [P1 · Производительность и безопасность сессии `#admin`] Синхронный биллинг на чтении и токен в `sessionStorage`
- Каждый запрос `admin_data` ([db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php#L356)) безусловно вызывает `voxi_close_month_and_check_overdue($pdo)` без 10-минутного троттлинга и блокировки `FOR UPDATE`, что при закрытии месяца синхронно дергает SMS-шлюзы во время загрузки сводки и может продублировать SMS при параллельном запуске [cron-billing.php](file:///Users/jmaxess/Desktop/telerobot/public/api/cron-billing.php).
- Токен `voxi_admin_token` хранится в `sessionStorage` ([AdminPanel.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminPanel.tsx#L59)) и автоматически добавляется перехватчиком `window.fetch` ([installCsrfHeader.ts](file:///Users/jmaxess/Desktop/telerobot/src/lib/installCsrfHeader.ts#L21-L24)) ко всем запросам на `/api/*`, а список отозванных токенов пишется в общий `/tmp` ([bootstrap.php](file:///Users/jmaxess/Desktop/telerobot/public/api/bootstrap.php#L1254)). Перевод на `HttpOnly`-cookie `voxi_admin_session` сохранит простой вход по PIN и закроет риск кражи токена через XSS.

### 6. [P2 · Архитектура кода и автотест] Монолит `AdminPanel.tsx` (2 991 строка) и устаревший `test_admin_panel.mjs`
- [AdminPanel.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminPanel.tsx) объединяет экран входа, лейаут, 4 вкладки, встроенный конфигуратор и 6 модальных окон в одном файле на 2 991 строку — требуется разбиение на подкомпоненты.
- В [test_admin_panel.mjs](file:///Users/jmaxess/Desktop/telerobot/scripts/test_admin_panel.mjs#L172-L185) мок `admin_create_client` возвращает `userId` вместо `clientId`, из-за чего сценарий создания клиента расходится с реальным контрактом (`AdminPanel.tsx:364`).

---

## Раздел 3. ЧТО ВОВСЕ НЕ НУЖНО В АДМИН-ПАНЕЛИ (Лишний UI, плацебо-настройки и мёртвый код)

1. **Отдельная быстрая модалка «Привязка SIP-линии ВАТС» (`Modal 1` в [AdminPanel.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminPanel.tsx#L2270-L2412)) и эндпоинт `admin_update_client_sip` ([db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php#L777-L871)):** дублирует вкладку телефонии в конфигураторе и ставит фиктивный статус `connected` без Voximplant.
2. **Дублирующий клиентский список «Заявки со звонков» внутри вкладки `3. Интеграции` конфигуратора ([LeadsTab.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/LeadsTab.tsx#L903-L1263)):** в `#admin` под настройками Telegram/YCLIENTS/CRM рендерится вся клиентская таблица заявок с фильтрами и CSV. Нужно вынести настройки интеграций в чистый `ClientIntegrationsForm`.
3. **Дублирование блока «Новые заявки с сайта» на «Сводке» и в «Клиентах»:** на «Сводке» ([AdminOverviewBento.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminOverviewBento.tsx#L208-L259)) достаточно компактной строки в «Требует внимания» со ссылкой на вкладку «Клиенты под ключ».
4. **Неработающий провайдер `Viber Business` в настройках визиток ([LeadsTab.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/LeadsTab.tsx#L601) и [dispatch-webhook.php](file:///Users/jmaxess/Desktop/telerobot/public/api/dispatch-webhook.php#L95-L135)):** не поддержан в `voice-webhook.php` и нерентабелен в РБ из-за абонплаты агрегаторов (~400+ BYN/мес).
5. **Декоративные «плацебо»-настройки в `PhoneTab` (`recordingDisclaimerEnabled`, `disclaimerText`, `numberRentalMode`):** секция «Запись разговоров и Закон РБ № 99-З» в [PhoneTab.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/PhoneTab.tsx#L434-L486) не читается в `voice-webhook.php` (дисклеймер зашит в `firstMessage`, а аудиозапись не ведётся), а `ispUpdateNumberRentalMode` ([PhoneTab.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/dashboard/PhoneTab.tsx#L16)) и проп `numberRentalMode="own_sip"` ([AdminPanel.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminPanel.tsx#L1388)) остались от отменённой аренды номеров.
6. **Мёртвый дублирующий эндпоинт `admin_update_client_billing` ([db.php](file:///Users/jmaxess/Desktop/telerobot/public/api/db.php#L961-L1026)) и `ispAdminUpdateClientBilling` ([ispDbClient.ts](file:///Users/jmaxess/Desktop/telerobot/src/lib/ispDbClient.ts#L708-L727)):** полностью заменён на `admin_update_client_profile` и нигде не вызывается.
7. **Противоречивая карточка «Фиксированные правила биллинга» во вкладке «Настройки платформы» ([AdminPanel.tsx](file:///Users/jmaxess/Desktop/telerobot/src/components/admin/AdminPanel.tsx#L2078-L2104)):** утверждает, что `0.65 BYN/мин` и `100.00 BYN` жёстко фиксированы для всех, хотя в профиле клиента уже работают индивидуальные ставки и лимиты.
8. **Избыточные корпоративные фичи (не строить для соло-основателя):** многопользовательская ролевая модель (RBAC), таблица `admin_users` и сложный аудит-лог действий сотрудников.

---

## Раздел 4. Пошаговый дорожный план доработки `#admin` (P0 → P1 → P2)

### Этап 1 (P0 — Критические баги данных, денег и настройки под ключ)
- [ ] **1.1. Изоляция SMS-визиток:** передать в `voxi_send_sms` ключи `SMS.by` / `RocketSMS` из `callerNotification` клиента, запретить расход глобального токена платформы в `voice-webhook.php` и `dispatch-webhook.php`, удалить `viber_business`.
- [ ] **1.2. Единый конфигуратор SIP без потери черновиков:** удалить модалку `Modal 1` и `admin_update_client_sip`; добавить выбор оператора и `assignedDid` в `PhoneTab.tsx`, сохранять черновики между подвкладками `1..4` и объединить сохранение + синхронизацию с Voximplant в одном потоке.
- [ ] **1.3. Честный «Мониторинг звонков» и SQL-агрегаты:** починить маппинг статусов (`consultation`, `spam`, `lead_captured`, `transferred`, `amd_filtered`), заменить расчёт KPI по `LIMIT 50 / 100` на точные SQL-запросы `COUNT`/`SUM` в `admin_data`, добавить пагинацию, фильтр по клиенту и раскрытие полной стенограммы + статусов доставки лида.
- [ ] **1.4. Полный цикл счетов и Актов РБ:** добавить генерацию печатного **Счёта на безнал (р/с)**, поля реквизитов Заказчика (юр. адрес, IBAN, БИК, подписант), IBAN Исполнителя в Акте № 13, кнопку копирования 1-click ссылки bePaid/ЕРИП и расчёт по `inv['rate_per_minute']` в `admin_mark_invoice_paid`.

### Этап 2 (P1 — Ежедневная эксплуатация, воронка и поддержка клиентов)
- [ ] **2.1. Поддержка и гигиена БД:** добавить кнопку «Открыть ЛК глазами клиента» (`admin_impersonate_client`) без сброса пароля, а также удаление/архивацию тестовых аккаунтов и тест-звонков.
- [ ] **2.2. Воронка заявок в `#admin`:** вывести `leadContext` (UTM, страница, демо-голос), поле короткой заметки по заявке и удаление спама во вкладке «Клиенты», убрав дубль списка со «Сводки».
- [ ] **2.3. Чистая вкладка интеграций:** выделить `ClientIntegrationsForm` (без клиентской таблицы звонков), вывести выбор `Bitrix24` / `amoCRM` / `JSON`, поле `X-Voxi-Secret`, кнопки «Тест CRM-вебхука» и «Тест SMS».
- [ ] **2.4. Живой SIP-мониторинг и гибкая оплата:** подключить опрос `GetSipRegistrations` в Voximplant, добавить ручную корректировку/скидку по счёту и ввод номера платёжного поручения при отметке «Оплачен».
- [ ] **2.5. Безопасность сессии и производительность:** перевести авторизацию `#admin` на `HttpOnly`-cookie и убрать безусловный синхронный вызов `voxi_close_month_and_check_overdue` из `admin_data`.

### Этап 3 (P2 — Чистка мёртвого кода админки и декомпозиция)
- [ ] **3.1. Удаление хвостов:** убрать секцию-плацебо дисклеймера из `PhoneTab.tsx`, мёртвый эндпоинт `admin_update_client_billing` / `ispAdminUpdateClientBilling` и остатки `numberRentalMode`.
- [ ] **3.2. Рефакторинг и тесты:** разбить `AdminPanel.tsx` (2 991 строка) на модульные подкомпоненты, поправить фолбэк графика в `AdminOverviewBento.tsx` и обновить контракт `admin_create_client` в `scripts/test_admin_panel.mjs`.
