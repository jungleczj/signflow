import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';

const out = new URL('.', import.meta.url).pathname;
const base = 'http://localhost:3000';
const browser = await chromium.launch({ headless: true });
const checks = [];
const evidence = {
  signalId: 'test-signal', source: 'QA Fixture Source', sourceKey: 'test.public',
  recordId: 'test-record', observedAt: '2026-12-03T10:00:00.000Z',
  publishedAt: '2026-12-02T10:00:00.000Z', url: 'https://example.com/source',
  rawHash: 'sha256:' + 'a'.repeat(64), license: 'PUBLIC_DOMAIN',
};
const record = {
  id: '41', organizationId: '7', businessName: 'QA Member Storefront',
  address: '100 Test St, Austin, TX 78701', signal: 'Tenant improvement',
  signalDate: '2026-12-02T10:00:00.000Z', distance: null, score: 61,
  bucket: 'REVIEW', scorePolicyVersion: 'phase1-v2', scoreBreakdown: null,
  sourceCount: 1, assigneeUserId: null, nextAction: null, nextActionDueAt: null,
  stage: 'NEW', version: 1, latitude: 30.2672, longitude: -97.7431,
  evidence: [evidence],
};
const empty = {
  scope: 'discovery', state: 'SOURCE_DEGRADED', items: [], sourceHealth: [],
  organization: { name: 'QA Fixture Workspace', role: 'owner' },
  snapshotAt: '2026-12-03T10:00:00.000Z', traceId: 'qa-member-read',
};

try {
  for (const mode of ['fresh-readback', 'still-empty', 'refresh-failed', 'read-failed', 'readback-invalid', 'manual-partial']) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    // A non-project cookie triggers only the documented SESSION_PENDING SSR
    // hint. It contains no token and cannot authorize Supabase or any API.
    // All member/source responses below are explicitly intercepted fixtures.
    await context.addCookies([{ name: 'sb-qa-auth-token', value: 'pending-display-hint-only', url: base }]);
    const page = await context.newPage();
    let synced = false, posts = 0, reads = 0, publicReads = 0;
    const errors = [], unexpected = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({
      contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#f4f1e9"/></svg>',
    }));
    await page.route('**/api/public-opportunities?**', route => {
      publicReads++;
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: [], totalCount: 0, degradedSources: [], nextCursor: null }) });
    });
    await page.route('**/api/opportunities/discover', route => {
      reads++;
      if (mode === 'readback-invalid' && synced)
        return route.fulfill({ contentType: 'application/json', body: 'not-json' });
      const showRecord = (synced && mode === 'fresh-readback') || mode === 'manual-partial';
      return route.fulfill({
        status: mode === 'read-failed' ? 502 : 200,
        contentType: 'application/json',
        body: JSON.stringify(mode === 'read-failed' ? { code: 'DISCOVERY_QUERY_FAILED', traceId: 'qa-error' } : {
          ...empty, items: showRecord ? [record] : [],
          state: showRecord ? 'READY' : empty.state,
        }),
      });
    });
    await page.route('**/api/sources/sync?mode=recent', async route => {
      posts++;
      assert.equal(route.request().method(), 'POST');
      synced = true;
      await route.fulfill({
        status: mode === 'refresh-failed' ? 502 : mode === 'manual-partial' ? 202 : 200,
        contentType: 'application/json',
        body: JSON.stringify(mode === 'refresh-failed' ? { code: 'SOURCE_SYNC_FAILED' } : { hasMoreSources: mode === 'manual-partial' ? 2 : 0, opportunitiesCreated: mode === 'fresh-readback' ? 1 : 0 }),
      });
    });
    page.on('request', request => {
      if (request.method() !== 'GET' && !request.url().includes('/api/sources/sync?mode=recent')) unexpected.push(request.url());
    });
    await page.goto(base + '/opportunities', { waitUntil: 'networkidle' });
    if (mode === 'fresh-readback') {
      await page.locator('[data-opportunity-card]').waitFor();
      assert.equal(await page.locator('[data-opportunity-card]').count(), 1);
      await page.getByRole('tab', { name: 'Contacts', exact: true }).click();
      await page.getByRole('tab', { name: 'Discover', exact: true }).click();
      await page.screenshot({ path: out + 'empty-list-member-readback.png' });
      for (const [width, height] of [[1440,900],[1280,720],[768,1024],[390,844],[360,800]]) {
        await page.setViewportSize({ width, height });
        assert.equal(await page.locator('[data-opportunity-card]').isVisible(), true);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        await page.screenshot({ path: out + `empty-list-member-${width}x${height}.png` });
      }
    } else if (mode === 'refresh-failed') {
      await page.getByText(/Recent opportunities could not be refreshed/).waitFor();
    } else if (mode === 'read-failed' || mode === 'readback-invalid') {
      await page.getByRole('alert', { name: 'Opportunity query failed', exact: true }).waitFor();
    } else if (mode === 'manual-partial') {
      await page.locator('[data-opportunity-card]').waitFor();
      assert.equal(posts, 0, 'existing records should not auto-refresh');
      await page.getByRole('button', { name: 'Refresh opportunities', exact: true }).click();
      await page.getByText(/some updates remain incomplete/).waitFor();
      await page.waitForLoadState('networkidle');
      assert.equal(await page.getByText(/some updates remain incomplete/).isVisible(), true);
    } else {
      await page.getByRole('alert', { name: 'Opportunity source degraded', exact: true }).waitFor();
    }
    await page.waitForLoadState('networkidle');
    assert.equal(posts, mode === 'read-failed' ? 0 : 1, `${mode}: repeated source refresh`);
    assert.equal(publicReads, 0, `${mode}: hidden public fallback`);
    assert.deepEqual(errors, []);
    assert.deepEqual(unexpected, []);
    checks.push({ mode, reads, posts, publicReads, cards: await page.locator('[data-opportunity-card]').count(), pageErrors: errors.length });
    await context.close();
  }
  const result = { at: new Date().toISOString(), status: 'PASS', scope: 'Explicit SSR/API/tile fixtures. No real authentication or tenant mutation.', checks };
  await writeFile(out + 'empty-list-member-browser.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
