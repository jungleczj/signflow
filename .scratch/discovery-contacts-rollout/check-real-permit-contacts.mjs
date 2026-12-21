import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const out = new URL('.', import.meta.url).pathname;
const defaultPage = process.argv.includes('--default-page');
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const errors = [], consoleErrors = [], writes = [];
let batches = 0, completedBatches = 0, lastResults = [], apiStatus = 0;
page.on('pageerror', error => errors.push(error.message));
page.on('console', entry => { if (entry.type() === 'error') consoleErrors.push(entry.text()); });
page.on('request', request => {
  if (request.url().endsWith('/api/permit-contacts')) batches++;
  if (request.method() !== 'GET' && !request.url().endsWith('/api/permit-contacts')) writes.push(new URL(request.url()).pathname);
});
page.on('response', async response => {
  if (response.url().endsWith('/api/permit-contacts')) {
    apiStatus = response.status();
    const body = await response.json();
    lastResults = body.results ?? [];
    completedBatches++;
  }
});
// Only map tiles are intercepted. Public opportunities and permit contact APIs
// use their actual runtime and official city responses; no PII is logged/saved.
await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>' }));
try {
  await page.goto('http://localhost:3000/opportunities?tab=contacts' + (defaultPage ? '' : '&signalType=TENANT_IMPROVEMENT'), { waitUntil: 'networkidle' });
  await page.locator('[data-contact-row]').first().waitFor({ timeout: 45000 });
  await page.getByRole('region', { name: 'Contacts', exact: true }).getByText('Loading contacts…', { exact: true }).waitFor({ state: 'hidden' });
  const count = await page.locator('[data-contact-row]').count();
  const contacts = lastResults.flatMap(result => result.contacts);
  assert.equal(apiStatus, 200);
  assert.ok(count > 0);
  assert.equal(count, contacts.length);
  assert.ok(contacts.some(contact => contact.phone));
  assert.ok(contacts.every(contact => contact.email === null && contact.status === 'UNVERIFIED' && (/^(Permit applicant|Permit contractor)/.test(contact.role) || contact.role === 'Associated organization (relationship unverified)')));
  assert.ok(contacts.every(contact => /^https:\/\/data\.austintexas\.gov\/resource\/(?:3syk-w9eu\.json\?project_id|8wgz-z8nv\.json\?permit_id)=\d+$/.test(contact.provenance.url)));
  assert.equal(completedBatches, 1);
  const initialBatches = batches;
  const phoneContact = contacts.find(contact => contact.phone);
  const first = page.locator(`[data-contact-row=${JSON.stringify(phoneContact.id)}]`);
  await first.locator('input[type=checkbox]').check();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export 1 selected contacts', exact: true }).click();
  const download = await downloadPromise;
  const csv = await readFile(await download.path(), 'utf8');
  assert.ok(csv.startsWith('\uFEFF'));
  assert.equal(csv.split('\r\n').length - 1, 1);
  assert.ok(contacts.some(contact => contact.phone && csv.includes(contact.phone)));
  assert.ok(csv.includes('Permit applicant') || csv.includes('Permit contractor'));
  await page.getByRole('tab', { name: 'Discover', exact: true }).click();
  await page.getByRole('tab', { name: 'Contacts', exact: true }).click();
  await page.waitForLoadState('networkidle');
  assert.equal(batches, initialBatches, 'cached contact evidence must prevent a request loop');
  const viewports = [];
  for (const [width, height] of [[1440,900],[1280,720],[768,1024],[390,844],[360,800]]) {
    await page.setViewportSize({ width, height });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.equal(await page.locator('[data-contact-row]').count(), count);
    viewports.push({ width, height, overflow: false });
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(consoleErrors, []);
  assert.deepEqual(writes, []);
  const result = { at: new Date().toISOString(), status: 'PASS', contactApiStatus: apiStatus, visibleContacts: count, contactsWithPhone: contacts.filter(contact => contact.phone).length, contactsWithEmail: contacts.filter(contact => contact.email).length, batches, completedBatches, selectedExportRows: 1, viewports, errors, consoleErrors, mutations: writes, scope: 'Actual public catalog -> official permit contact API -> visible rows -> selected CSV. Map tiles only intercepted. No Auth impersonation, tenant writes, PII logs or screenshots.' };
  await writeFile(out + (defaultPage ? 'real-permit-contacts-default-ui.json' : 'real-permit-contacts-ui.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
