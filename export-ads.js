const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const ADS_DIR = path.join(__dirname, 'jacobus-ads');
const OUT_DIR = path.join(__dirname, 'jacobus-ads-png');

fs.mkdirSync(OUT_DIR, { recursive: true });

const files = [];
for (const angle of fs.readdirSync(ADS_DIR).sort()) {
  const anglePath = path.join(ADS_DIR, angle);
  if (!fs.statSync(anglePath).isDirectory()) continue;
  for (const file of fs.readdirSync(anglePath).sort()) {
    if (file.endsWith('.html')) {
      files.push({ angle, file, full: path.join(anglePath, file) });
    }
  }
}

(async () => {
  const browser = await puppeteer.launch({
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
    headless: true,
  });
  const page = await browser.newPage();
  // 2x device scale = 540px div renders at 1080x1080 output
  await page.setViewport({ width: 800, height: 800, deviceScaleFactor: 2 });

  for (const { angle, file, full } of files) {
    const url = 'file://' + full;
    await page.goto(url, { waitUntil: 'networkidle0' });

    // Get the bounding box of the .ad element (540x540)
    const adEl = await page.$('.ad');
    if (!adEl) { console.warn('No .ad element in', file); continue; }
    const box = await adEl.boundingBox();

    const outName = file.replace('.html', '.png');
    const outPath = path.join(OUT_DIR, angle + '_' + outName);

    await page.screenshot({
      path: outPath,
      clip: {
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
      },
    });
    console.log('✓', angle + '/' + file, '→', outName);
  }

  await browser.close();
  console.log(`\nDone — ${files.length} PNGs in ${OUT_DIR}`);
})();
