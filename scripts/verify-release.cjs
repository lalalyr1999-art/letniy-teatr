/* Базовый барьер качества: реальный Chromium, шрифты, ошибки, размеры и переходы. */
const { chromium } = require('playwright');
const { spawn, spawnSync } = require('node:child_process');
const { existsSync, mkdtempSync, rmSync } = require('node:fs');
const path = require('node:path');
const net = require('node:net');

const root = path.resolve(__dirname, '..');
const distMode = process.argv.includes('--dist');
let baseUrl = distMode
  ? 'http://127.0.0.1:4173/letniy-teatr/'
  : process.env.SITE_URL;

if (!baseUrl) {
  console.error('Укажите SITE_URL, например: SITE_URL=https://example.ru/letniy-teatr/ npm run verify:release');
  process.exit(1);
}
if (distMode && !existsSync(path.join(root, 'dist', 'index.html'))) {
  console.error('Папка dist не найдена. Сначала выполните npm run build.');
  process.exit(1);
}

let base = new URL(baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`);
const screenshots = mkdtempSync(path.join(root, '.verify-'));
const failures = [];
const checks = [];
const staticPages = [
  '', 'about.html', 'organizers.html', 'tickets.html', 'certificates.html',
  'news.html', 'faq.html', 'rules.html', 'accessibility.html', 'policy.html',
  'accreditation.html', 'partners.html', 'equipment.html', 'archive.html', 'brand.html',
];
const responsivePages = ['', 'event.html?season=2025&event=0'];
const viewports = [
  { name: 'desktop-wide', width: 1907, height: 928, mobile: false },
  { name: 'desktop', width: 1440, height: 1000, mobile: false },
  { name: 'mobile', width: 375, height: 812, mobile: true },
];
const fontSpecs = [
  ['Inter', 400], ['Inter', 500], ['Inter', 600], ['Inter', 700],
  ['Oswald', 500], ['Oswald', 600], ['Caveat', 500], ['Mayak', 400],
];

function pageUrl(route) {
  return new URL(route, base).href;
}

function safeName(value) {
  return value.replace(/[^a-zA-Z0-9а-яА-Я]+/g, '-').replace(/^-|-$/g, '').slice(0, 90) || 'main';
}

function monitor(page) {
  const problems = [];
  const fonts = [];
  page.on('pageerror', error => problems.push(`JavaScript: ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error') problems.push(`Консоль: ${message.text()}`);
  });
  page.on('requestfailed', request => {
    const url = request.url();
    const reason = request.failure()?.errorText || 'неизвестно';
    // ERR_ABORTED — отмена неактивного <source> или отложенной загрузки при переходе.
    // HTTP-ошибки и сломанные видимые изображения проверяются отдельно и не игнорируются.
    if (reason !== 'net::ERR_ABORTED' && new URL(url).origin === base.origin && !url.startsWith('data:')) {
      problems.push(`Запрос не выполнен: ${url} (${reason})`);
    }
  });
  page.on('response', response => {
    const request = response.request();
    if (request.resourceType() === 'font') fonts.push({ url: response.url(), status: response.status() });
    if (response.status() >= 400 && new URL(response.url()).origin === base.origin) {
      problems.push(`HTTP ${response.status()}: ${response.url()}`);
    }
  });
  return { problems, fonts };
}

