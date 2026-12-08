const { chromium } = require('playwright');
const { spawn, spawnSync } = require('node:child_process');
const { mkdirSync } = require('node:fs');
const path = require('node:path');
const net = require('node:net');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'verification');
mkdirSync(output, { recursive: true });
const prefix = process.env.CAPTURE_PREFIX || 'before';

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

async function capturePage(browser, base, config) {
  const page = await browser.newPage({
    viewport: { width: config.width, height: config.height },
    isMobile: config.mobile,
    hasTouch: config.mobile,
    reducedMotion: 'reduce',
    locale: 'ru-RU',
  });
  const problems = [];
  page.on('pageerror', error => problems.push(`JavaScript: ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error') problems.push(`Консоль: ${message.text()}`);
  });
  page.on('requestfailed', request => {
    if (request.failure()?.errorText !== 'net::ERR_ABORTED') {
      problems.push(`Запрос: ${request.url()} (${request.failure()?.errorText})`);
    }
  });
  page.on('response', response => {
    if (response.status() >= 400) problems.push(`HTTP ${response.status()}: ${response.url()}`);
  });

  try {
    await page.goto(`${base}?capture=1&art=2`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => window.__SCENE_READY__ === true, null, { timeout: 45000 });
    await page.evaluate(() => document.fonts.ready);
    await page.locator('#gl').screenshot({ path: path.join(output, `hero-${config.name}.png`) });
    await page.locator('.gatewall').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => {
      const image = document.querySelector('.gatewall img');
      return image && image.complete && image.naturalWidth > 0;
    });
    await page.locator('.gatewall').screenshot({ path: path.join(output, `footer-${config.name}.png`) });
    await page.addStyleTag({ content: '#hdr{visibility:hidden!important}' });
    await page.locator('#seatView').scrollIntoViewIfNeeded();
    await page.waitForTimeout(350);
    await page.locator('#seatView').screenshot({ path: path.join(output, `scene-${prefix}-seat-${config.name}.png`) });
    await page.evaluate(() => window.__seatScene.overview());
    await page.waitForTimeout(350);
    await page.locator('#seatView').screenshot({ path: path.join(output, `scene-${prefix}-overview-${config.name}.png`) });
    await page.evaluate(() => window.__seatScene.stageView());
    await page.waitForTimeout(350);
    await page.locator('#seatView').screenshot({ path: path.join(output, `scene-${prefix}-stage-${config.name}.png`) });
    const stableFrame = await page.evaluate(() => window.__seatScene.capture() === window.__seatScene.capture());
    if (!stableFrame) throw new Error(`${config.name}: кадр сцены меняется при неподвижной камере`);
    if (config.name === 'desktop') {
      await page.locator('.sv-mode [data-m="eve"]').click();
      await page.locator('#seatView').screenshot({ path: path.join(output, `scene-${prefix}-stage-eve-desktop.png`) });
      await page.locator('.sv-mode [data-m="day"]').click();
    }
    if (config.name === 'desktop') {
      await page.evaluate(() => window.__seatScene.inspect([0, 5.3, 32], [0, 4.0, -.8]));
      await page.waitForTimeout(350);
      await page.locator('#seatView').screenshot({ path: path.join(output, `scene-${prefix}-front-desktop.png`) });
      await page.evaluate(() => window.__seatScene.inspect([17, 10, 16], [0, 1.8, 41]));
      await page.waitForTimeout(350);
      await page.locator('#seatView').screenshot({ path: path.join(output, `scene-${prefix}-rear-desktop.png`) });
      await page.evaluate(() => window.__seatScene.inspect([30, 10, 5], [0, 4.0, -1.5]));
      await page.waitForTimeout(350);
      await page.locator('#seatView').screenshot({ path: path.join(output, `scene-${prefix}-side-desktop.png`) });
    }
    const stats = await page.evaluate(() => ({
      scene: window.__seatScene.stats,
      orientation: window.__seatScene.orientationAudit,
      overflow: document.documentElement.scrollWidth - innerWidth,
    }));
    console.log(config.name, JSON.stringify(stats));
    if (stats.overflow > 1) problems.push(`Горизонтальное переполнение: ${stats.overflow}px`);
    if (problems.length) throw new Error(problems.join('\n'));
  } finally {
    await page.close();
  }
}

(async () => {
  let preview;
  let browser;
  try {
    const port = await findFreePort();
    const origin = `http://127.0.0.1:${port}`;
    const base = `${origin}/letniy-teatr/`;
    let previewError = '';
    preview = spawn(process.execPath, [
      path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort',
    ], { cwd: root, stdio: 'pipe' });
    preview.stderr.on('data', chunk => { previewError += String(chunk); });
    preview.on('exit', code => { if (code && !previewError) previewError = `код ${code}`; });

    let ready = false;
    for (let attempt = 0; attempt < 60; attempt += 1) {
      if (previewError) throw new Error(previewError);
      try {
        const response = await fetch(base);
        const html = await response.text();
        if (response.ok && html.includes('Летний театр в парке Маяковского')) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    if (!ready) throw new Error('Собственный preview не запустился');

    browser = await chromium.launch({ headless: true });
    console.log(`Снимки сборки: ${base}`);
    for (const config of [
      { name: 'wide', width: 1907, height: 928, mobile: false },
      { name: 'desktop', width: 1440, height: 1000, mobile: false },
      { name: 'mobile', width: 375, height: 812, mobile: true },
    ]) {
      await capturePage(browser, base, config);
    }
  } finally {
    if (browser) await browser.close();
    stopPreview(preview);
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
