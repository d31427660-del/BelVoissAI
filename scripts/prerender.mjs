import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '../dist');
const PUBLIC_DIR = path.resolve(__dirname, '../public');

const ROUTES = [
  {
    path: '/',
    outputPath: path.join(DIST_DIR, 'index.html'),
    title: 'Voxi.by — Голосовой ИИ-администратор для бизнеса в Беларуси',
    description:
      'Голосовой ИИ-администратор для бизнеса в Беларуси: приём звонков 24/7, запись в CRM и Telegram. Ваш номер А1, МТС, Белтелеком. 0,65 BYN/мин без НДС.',
    canonical: 'https://voxi.by/',
    ogTitle: 'Voxi.by — Голосовой ИИ-администратор для бизнеса в Беларуси',
    ogDescription:
      'Голосовой ИИ-администратор 24/7 с естественным откликом ~1 сек. Подключаем ваш номер А1, МТС или Белтелеком. Посекундная оплата 0,65 BYN/мин без НДС.',
    keepHomeFaqJsonLd: true,
    priority: '1.0',
    changefreq: 'weekly',
  },
  {
    path: '/sto',
    outputPath: path.join(DIST_DIR, 'sto/index.html'),
    title: 'ИИ-администратор для СТО и автосервиса в Беларуси — Voxi.by',
    description:
      'Голосовой ИИ-администратор для СТО в Минске и РБ: запись на диагностику, ТО и ремонт 24/7, цены в BYN, CRM и Telegram. 0,65 BYN/мин без НДС.',
    canonical: 'https://voxi.by/sto',
    ogTitle: 'ИИ-администратор для СТО и автосервиса в Беларуси — Voxi.by',
    ogDescription:
      'Запись на диагностику, ТО и подъёмник 24/7 без пропущенных звонков. Посекундно 0,65 BYN/мин без НДС.',
    priority: '0.85',
    changefreq: 'weekly',
  },
  {
    path: '/shinomontazh',
    outputPath: path.join(DIST_DIR, 'shinomontazh/index.html'),
    title: 'ИИ-администратор для шиномонтажа и детейлинга в РБ — Voxi.by',
    description:
      'Приём до 10 звонков одновременно в сезон шиномонтажа и запись на детейлинг 24/7 в Беларуси. Без абонплаты, 0,65 BYN/мин посекундно.',
    canonical: 'https://voxi.by/shinomontazh',
    ogTitle: 'ИИ-администратор для шиномонтажа и детейлинга в РБ — Voxi.by',
    ogDescription:
      'До 10 параллельных звонков в пик переобувки, запись по радиусу колёс и мгновенная заявка мастеру в Telegram.',
    priority: '0.8',
    changefreq: 'weekly',
  },
  {
    path: '/stomatologiya',
    outputPath: path.join(DIST_DIR, 'stomatologiya/index.html'),
    title: 'Голосовой ИИ-администратор для стоматологии в Беларуси — Voxi.by',
    description:
      'Запись пациентов в стоматологию 24/7 без медицинских советов: цены в BYN, полисы ДМС, острая боль, передача в CRM и Telegram. 0,65 BYN/мин.',
    canonical: 'https://voxi.by/stomatologiya',
    ogTitle: 'Голосовой ИИ-администратор для стоматологии в Беларуси — Voxi.by',
    ogDescription:
      'Приём звонков пациентов 24/7, прейскурант в BYN и ДМС без медицинских рекомендаций.',
    priority: '0.85',
    changefreq: 'weekly',
  },
  {
    path: '/klinika',
    outputPath: path.join(DIST_DIR, 'klinika/index.html'),
    title: 'Голосовой ИИ-администратор для медцентра и клиники в РБ — Voxi.by',
    description:
      'ИИ-администратор для частных медцентров, лабораторий и ветклиник Беларуси: запись к врачам 24/7, прайс в BYN, ДМС и перевод на регистратуру.',
    canonical: 'https://voxi.by/klinika',
    ogTitle: 'Голосовой ИИ-администратор для медцентра и клиники в РБ — Voxi.by',
    ogDescription:
      'Разгрузка регистратуры в утренний пик и круглосуточная запись на приём, УЗИ и анализы.',
    priority: '0.85',
    changefreq: 'weekly',
  },
  {
    path: '/avtoshkola',
    outputPath: path.join(DIST_DIR, 'avtoshkola/index.html'),
    title: 'Голосовой ИИ-администратор для автошколы в Беларуси — Voxi.by',
    description:
      'ИИ-администратор для автошкол Минска и РБ: консультации по категории B, рассрочке, расписанию групп и запись на вводное занятие 24/7.',
    canonical: 'https://voxi.by/avtoshkola',
    ogTitle: 'Голосовой ИИ-администратор для автошколы в Беларуси — Voxi.by',
    ogDescription:
      'Автоматические консультации по ценам категории B, рассрочке и запись курсантов 24/7.',
    priority: '0.85',
    changefreq: 'weekly',
  },
  {
    path: '/salon-krasoty',
    outputPath: path.join(DIST_DIR, 'salon-krasoty/index.html'),
    title: 'ИИ-администратор для салона красоты и барбершопа в РБ — Voxi.by',
    description:
      'Голосовой ИИ-администратор с записью в YCLIENTS для салонов красоты, барбершопов, студий маникюра и СПА в Беларуси. 0,65 BYN/мин без НДС.',
    canonical: 'https://voxi.by/salon-krasoty',
    ogTitle: 'ИИ-администратор для салона красоты и барбершопа в РБ — Voxi.by',
    ogDescription:
      'Проверка свободных окон и онлайн-запись к мастерам в YCLIENTS по телефону 24/7.',
    priority: '0.85',
    changefreq: 'weekly',
  },
  {
    path: '/remont-okon-dverey',
    outputPath: path.join(DIST_DIR, 'remont-okon-dverey/index.html'),
    title: 'ИИ-администратор для окон ПВХ, ремонта и мебели на заказ в РБ — Voxi.by',
    description:
      'Приём заявок на замер окон ПВХ, натяжных потолков, кухонь на заказ и ремонта квартир в Беларуси 24/7. 0,65 BYN/мин без НДС.',
    canonical: 'https://voxi.by/remont-okon-dverey',
    ogTitle: 'ИИ-администратор для ремонта, окон ПВХ и мебели на заказ в РБ — Voxi.by',
    ogDescription:
      'Приём заявок на выезд замерщика и расчёт стоимости, пока мастера на объекте.',
    priority: '0.8',
    changefreq: 'weekly',
  },
  {
    path: '/klining-uslugi',
    outputPath: path.join(DIST_DIR, 'klining-uslugi/index.html'),
    title: 'ИИ-администратор для клининга и химчистки мебели в Беларуси — Voxi.by',
    description:
      'Приём заказов на уборку квартир, химчистку диванов и ремонт техники 24/7 в Беларуси. Посекундная постоплата 0,65 BYN/мин без НДС.',
    canonical: 'https://voxi.by/klining-uslugi',
    ogTitle: 'ИИ-администратор для клининга и химчистки мебели в Беларуси — Voxi.by',
    ogDescription:
      'Сбор параметров уборки и химчистки, расчёт цены в BYN и передача заказа в Telegram.',
    priority: '0.8',
    changefreq: 'weekly',
  },
  {
    path: '/nedvizhimost-otdyh',
    outputPath: path.join(DIST_DIR, 'nedvizhimost-otdyh/index.html'),
    title: 'ИИ-администратор для недвижимости, гостиниц и агроусадеб в РБ — Voxi.by',
    description:
      'Круглосуточный приём звонков для агентств недвижимости, посуточной аренды, баз отдыха и агроусадеб Беларуси. 0,65 BYN/мин без НДС.',
    canonical: 'https://voxi.by/nedvizhimost-otdyh',
    ogTitle: 'ИИ-администратор для недвижимости, гостиниц и агроусадеб в РБ — Voxi.by',
    ogDescription:
      'Приём вечерних и выходных звонков на бронирование домов, бань и просмотр объектов.',
    priority: '0.8',
    changefreq: 'weekly',
  },
  {
    path: '/dostavka-torgovlya',
    outputPath: path.join(DIST_DIR, 'dostavka-torgovlya/index.html'),
    title: 'ИИ-администратор для доставки, цветов и интернет-магазинов в РБ — Voxi.by',
    description:
      'Голосовой ИИ-администратор для доставки еды, цветочных салонов, воды и интернет-магазинов Беларуси: до 10 звонков параллельно, 0,65 BYN/мин.',
    canonical: 'https://voxi.by/dostavka-torgovlya',
    ogTitle: 'ИИ-администратор для доставки, цветов и интернет-магазинов в РБ — Voxi.by',
    ogDescription:
      'Приём заказов в праздничные и вечерние пики без «занято», передача в CRM и Telegram.',
    priority: '0.8',
    changefreq: 'weekly',
  },
  {
    path: '/offer',
    outputPath: path.join(DIST_DIR, 'offer/index.html'),
    title: 'Публичный договор (оферта) — Voxi.by',
    description:
      'Публичный договор возмездного оказания услуг Voxi.by (ст. 396, 405 ГК РБ). ИП Беляков К. О., УНП 193991846. Оплата через bePaid и ЕРИП.',
    canonical: 'https://voxi.by/offer',
    ogTitle: 'Публичный договор (оферта) — Voxi.by',
    ogDescription:
      'Публичный договор возмездного оказания услуг платформы голосовых ИИ-администраторов Voxi.by. ИП Беляков К. О., УНП 193991846.',
    priority: '0.5',
    changefreq: 'monthly',
  },
  {
    path: '/privacy',
    outputPath: path.join(DIST_DIR, 'privacy/index.html'),
    title: 'Политика конфиденциальности (Закон РБ № 99-З) — Voxi.by',
    description:
      'Политика обработки персональных данных и перечень субпроцессоров Voxi.by по Закону РБ № 99-З. ИП Беляков К. О., УНП 193991846.',
    canonical: 'https://voxi.by/privacy',
    ogTitle: 'Политика обработки персональных данных — Voxi.by',
    ogDescription:
      'Политика конфиденциальности, локализация БД в РБ и открытый список субпроцессоров Voxi.by.',
    priority: '0.5',
    changefreq: 'monthly',
  },
  {
    path: '/sla',
    outputPath: path.join(DIST_DIR, 'sla/index.html'),
    title: 'Регламент доступности и отказоустойчивости (SLA) — Voxi.by',
    description:
      'Регламент доступности и отказоустойчивости Voxi.by: целевой ориентир 99,5–99,9%, отклик ~1 сек, бесплатный возврат вызова на линию клиента при сбое.',
    canonical: 'https://voxi.by/sla',
    ogTitle: 'Регламент доступности и отказоустойчивости (SLA) — Voxi.by',
    ogDescription:
      'Порядок работы при сбоях внешних облачных провайдеров, целевые показатели отклика и отказоустойчивости Voxi.by.',
    priority: '0.5',
    changefreq: 'monthly',
  },
];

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
    '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return p;
    }
  }
  return null;
}

