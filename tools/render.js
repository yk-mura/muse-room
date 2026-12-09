// Renders HTML files in ../screens (and the asset sheet) to PNG with Playwright.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const targets = process.argv.slice(2);
  const browser = await chromium.launch();
  for (const t of targets) {
    const [file, w, h] = t.split(':');
    const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 2 });
    await page.goto('file://' + path.resolve(file));
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(150);
    const out = file.replace(/\.html$/, '.png');
    await page.screenshot({ path: out, fullPage: true });
    console.log('rendered', out);
    await page.close();
  }
  await browser.close();
})();
