import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '../dist');

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.webmanifest': 'application/manifest+json',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

function findChromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.PUPPETEER_EXECUTABLE_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function hasValidAdminCookie(req) {
  const cookieHeader = String(req.headers.cookie || '');
  return cookieHeader.includes('voxi_admin_session=test_admin_cookie_7788');
}

function startStaticServer(baseDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const parsedUrl = new URL(req.url || '/', 'http://localhost');
        const pathname = decodeURIComponent(parsedUrl.pathname);

        // Имитация /api/telephony (GetSipRegistrations)
        if (pathname === '/api/telephony') {
          let bodyStr = '';
          req.on('data', chunk => { bodyStr += chunk; });
          req.on('end', () => {
            let body = {};
            try { body = JSON.parse(bodyStr); } catch {}
            if (!hasValidAdminCookie(req)) {
              res.writeHead(403, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ ok: false, error: 'Требуется авторизация администратора' }));
              return;
            }
            if (body.action === 'check_sip_registrations') {
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({
                ok: true,
                checkedCount: 1,
                onlineCount: 1,
                errorCount: 0,
                disconnectedCount: 0,
                message: 'Проверено линий: 1 (онлайн: 1, с ошибкой: 0, отключено: 0).',
              }));
              return;
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, message: 'OK' }));
          });
          return;
        }

        // Имитация серверного API /api/db для автономного UI-тестирования админки
        if (pathname === '/api/db') {
          const action = parsedUrl.searchParams.get('action');
          let bodyStr = '';
          req.on('data', chunk => { bodyStr += chunk; });
          req.on('end', () => {
            let body = {};
            try { body = JSON.parse(bodyStr); } catch {}
            console.log(`[TEST-API] Action: ${action}`);

            if (action === 'admin_login') {
              if (body.pin === '7788') {
                res.writeHead(200, {
                  'Content-Type': 'application/json',
                  'Set-Cookie': 'voxi_admin_session=test_admin_cookie_7788; Path=/; HttpOnly; SameSite=Lax',
                });
                res.end(JSON.stringify({ ok: true, dbConfigured: true }));
              } else {
                res.writeHead(401, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ ok: false, error: 'Неверный мастер PIN-код администратора' }));
              }
              return;
            }

            if (action === 'admin_logout') {
              res.writeHead(200, {
                'Content-Type': 'application/json',
                'Set-Cookie': 'voxi_admin_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax',
              });
              res.end(JSON.stringify({ ok: true }));
              return;
            }

            if (action?.startsWith('admin_') && !hasValidAdminCookie(req)) {
              res.writeHead(401, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ ok: false, error: 'Требуется авторизация администратора' }));
              return;
            }

            if (action === 'admin_data') {
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({
                ok: true,
                dbConnected: true,
                platformStats: {
                  totalRevenueByn: 435.0,
                  totalRealCalls: 12,
                  amdFilteredCalls: 3,
                  leadsCapturedCalls: 7,
                },
                clients: [
                  {
                    id: 'client-1',
                    name: 'ООО Салют Авто',
                    companyName: 'Автошкола «Салют»',
                    unp: '193542109',
                    legalAddress: '220005, г. Минск, пр-т Независимости, 58',
                    bankIban: 'BY11ALFA30122000000000000000',
                    bankBic: 'ALFABY2X',
                    bankName: 'ЗАО «Альфа-Банк»',
                    signatoryName: 'Директор Иванов И.И.',
                    phone: '+375 (29) 112-44-55',
                    ownerPhone: '+375291124455',
                    businessSphere: 'Автошкола / мотошкола',
                    email: 'salut@voxi.by',
                    niche: 'driving_school',
                    city: 'Минск',
                    balanceMinutes: 0,
                    spentMinutesTotal: 45,
                    spentBynTotal: 29.25,
                    ratePerMinute: 0.65,
                    creditLimitByn: 100,
                    unpaidDebtByn: 33.0,
                    currentMonthMinutes: 30,
                    currentMonthAmountByn: 19.5,
                    billingStatus: 'active',
                    sipProvider: 'mts',
                    sipStatus: 'connected',
                    assignedDid: '+375291124455',
                    isActive: true,
                    createdAt: '12.11.2026',
                    contractNumber: 'ДГ-2026/001',
                  },
                ],
                leadRequests: [
                  {
                    id: 'lead-1',
                    contactName: 'Дмитрий · СТО АвтоМастер',
                    companyName: 'ООО АвтоМастер',
                    ownerPhone: '+375296001122',
                    businessSphere: 'СТО и автосервис',
                    unp: '193888777',
                    contactChannel: 'telegram',
                    telegramUsername: '@automaster_by',
                    leadContext: {
                      sourcePage: '/sto',
                      sourceNiche: 'auto_service',
                      utmSource: 'yandex',
                    },
                    adminNote: 'Перезвонить в 15:00',
                    status: 'new',
                    createdAt: '28.11.2026 18:10',
                  },
                ],
                transactions: [
                  {
                    id: 'tx-1',
                    clientId: 'client-1',
                    clientName: 'Автошкола «Салют»',
                    unp: '193542109',
                    amountByn: 120,
                    minutesAdded: 184.6,
                    paymentMethod: 'bepaid_card',
                    status: 'successful',
                    invoiceNumber: 'СЧ-2026/201',
                    createdAt: '12.11.2026 14:00',
                    actGenerated: true,
                  },
                ],
                telephonyLogs: [
                  {
                    id: 'call-1',
                    clientId: 'client-1',
                    companyName: 'Автошкола «Салют»',
                    callerName: 'Сергей',
                    callerPhone: '+375 (29) 700-11-22',
                    sipTrunk: 'sip.mts.by',
                    durationSeconds: 75,
                    costByn: 0.81,
                    dealValueByn: 120,
                    status: 'lead_captured',
                    sentiment: 'positive',
                    assistantVoice: 'anna',
                    timestamp: '14:22:10',
                    transcriptSnippet: 'Запись на категорию B подтверждена',
                    transcript: [
                      { speaker: 'assistant', text: 'Здравствуйте! Автошкола Салют, чем помочь?', time: '14:22' },
                      { speaker: 'caller', text: 'Хочу записаться на категорию B на вечер', time: '14:22' },
                    ],
                    capturedData: {
                      service: 'Обучение категория B',
                      telegramSent: true,
                      crmWebhookSent: true,
                    },
                  },
                  {
                    id: 'call-2',
                    clientId: 'client-1',
                    companyName: 'Автошкола «Салют»',
                    callerPhone: '+375 (29) 700-99-88',
                    sipTrunk: 'sip.mts.by',
                    durationSeconds: 8,
                    costByn: 0,
                    status: 'amd_filtered',
                    sentiment: 'neutral',
                    assistantVoice: 'anna',
                    timestamp: '14:25:00',
                    transcriptSnippet: 'Автоответчик отсечен AMD',
                  },
                ],
                monthlyInvoices: [
                  {
                    id: 'inv-1',
                    userId: 'client-1',
                    companyName: 'Автошкола «Салют»',
                    email: 'salut@voxi.by',
                    periodYm: '2026-11',
                    invoiceNumber: 'СЧ-202611-CLIE',
                    billableMinutes: 40,
                    freeMinutesUsed: 0,
                    ratePerMinute: 0.65,
                    minutesAmountByn: 26,
                    subscriptionFeeByn: 0,
                    paidEarlyByn: 0,
                    totalAmountByn: 26,
                    remainingDueByn: 26,
                    status: 'issued',
                    payUrl: 'https://voxi.by/pay?inv=inv-1&sig=test',
                    issuedAt: '01.12.2026',
                    dueDate: '08.12.2026',
                    paidAt: null,
                  },
                ],
                systemHealth: {
                  dbConnected: true,
                  yandexAiConfigured: true,
                  bepaidConfigured: true,
                  bepaidTestMode: false,
                  bepaidEripLive: true,
                  voximplantConfigured: true,
                  voiceWebhookSecretConfigured: true,
                  telegramBotConfigured: true,
                  telegramAdminChatConfigured: true,
                  smtpConfigured: true,
                  smsGatewayConfigured: true,
                  googleServiceAccountConfigured: false,
                  cronSecretConfigured: true,
                },
              }));
              return;
            }

            if (action === 'admin_create_client') {
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({
                ok: true,
                clientId: 'client-new-1',
                email: body.email || 'new@voxi.by',
                password: body.password || 'Voxi12345',
                companyName: body.companyName || 'СТО АвтоМастер',
                unp: body.unp || '193888777',
                ownerPhone: body.ownerPhone || '+375296001122',
              }));
              return;
            }

            if (action === 'admin_get_client_workspace') {
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({
                ok: true,
                user: {
                  id: 'client-1',
                  email: 'salut@voxi.by',
                  companyName: 'Автошкола «Салют»',
                  businessSphere: 'Автошкола / мотошкола',
                },
                agent: {
                  id: 'agent-1',
                  name: 'Анна',
                  niche: 'driving_school',
                  voice: 'anna',
                  speechRate: 1,
                  formality: 'friendly',
                  companyName: 'Автошкола «Салют»',
                  city: 'Минск',
                  address: 'пр-т Независимости, 58',
                  phone: '+375291124455',
                  workingHours: 'Пн-Пт 9:00-20:00',
                  pricingAndServices: 'Категория B — 1200 BYN',
                  knowledgeBase: '',
                  firstMessage: 'Здравствуйте!',
                  systemPrompt: 'Ты Анна.',
                  isActive: true,
                  updatedAt: '2026-12-16',
                },
                sipSettings: {
                  provider: 'mts',
                  sipServer: 'sip.mts.by:5060',
                  sipLogin: '375291124455',
                  callerId: '+375291124455',
                  assignedDid: '+375291124455',
                  status: 'connected',
                  byoSipMode: true,
                  fallbackEnabled: true,
                  fallbackPhone: '+375291124455',
                  fallbackTrigger: 'human_request',
                  warmTransferEnabled: true,
                  transferPhone: '+375291124455',
                  transferTriggers: ['human_request'],
                  whisperMessage: 'Перевожу на менеджера',
                  sendTelegramSummaryOnTransfer: true,
                  piiMaskingEnabled: true,
                  recordingDisclaimerEnabled: true,
                  disclaimerText: '',
                },
                telegramSettings: {
                  botToken: '',
                  chatId: '-100123456',
                  isEnabled: true,
                  notifyOnLead: true,
                  notifyOnMissed: true,
                },
                webhookSettings: {
                  webhookUrl: '',
                  secretKey: '',
                  isEnabled: false,
                  sendFormat: 'bitrix24',
                },
                callLogs: [],
              }));
              return;
            }

            if (
              action === 'admin_toggle_client' ||
              action === 'admin_mark_invoice_paid' ||
              action === 'admin_adjust_invoice' ||
              action === 'admin_close_month' ||
              action === 'admin_save_client_workspace' ||
              action === 'admin_update_lead_status' ||
              action === 'admin_delete_lead' ||
              action === 'admin_impersonate_client' ||
              action === 'admin_delete_client' ||
              action === 'admin_delete_call' ||
              action === 'admin_clear_test_calls'
            ) {
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({
                ok: true,
                closedCount: 1,
                overdueSuspendedCount: 0,
                totalAmountByn: 19.5,
                redirectUrl: '/dashboard',
                deletedCount: 1,
              }));
              return;
            }

            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: 'Unknown action' }));
          });
          return;
        }

        const targetPath = path.normalize(path.join(baseDir, pathname));
        if (!targetPath.startsWith(baseDir)) {
          res.statusCode = 403;
          res.end('Forbidden');
          return;
        }

        let filePath = targetPath;
        let isFile = fs.existsSync(filePath) && fs.statSync(filePath).isFile();

        if (!isFile && fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
          const tryIndex = path.join(filePath, 'index.html');
          if (fs.existsSync(tryIndex)) {
            filePath = tryIndex;
            isFile = true;
          }
        }

        if (!isFile) {
          const originalIndex = path.join(baseDir, 'index.html');
          if (fs.existsSync(originalIndex)) {
            filePath = originalIndex;
            isFile = true;
          }
        }

        if (!isFile) {
          res.statusCode = 404;
          res.end('Not found');
          return;
        }

        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_MAP[ext] || 'application/octet-stream';
        const content = fs.readFileSync(filePath);

        res.writeHead(200, {
          'Content-Type': contentType,
          'Content-Length': content.length,
        });
        res.end(content);
      } catch (err) {
        res.statusCode = 500;
        res.end(`Internal Server Error: ${err.message}`);
      }
    });

    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({ server, port });
    });

    server.on('error', reject);
  });
}