function startStaticServer(baseDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const parsedUrl = new URL(req.url || '/', 'http://localhost');
        let pathname = decodeURIComponent(parsedUrl.pathname);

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
          'Access-Control-Allow-Origin': '*',
        });
        res.end(content);
      } catch (err) {
        res.statusCode = 500;
        res.end(String(err));
      }
    });

    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({
        server,
        port,
        close: () => new Promise((res) => server.close(res)),
      });
    });

    server.on('error', reject);
  });
}

function patchMetadata(html, routeConfig) {
  let patched = html;

  if (routeConfig.title) {
    patched = patched.replace(/<title>[\s\S]*?<\/title>/i, `<title>${routeConfig.title}</title>`);
  }

  if (routeConfig.description) {
    patched = patched.replace(
      /<meta\s+name=["']description["']\s+content=["'][\s\S]*?["']\s*\/?>/i,
      `<meta name="description" content="${routeConfig.description}" />`
    );
  }

  if (routeConfig.canonical) {
    patched = patched.replace(
      /<link\s+rel=["']canonical["']\s+href=["'][\s\S]*?["']\s*\/?>/i,
      `<link rel="canonical" href="${routeConfig.canonical}" />`
    );
  }

  if (routeConfig.ogTitle) {
    patched = patched.replace(
      /<meta\s+property=["']og:title["']\s+content=["'][\s\S]*?["']\s*\/?>/i,
      `<meta property="og:title" content="${routeConfig.ogTitle}" />`
    );
    patched = patched.replace(
      /<meta\s+name=["']twitter:title["']\s+content=["'][\s\S]*?["']\s*\/?>/i,
      `<meta name="twitter:title" content="${routeConfig.ogTitle}" />`
    );
  }

  if (routeConfig.ogDescription) {
    patched = patched.replace(
      /<meta\s+property=["']og:description["']\s+content=["'][\s\S]*?["']\s*\/?>/i,
      `<meta property="og:description" content="${routeConfig.ogDescription}" />`
    );
    patched = patched.replace(
      /<meta\s+name=["']twitter:description["']\s+content=["'][\s\S]*?["']\s*\/?>/i,
      `<meta name="twitter:description" content="${routeConfig.ogDescription}" />`
    );
  }

  if (routeConfig.canonical) {
    patched = patched.replace(
      /<meta\s+property=["']og:url["']\s+content=["'][\s\S]*?["']\s*\/?>/i,
      `<meta property="og:url" content="${routeConfig.canonical}" />`
    );
  }

  // Strip homepage FAQPage JSON-LD from subpages so crawlers don't see duplicate FAQPage markup on legal/niche routes
  if (!routeConfig.keepHomeFaqJsonLd) {
    patched = patched.replace(
      /<script\s+type=["']application\/ld\+json["']>([\s\S]*?)<\/script>/i,
      (fullMatch, jsonText) => {
        try {
          const parsed = JSON.parse(jsonText);
          if (Array.isArray(parsed['@graph'])) {
            parsed['@graph'] = parsed['@graph'].filter((item) => item['@type'] !== 'FAQPage');
            return `<script type="application/ld+json">${JSON.stringify(parsed)}</script>`;
          }
        } catch {
          // leave untouched on parse error
        }
        return fullMatch;
      }
    );
  }

  return patched;
}

function writeSitemapXml() {
  const today = new Date().toISOString().slice(0, 10);
  const urlEntries = ROUTES.map(
    (r) => `  <url>
    <loc>${r.canonical}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${r.changefreq || 'weekly'}</changefreq>
    <priority>${r.priority || '0.7'}</priority>
  </url>`
  ).join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlEntries}
</urlset>
`;

  fs.writeFileSync(path.join(DIST_DIR, 'sitemap.xml'), xml, 'utf-8');
  if (fs.existsSync(PUBLIC_DIR)) {
    fs.writeFileSync(path.join(PUBLIC_DIR, 'sitemap.xml'), xml, 'utf-8');
  }
  console.log(`🗺️ [SSG Prerender] Обновлён sitemap.xml (${ROUTES.length} URL, lastmod=${today})`);
}

async function runPrerender() {
  console.log('🚀 [SSG Prerender] Запуск статического пререндеринга Voxi.by...');

  if (!fs.existsSync(DIST_DIR) || !fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    throw new Error(`Папка сборки ${DIST_DIR} не найдена. Сначала выполните 'vite build'.`);
  }

  const chromePath = findChromePath();
  if (!chromePath) {
    console.warn('⚠️ [SSG Prerender] Google Chrome / Chromium не найден на этой машине.');
    console.warn('   Пропускаем этап SSG, оставляем SPA-сборку.');
    return;
  }
  console.log(`ℹ️ [SSG Prerender] Используем Chrome: ${chromePath}`);

  const staticServer = await startStaticServer(DIST_DIR);
  console.log(`📡 [SSG Prerender] Локальный сервер запущен на http://127.0.0.1:${staticServer.port}`);

  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--window-size=1280,800',
    ],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });

    for (const route of ROUTES) {
      const url = `http://127.0.0.1:${staticServer.port}${route.path}`;
      const startTime = Date.now();
      process.stdout.write(`  ⏳ Рендеринг маршрута ${route.path.padEnd(22)} -> `);

      await page.goto(url, { waitUntil: ['domcontentloaded', 'networkidle2'], timeout: 20000 });
      await page.waitForSelector('#root > *', { timeout: 10000 });
      await new Promise((r) => setTimeout(r, 350));

      const rawHtml = await page.content();
      const finalHtml = patchMetadata(rawHtml, route);

      const targetDir = path.dirname(route.outputPath);
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }

      fs.writeFileSync(route.outputPath, finalHtml, 'utf-8');
      const sizeKb = (Buffer.byteLength(finalHtml, 'utf-8') / 1024).toFixed(1);
      const elapsed = Date.now() - startTime;
      console.log(`✅ ${route.outputPath.replace(DIST_DIR, 'dist')} (${sizeKb} KB, ${elapsed} ms)`);
    }

    await page.close();
    writeSitemapXml();
    console.log('🎉 [SSG Prerender] Пререндеринг всех страниц успешно завершён!');
  } finally {
    await browser.close();
    await staticServer.close();
  }
}

runPrerender().catch((err) => {
  console.error('❌ [SSG Prerender] Ошибка во время пререндеринга:', err);
  process.exit(1);
});
