const { chromium } = require('/Users/chenzhijiang/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 760, height: 980 }, deviceScaleFactor: 2 });
  await page.goto('file:///Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/landing-review/proposal.html', { waitUntil: 'load' });
  await page.screenshot({ path: 'prototypes/signflow-landing-page/assets/proposal-template-page.png' });
  await browser.close();
})().catch(error => { console.error(error); process.exit(1); });
