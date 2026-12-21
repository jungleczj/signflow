const assert = require('node:assert/strict');
const { chromium } = require('/Users/chenzhijiang/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const viewports = [
  { name: 'desktop-wide', width: 1440, height: 900 },
  { name: 'desktop-compact', width: 1280, height: 720 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile-large', width: 390, height: 844 },
  { name: 'mobile-small', width: 360, height: 800 },
];

(async () => {
  const browser = await chromium.launch({ headless: true });
  const results = [];

  for (const viewport of viewports) {
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });

    const dimensions = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    assert.equal(dimensions.scrollWidth, dimensions.clientWidth, `${viewport.name}: horizontal overflow`);
    assert.deepEqual(errors, [], `${viewport.name}: console/page errors`);
    assert.equal(await page.locator('h1').innerText(), 'Find and win more signage deals.');
    assert.equal(await page.locator('[data-demo-step]').count(), 8);

    const faq = page.locator('.faq-button').first();
    await faq.focus();
    await page.keyboard.press('Enter');
    assert.equal(await faq.getAttribute('aria-expanded'), 'true', `${viewport.name}: FAQ keyboard toggle`);

    if (viewport.width < 768) {
      const menuButton = page.locator('#menu-button');
      await menuButton.focus();
      await page.keyboard.press('Enter');
      assert.equal(await menuButton.getAttribute('aria-expanded'), 'true', `${viewport.name}: mobile menu keyboard toggle`);
    }

    results.push({ ...viewport, horizontalOverflow: 0, consoleErrors: 0, keyboardPaths: 'PASS' });
    await page.close();
  }

  const reducedPage = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  await reducedPage.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
  assert.equal(await reducedPage.locator('#demo-play').getAttribute('aria-pressed'), 'false');
  await reducedPage.locator('#benefits').scrollIntoViewIfNeeded();
  assert.deepEqual(await reducedPage.locator('[data-count-up]').allInnerTexts(), ['10+ hrs', '30% more', '$200k+']);
  await reducedPage.close();

  console.log(JSON.stringify({ status: 'PASS', viewports: results, reducedMotion: 'PASS' }, null, 2));
  await browser.close();
})().catch(error => {
  console.error(error);
  process.exit(1);
});