async function runAdminPanelTest() {
  console.log('🚀 Тестирование мастер-панели администратора Voxi.by (P0–P2)...');

  const chromePath = findChromePath();
  if (!chromePath) {
    console.error('❌ Chrome не найден!');
    process.exit(1);
  }

  const { server, port } = await startStaticServer(DIST_DIR);
  const baseUrl = `http://127.0.0.1:${port}/`;
  console.log(`📡 Тестовый сервер: ${baseUrl}`);

  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--window-size=1280,800'],
  });

  try {
    const page = await browser.newPage();
    page.on('console', msg => console.log(`[BROWSER]: ${msg.text()}`));
    await page.setViewport({ width: 1280, height: 800 });

    // 1. Navigate to #admin
    console.log('\n--- ШАГ 1: Вход по PIN и HttpOnly-cookie voxi_admin_session ---');
    await page.goto(`${baseUrl}#admin`, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.waitForSelector('input[type="password"]', { timeout: 5000 });

    // Invalid PIN
    await page.type('input[type="password"]', '0000');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.body.innerText.includes('PIN-код'), { timeout: 3000 });
    console.log('✅ Неверный PIN-код отклонён');

    // Valid PIN 7788
    await page.evaluate(() => {
      const el = document.querySelector('input[type="password"]');
      if (el) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
        setter?.call(el, '');
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    await page.type('input[type="password"]', '7788');
    await page.click('button[type="submit"]');

    await page.waitForFunction(
      () => document.body.innerText.includes('MASTER ADMIN') && document.body.innerText.includes('Сводка платформы'),
      { timeout: 10000 }
    );
    const hasTokenInSessionStorage = await page.evaluate(() => Boolean(sessionStorage.getItem('voxi_admin_token')));
    if (hasTokenInSessionStorage) {
      throw new Error('voxi_admin_token не должен храниться в sessionStorage!');
    }
    console.log('✅ Вход выполнен через HttpOnly-cookie (sessionStorage чист)');

    // 2. Check Overview SQL KPIs
    console.log('\n--- ШАГ 2: Проверка SQL-агрегатов KPI и отсутствия дубля заявок на Сводке ---');
    const overviewCheck = await page.evaluate(() => {
      const text = document.body.innerText;
      return {
        hasRevenue: text.includes('435.00') && text.includes('Выручка платформы'),
        hasRealCalls: text.includes('Реальные звонки') && text.includes('12'),
        hasLeadsRow: text.includes('Новые заявки с сайта'),
      };
    });
    if (!overviewCheck.hasRevenue || !overviewCheck.hasRealCalls || !overviewCheck.hasLeadsRow) {
      throw new Error(`Сводка не прошла проверку: ${JSON.stringify(overviewCheck)}`);
    }
    console.log('✅ KPI и компактная строка заявок на Сводке подтверждены');

    // 3. Clients tab: leadContext, notes, SIP check, Configurator & ClientIntegrationsForm
    console.log('\n--- ШАГ 3: Клиенты, leadContext, GetSipRegistrations и Конфигуратор ---');
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Клиенты под ключ'));
      btn?.click();
    });
    await page.waitForFunction(
      () =>
        document.body.innerText.includes('Автошкола «Салют»') &&
        document.body.innerText.includes('UTM: yandex') &&
        document.body.innerText.includes('Проверить SIP в Voximplant'),
      { timeout: 4000 }
    );
    console.log('✅ Вкладка «Клиенты» отображает УНП, UTM-контекст заявки и кнопку проверки SIP');

    // Click Check SIP in Voximplant
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b =>
        b.innerText.includes('Проверить SIP в Voximplant')
      );
      btn?.click();
    });
    await page.waitForFunction(
      () => document.body.innerText.includes('Проверено линий: 1'),
      { timeout: 4000 }
    );
    console.log('✅ Опрос GetSipRegistrations в Voximplant отработал');

    // Open Configurator -> SIP tab (no placebo disclaimer) & Integrations tab (ClientIntegrationsForm)
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.trim() === 'SIP-линия');
      btn?.click();
    });
    await page.waitForFunction(
      () => document.body.innerText.includes('Подключение номера') && document.body.innerText.includes('Оператор / облачная ВАТС'),
      { timeout: 4000 }
    );
    const hasPlaceboDisclaimer = await page.evaluate(() =>
      document.body.innerText.includes('Запись разговоров и Закон РБ № 99-З')
    );
    if (hasPlaceboDisclaimer) {
      throw new Error('Плацебо-секция дисклеймера не удалена из PhoneTab!');
    }
    console.log('✅ Конфигуратор SIP открылся, плацебо-секция дисклеймера отсутствует');

    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('3. Telegram, YCLIENTS и CRM'));
      btn?.click();
    });
    await page.waitForFunction(
      () =>
        document.body.innerText.includes('CRM-вебхук (Bitrix24 / amoCRM / JSON)') &&
        document.body.innerText.includes('SMS-визитка клиенту (ключи клиента)'),
      { timeout: 4000 }
    );
    console.log('✅ Чистая форма ClientIntegrationsForm (Bitrix24/amoCRM + SMS ключи клиента) подтверждена');

    // 4. Billing tab: Printable Invoice, Pay URL copy, Adjust Invoice, Act 13
    console.log('\n--- ШАГ 4: Счета (р/с), корректировка и Акты № 13 ---');
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Финансы и акты'));
      btn?.click();
    });
    await page.waitForFunction(
      () =>
        document.body.innerText.includes('Счёт (р/с)') &&
        document.body.innerText.includes('Ссылка оплаты') &&
        document.body.innerText.includes('Коррект.') &&
        document.body.innerText.includes('Акт № 13'),
      { timeout: 4000 }
    );
    console.log('✅ Раздел биллинга: Счёт (р/с), Ссылка оплаты, Коррект. и Акт № 13 на месте');

    // 5. Telephony tab: real statuses, transcript expansion
    console.log('\n--- ШАГ 5: Мониторинг звонков и полная стенограмма ---');
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Мониторинг звонков'));
      btn?.click();
    });
    await page.waitForFunction(
      () =>
        document.body.innerText.includes('Мониторинг телефонии') &&
        document.body.innerText.includes('AMD: робот отсечен') &&
        document.body.innerText.includes('Открыть стенограмму (2 реплик)'),
      { timeout: 4000 }
    );
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b =>
        b.innerText.includes('Открыть стенограмму')
      );
      btn?.click();
    });
    await page.waitForFunction(
      () => document.body.innerText.includes('Хочу записаться на категорию B на вечер'),
      { timeout: 3000 }
    );
    console.log('✅ Мониторинг звонков, AMD и раскрытие стенограммы подтверждены');

    // 6. Return to website
    console.log('\n--- ШАГ 6: Возврат на сайт ---');
    await page.evaluate(() => {
      const backBtn = document.querySelector('header button[title="Вернуться на главную"]');
      backBtn?.click();
    });
    await page.waitForFunction(
      () => Boolean(document.querySelector('nav')),
      { timeout: 4000 }
    );
    console.log('✅ Возврат на сайт сработал');
  } finally {
    await browser.close();
    server.close();
  }
}

runAdminPanelTest()
  .then(() => {
    console.log('\n========================================');
    console.log('🎉 ТЕСТ АДМИН-ПАНЕЛИ VOXI.BY ПРОЙДЕН (100% PASS)');
    console.log('========================================');
    process.exit(0);
  })
  .catch((err) => {
    console.error('❌ Ошибка теста админ-панели:', err);
    process.exit(1);
  });
