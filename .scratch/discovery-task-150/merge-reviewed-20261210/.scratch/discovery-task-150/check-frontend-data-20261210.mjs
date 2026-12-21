import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const origin = process.env.DISCOVERY_CHECK_ORIGIN ?? 'http://localhost:3000';
const label = process.env.DISCOVERY_CHECK_LABEL ?? 'local';
assert.match(label, /^[a-z0-9-]+$/);
const dir = `.scratch/discovery-task-150/frontend-data-${label}-20261210`;
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ headless: true,
  ...(process.env.DISCOVERY_BROWSER_PROXY ? { proxy: { server: process.env.DISCOVERY_BROWSER_PROXY } } : {}) });
const page = await browser.newPage();
const errors = [], writes = [], checks = [];
page.on('pageerror', () => errors.push('PAGE_ERROR'));
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE_ERROR'); });
page.on('request', r => { if (new URL(r.url()).origin === origin && r.method() !== 'GET') writes.push(r.method()); });
const result = { origin, purpose: 'actual anonymous archive→API→page', businessDataMocked: false, memberContactView: 'NOT_VERIFIED' };
try {
  for (const [width, height] of [[1440,900],[1280,720],[768,1024],[390,844],[360,800]]) {
    await page.setViewportSize({ width, height });
    const r = await page.goto(`${origin}/opportunities?market=US%3AND%3ACITY%3AFARGO&view=list`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    assert.equal(r.status(), 200);
    await page.locator('[data-opportunity-card]').first().waitFor({ timeout: 45000 });
    assert.equal(await page.locator('[data-opportunity-card]').count(), 1);
    await page.getByText('PickUp USA Fitness', { exact: false }).first().waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: `${dir}/${width}x${height}.png` });
    checks.push({ width, height, cards: 1, horizontalOverflow: false });
  }
  const aggregates = await page.evaluate(async () => {
    const output = [];
    for (const region of ['US', 'US:ND:CITY:FARGO']) {
      const r = await fetch(`/api/public-opportunities?scope=catalog&region=${encodeURIComponent(region)}`);
      const d = await r.json();
      output.push({ region, status: r.status, total: d.totalCount,
        hasNewRecord: d.items?.some(x => x.id === 'discovery:32'),
        contactValues: d.items?.reduce((n,x) => n + (x.contacts?.length ?? 0), 0) });
    }
    return output;
  });
  for (const a of aggregates) { assert.equal(a.status, 200); assert.equal(a.hasNewRecord, true); assert.equal(a.contactValues, 0); }
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement !== document.body), true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true);
  assert.deepEqual(errors, []); assert.deepEqual(writes, []);
  Object.assign(result, { outcome: 'PASS', checks, aggregates, keyboardFocus: true, reducedMotion: true, errors, writes });
} catch (e) {
  Object.assign(result, { outcome: 'FAIL', reason: e.name, checks, errors, writes }); process.exitCode = 1;
} finally {
  await writeFile(`${dir}/result.json`, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result)); await browser.close();
}