async function inspectPage(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const specs = [
      ['Inter', 400], ['Inter', 500], ['Inter', 600], ['Inter', 700],
      ['Oswald', 500], ['Oswald', 600], ['Caveat', 500], ['Mayak', 400],
    ];
    for (const [family, weight] of specs) {
      await document.fonts.load(`${weight} 16px "${family}"`, 'Летний театр ABC 123');
    }
    await document.fonts.ready;
  });

  return page.evaluate(specs => {
    const faces = [...document.fonts].map(face => ({
      family: face.family.replace(/["']/g, ''), weight: face.weight, status: face.status,
    }));
    const fonts = specs.map(([family, weight]) => {
      const declaration = `${weight} 16px "${family}"`;
      return {
        family, weight,
        available: document.fonts.check(declaration, 'Летний театр ABC 123'),
        faces: faces.filter(face => face.family === family && face.weight === String(weight)),
      };
    });
    const brokenImages = [...document.images]
      .filter(image => image.getAttribute('src') && image.getClientRects().length > 0 && image.complete && image.naturalWidth === 0)
      .map(image => image.currentSrc || image.src || image.alt);
    return {
      title: document.title,
      bodyLength: document.body.innerText.trim().length,
      overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth,
      viewport: window.innerWidth,
      fonts,
      brokenImages,
    };
  }, fontSpecs);
}

async function checkPage(context, route, viewportName, takeScreenshot) {
  const page = await context.newPage();
  const { problems, fonts } = monitor(page);
  const label = `${viewportName}: ${route || 'главная'}`;
  try {
    const response = await page.goto(pageUrl(route), { waitUntil: 'domcontentloaded', timeout: 45000 });
    if (!response || response.status() >= 400) problems.push(`Документ: HTTP ${response?.status() || 'нет ответа'}`);
    await page.waitForTimeout(500);
    const result = await inspectPage(page);

    if (!result.title.trim()) problems.push('Пустой title');
    if (result.bodyLength < 30) problems.push('Пустое содержимое страницы');
    if (result.overflow > 1) problems.push(`Горизонтальное переполнение: ${result.overflow}px при viewport ${result.viewport}px`);
    if (result.brokenImages.length) problems.push(`Сломанные изображения: ${result.brokenImages.join(', ')}`);
    const declaredFonts = result.fonts.filter(font => font.faces.length > 0);
    if (!declaredFonts.length) problems.push('На странице не объявлен ни один проверяемый шрифт');
    for (const font of declaredFonts) {
      if (!font.available) problems.push(`document.fonts.check=false: ${font.family} ${font.weight}`);
      if (font.faces.some(face => face.status !== 'loaded')) {
        problems.push(`Шрифт не загружен: ${font.family} ${font.weight} (${font.faces.map(face => face.status).join(', ')})`);
      }
    }
    if (!fonts.length) problems.push('Браузер не получил ни одного файла шрифта');
    for (const font of fonts) {
      if (font.status < 200 || font.status >= 400) problems.push(`Файл шрифта: HTTP ${font.status} ${font.url}`);
    }

    if (takeScreenshot || problems.length) {
      await page.screenshot({ path: path.join(screenshots, `${safeName(label)}.png`), fullPage: true, animations: 'disabled', timeout: 30000 });
    }
    if (problems.length) throw new Error(problems.join('\n'));
    checks.push(label);
    console.log(`OK ${label}; шрифтовых ответов: ${fonts.length}`);
  } catch (error) {
    failures.push(`${label}\n${error.message}`);
    console.error(`FAIL ${label}\n${error.message}`);
  } finally {
    await page.close();
  }
}

async function checkAllCards(browser) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', locale: 'ru-RU',
  });
  const page = await context.newPage();
  const { problems } = monitor(page);
  try {
    await page.goto(pageUrl(''), { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => document.querySelectorAll('.lg-card').length === 12, { timeout: 20000 });
    const hrefs = await page.locator('.lg-card').evaluateAll(cards => cards.map(card => card.href));
    if (hrefs.length !== 12 || new Set(hrefs).size !== 12) throw new Error(`Ожидалось 12 уникальных карточек, найдено ${new Set(hrefs).size}`);

    for (let index = 0; index < hrefs.length; index += 1) {
      const target = new URL(hrefs[index]);
      if (target.origin !== base.origin || !target.pathname.endsWith('/event.html')) {
        throw new Error(`Карточка ${index + 1} ведёт вне внутренней статьи: ${target.href}`);
      }
      if (target.searchParams.get('season') !== '2025' || target.searchParams.get('event') !== String(index)) {
        throw new Error(`Карточка ${index + 1} имеет неверный адрес: ${target.href}`);
      }
      const card = page.locator('.lg-card').nth(index);
      await card.scrollIntoViewIfNeeded();
      await Promise.all([
        page.waitForURL(url => url.pathname.endsWith('/event.html') && url.searchParams.get('event') === String(index), { timeout: 20000 }),
        card.click({ timeout: 15000 }),
      ]);
      await page.waitForFunction(() => {
        const detail = document.getElementById('eventDetail');
        const title = document.getElementById('eventTitle');
        return detail && !detail.hidden && title && title.textContent.trim() && title.textContent.trim() !== 'Событие';
      }, { timeout: 20000 });
      console.log(`OK переход карточки ${index + 1}: ${await page.locator('#eventTitle').innerText()}`);
      await page.goBack({ waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForFunction(() => document.querySelectorAll('.lg-card').length === 12, { timeout: 20000 });
    }
    if (problems.length) throw new Error(problems.join('\n'));
    checks.push('12 реальных переходов карточек');
  } catch (error) {
    failures.push(`Переходы карточек\n${error.message}`);
    console.error(`FAIL переходы карточек\n${error.message}`);
  } finally {
    await context.close();
  }
}

async function checkScene(browser) {
  for (const viewport of [
    { name: 'desktop', width: 1440, height: 1000, mobile: false },
    { name: 'mobile', width: 375, height: 812, mobile: true },
  ]) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      isMobile: viewport.mobile, hasTouch: viewport.mobile,
      reducedMotion: 'no-preference', locale: 'ru-RU',
    });
    const page = await context.newPage();
    const { problems } = monitor(page);
    const label = `${viewport.name}: интерактивный 3D-зал`;
    try {
      await page.goto(pageUrl('?verifyScene=1'), { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForFunction(() => window.__SCENE_READY__ === true, null, { timeout: 45000 });
      const initial = await page.evaluate(() => ({
        stats: window.__seatScene.stats,
        orientation: window.__seatScene.orientationAudit,
        overflow: document.documentElement.scrollWidth - innerWidth,
        scrollY: window.scrollY,
      }));
      if (initial.stats.seats !== 1305 || initial.stats.selectable !== 1301 || initial.stats.service !== 4) {
        throw new Error(`Изменился состав мест: ${JSON.stringify(initial.stats)}`);
      }
      if (initial.orientation.facingAway || initial.orientation.misalignedOver1deg) {
        throw new Error(`Места развёрнуты неверно: ${JSON.stringify(initial.orientation)}`);
      }
      if (initial.overflow > 1) throw new Error(`Переполнение 3D-страницы: ${initial.overflow}px`);
      if (initial.scrollY > 1) throw new Error(`3D-зал прокрутил страницу при загрузке: ${initial.scrollY}px`);

      await page.locator('#seatZoom').click();
      await page.waitForFunction(() => document.getElementById('seatDialog')?.open);
      const target = page.locator('#seatDialog .seat-hit:not(.service)').nth(600);
      const targetId = await target.getAttribute('data-seat');
      await target.click({ timeout: 15000 });
      const selected = await page.evaluate(() => window.__seatScene.selected?.id);
      if (selected !== targetId) throw new Error(`Выбор места не сработал: ${targetId} → ${selected}`);
      await page.locator('#seatDialog .seat-dialog-close').click();
      await page.waitForFunction(() => !document.getElementById('seatDialog')?.open);

      await page.locator('#svPhotoBtn').click();
      await page.waitForFunction(() => {
        const modal = document.getElementById('svPhoto');
        const image = modal?.querySelector('img');
        return modal && !modal.hidden && image?.complete && image.naturalWidth > 0;
      });
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.getElementById('svPhoto')?.hidden);

      await page.locator('.sv-mode [data-m="eve"]').click();
      await page.waitForFunction(() => document.querySelector('.sv-mode [data-m="eve"]')?.getAttribute('aria-pressed') === 'true');
      await page.locator('.sv-mode [data-m="day"]').click();
      await page.waitForFunction(() => document.querySelector('.sv-mode [data-m="day"]')?.getAttribute('aria-pressed') === 'true');

      const canvas = page.locator('#seatView canvas');
      await canvas.scrollIntoViewIfNeeded();
      await page.waitForTimeout(500);
      const bounds = await canvas.boundingBox();
      if (!bounds) throw new Error('3D-canvas не виден');
      const yawBefore = await page.evaluate(() => window.__seatScene.yaw);
      await page.mouse.move(bounds.x + bounds.width * .55, bounds.y + bounds.height * .35);
      await page.mouse.down();
      await page.mouse.move(bounds.x + bounds.width * .55 + 52, bounds.y + bounds.height * .35 + 8, { steps: 8 });
      await page.mouse.up();
      const yawAfter = await page.evaluate(() => window.__seatScene.yaw);
      if (Math.abs(yawAfter - yawBefore) < .05) throw new Error('Осмотр перетаскиванием не сработал');

      await page.evaluate(() => window.__seatScene.overview());
      await page.waitForFunction(() => window.__seatScene.stats.animating === false, null, { timeout: 5000 });
      const camera = await page.evaluate(() => window.__seatScene.camera);
      const expected = [32, 29, 66];
      if (!expected.every((value, index) => Math.abs(camera[index] - value) < .001)) {
        throw new Error(`Камера не остановилась в конечной точке: ${camera.slice(0, 3).join(', ')}`);
      }
      await page.waitForTimeout(350);
      const settled = await page.evaluate(() => window.__seatScene.camera);
      if (settled.some((value, index) => Math.abs(value - camera[index]) > .001)) {
        throw new Error('Камера продолжает дрожать после завершения движения');
      }
      if (problems.length) throw new Error(problems.join('\n'));
      checks.push(label);
      console.log(`OK ${label}: место, схема, фото, свет, drag и остановка камеры`);
    } catch (error) {
      failures.push(`${label}\n${error.message}`);
      console.error(`FAIL ${label}\n${error.message}`);
      await page.screenshot({ path: path.join(screenshots, `scene-${viewport.name}.png`), fullPage: true }).catch(() => {});
    } finally {
      await context.close();
    }
  }
}

