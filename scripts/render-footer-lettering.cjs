const { chromium } = require('playwright');
const { readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const fontUrl = name => `data:font/woff2;base64,${readFileSync(path.join(root, 'fonts', name)).toString('base64')}`;

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(`<style>
      @font-face{font-family:Caveat;src:url('${fontUrl('Caveat-500-cyrillic.woff2')}') format('woff2');font-weight:500}
      @font-face{font-family:Oswald;src:url('${fontUrl('Oswald-600-cyrillic.woff2')}') format('woff2');font-weight:600}
    </style><canvas id="lettering" width="1200" height="260"></canvas>`);
    const data = await page.evaluate(async () => {
      await Promise.all([
        document.fonts.load('500 140px Caveat', 'летний'),
        document.fonts.load('600 112px Oswald', 'ТЕАТР'),
      ]);
      await document.fonts.ready;
      const canvas = document.getElementById('lettering');
      const g = canvas.getContext('2d');
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.fillStyle = '#FFFDF5';
      g.textBaseline = 'alphabetic';
      g.font = '500 140px Caveat';
      const scriptWidth = g.measureText('летний').width;
      g.fillText('летний', 20, 184);
      g.font = '600 112px Oswald';
      g.fillText('ТЕАТР', 20 + scriptWidth + 30, 184);
      return { data: canvas.toDataURL('image/png'), scriptWidth };
    });
    const output = path.join(root, 'references', 'footer-lettering-exact.png');
    writeFileSync(output, Buffer.from(data.data.split(',')[1], 'base64'));
    console.log(output, data.scriptWidth);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
