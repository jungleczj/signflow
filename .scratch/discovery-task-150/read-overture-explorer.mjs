// Official public Explorer UI only. No authentication, private APIs or installs.
import { chromium } from 'playwright';
import { mkdir, writeFile, chmod, stat } from 'node:fs/promises';
import assert from 'node:assert/strict';
const root = new URL('../../private/discovery-contact-review-20261205/overture-cannon-explorer-20261207/', import.meta.url);
const reportFile = new URL('./overture-explorer-download-result.json', import.meta.url);
const result = { method: 'OFFICIAL_PUBLIC_EXPLORER_DOWNLOAD_UI', outcome: 'RUNNING', cloudWrites: 0, qualifiedContacts: 0, sourceFamily: 'OVERTURE' };
const center = [-97.75518464, 30.18458905]; // Original plan-review point, not geocoder substitution.
const url = `https://explore.overturemaps.org/?layers=place-all-circle&mode=explore#18/${center[1]}/${center[0]}`;
const browser = await chromium.launch({ headless: true, proxy: { server: 'http://127.0.0.1:7897' } });
const context = await browser.newContext({ viewport: { width: 900, height: 700 }, acceptDownloads: true,
  userAgent: 'Mozilla/5.0 (compatible; SignFlow-public-source-review/1.0) Chrome/142.0.0.0 Safari/537.36' });
const page = await context.newPage();
const priorPageRequests = 55; // First UI-only check: no download was confirmed.
let requests = 0, prevented = 0, stop = null, dialogs = [], errors = [];
await context.route('**/*', route => {
  const request = route.request(); requests++;
  if (stop || requests + priorPageRequests > 220 || !['GET', 'HEAD', 'OPTIONS'].includes(request.method())) {
    prevented++; return route.abort();
  }
  return route.continue();
});
page.on('response', response => {
  if ([401, 403, 429].includes(response.status())) stop = `SOURCE_HTTP_${response.status()}`;
});
page.on('pageerror', error => errors.push(error.name));
page.on('dialog', async dialog => { dialogs.push(dialog.type()); await dialog.dismiss(); });
try {
  // A missing robots file is not a prohibition; an unavailable/denied file stops.
  const robots = await context.request.get('https://explore.overturemaps.org/robots.txt', { maxRedirects: 0, timeout: 20000 });
  result.robotsStatus = robots.status();
  if (robots.status() !== 404) throw new Error('ROBOTS_REVIEW_REQUIRED');
  const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 35000 });
  result.pageStatus = response.status(); assert.equal(response.status(), 200);
  const downloadButton = page.getByRole('button', { name: 'Download visible layers', exact: true });
  await downloadButton.waitFor({ timeout: 30000 });
  await downloadButton.click({ timeout: 15000 });
  const dialog = page.getByRole('dialog', { name: 'Confirm Download', exact: true });
  await dialog.waitFor({ timeout: 15000 });
  const bbox = await dialog.getByTestId('download-dialog-bbox').innerText();
  const values = bbox.match(/-?\d+\.\d+/g)?.map(Number);
  assert.equal(values?.length, 4, 'SOURCE_BOUNDS_NOT_OBSERVED');
  assert.ok(values[0] <= center[0] && values[2] >= center[0] && values[1] <= center[1] && values[3] >= center[1], 'SOURCE_BOUNDS_MISMATCH');
  assert.ok((values[2]-values[0])*(values[3]-values[1]) < 0.0002, 'SOURCE_BOUNDS_TOO_LARGE');
  const selected = await dialog.getByRole('checkbox').evaluateAll(items => items.map(item => item.getAttribute('aria-label')));
  assert.deepEqual(selected, ['Place'], 'UNEXPECTED_DOWNLOAD_LAYERS');
  if (stop) throw new Error(stop);
  Object.assign(result, { sourceUrl: url, bboxLabel: bbox, selectedLayers: selected });
  const downloaded = page.waitForEvent('download', { timeout: 70000 }).then(
    download => ({ download }), error => ({ error: error.name }));
  await dialog.getByRole('button', { name: 'Download', exact: true }).click();
  const received = await downloaded;
  if (received.error) throw new Error('PUBLIC_EXPORT_NOT_RECEIVED');
  const download = received.download;
  if (stop || prevented) { await download.cancel(); throw new Error(stop || 'SOURCE_REQUEST_BUDGET_EXHAUSTED'); }
  await mkdir(root, { recursive: false, mode: 0o700 });
  const zip = new URL('official-export.zip', root);
  await download.saveAs(zip.pathname); await chmod(zip, 0o600);
  const info = await stat(zip); assert.ok(info.size <= 20_000_000, 'SOURCE_EXPORT_TOO_LARGE');
  Object.assign(result, { outcome: 'DOWNLOADED_PENDING_CONTENT_REVIEW', exportBytes: info.size,
    archiveName: download.suggestedFilename(), snapshotPath: zip.pathname });
} catch (error) { result.outcome = 'STOPPED'; result.reason = stop || (error.name === 'TimeoutError' ? 'PUBLIC_UI_TIMEOUT' : error.message); }
finally {
  Object.assign(result, { pageRequests: requests, priorPageRequests, cumulativePageRequests: requests + priorPageRequests, preventedRequests: prevented, dialogs, pageErrorTypes: errors,
    contactValidation: 'NOT_RUN', buyerAuthority: 'UNKNOWN', writes: 0 });
  await writeFile(reportFile, JSON.stringify(result, null, 2)); await browser.close();
}
console.log(JSON.stringify(result));