async function waitForPreview(preview, getPreviewError) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const previewError = getPreviewError();
    if (previewError) throw new Error(`Временный preview остановился: ${previewError}`);
    try {
      const response = await fetch(baseUrl, { redirect: 'follow' });
      const html = await response.text();
      if (response.ok && html.includes('Летний театр в парке Маяковского')) return;
      if (response.ok) throw new Error(`На адресе ${baseUrl} отвечает другой сайт; проверка остановлена`);
    } catch (error) {
      if (error.message.includes('другой сайт')) throw error;
    }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error('Временный preview не запустился за 15 секунд');
}

function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(error => error ? reject(error) : resolve(port));
    });
  });
}

function stopPreview(child) {
  if (!child || child.killed) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    child.kill('SIGTERM');
  }
}

(async () => {
  let preview;
  let browser;
  try {
    if (distMode) {
      let previewError = '';
      const port = await findFreePort();
      baseUrl = `http://127.0.0.1:${port}/letniy-teatr/`;
      base = new URL(baseUrl);
      preview = spawn(process.execPath, [
        path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort',
      ], { cwd: root, stdio: 'pipe' });
      preview.stdout.on('data', chunk => process.stdout.write(chunk));
      preview.stderr.on('data', chunk => {
        const text = String(chunk);
        previewError += text;
        process.stderr.write(text);
      });
      preview.on('exit', code => {
        if (code && !previewError) previewError = `код завершения ${code}`;
      });
      await waitForPreview(preview, () => previewError);
    }

    browser = await chromium.launch({ headless: true });
    console.log(`Проверка: ${base.href}`);
    console.log(`Временные снимки: ${screenshots}`);

    for (const viewport of viewports) {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        isMobile: viewport.mobile,
        hasTouch: viewport.mobile,
        deviceScaleFactor: 1,
        reducedMotion: 'reduce',
        locale: 'ru-RU',
      });
      for (const route of responsivePages) await checkPage(context, route, viewport.name, true);
      if (viewport.name !== 'desktop-wide') {
        for (const route of staticPages) {
          if (!responsivePages.includes(route)) await checkPage(context, route, viewport.name, false);
        }
      }
      await context.close();
    }
    await checkAllCards(browser);
    await checkScene(browser);
  } catch (error) {
    failures.push(`Запуск проверки\n${error.stack || error.message}`);
    console.error(error);
  } finally {
    if (browser) await browser.close();
    stopPreview(preview);
  }

  console.log(`\nИтог: ${checks.length} проверок успешно, ${failures.length} групп ошибок.`);
  if (failures.length) {
    console.error(`Снимки ошибок сохранены: ${screenshots}`);
    process.exitCode = 1;
  } else {
    rmSync(screenshots, { recursive: true, force: true });
    console.log('Барьер качества пройден. Временные снимки удалены.');
  }
})();
