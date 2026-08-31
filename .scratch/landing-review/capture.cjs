const { chromium } = require('/Users/chenzhijiang/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
  await page.locator('.demo-frame').scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  for (const stage of ['opportunity', 'project', 'survey', 'cleanup', 'mockup', 'pricing', 'proposal', 'signatures']) {
    await page.locator(`[data-demo-step="${stage}"]`).click();
    await page.waitForTimeout(stage === 'opportunity' ? 5000 : 750);
    await page.locator('#demo-stage').screenshot({ path: `/private/tmp/signflow-demo-${stage}.png` });
  }
  const targets = [
    ['map', '.feature-row:nth-child(1)'],
    ['survey', '.feature-row:nth-child(2)'],
    ['comparison', '.feature-row:nth-child(3)'],
    ['proposal', '.feature-row:nth-child(4)'],
    ['results', '#benefits']
  ];
  for (const [name, selector] of targets) {
    const target = page.locator(selector);
    await target.scrollIntoViewIfNeeded();
    await page.waitForTimeout(name === 'map' ? 5000 : 1300);
    await target.screenshot({ path: `/private/tmp/signflow-${name}.png` });
  }
  await page.close();
  await browser.close();
})().catch(error => { console.error(error); process.exit(1); });
