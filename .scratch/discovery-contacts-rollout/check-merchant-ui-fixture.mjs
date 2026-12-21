import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

// All identities, addresses, coordinates and contact fields below are fictional
// test data. Every browser API request is intercepted; no source, tenant, Auth
// or RLS behaviour is claimed. No screenshots or downloaded CSV are retained.
const base = "http://localhost:3000";
const output = new URL("./merchant-ui-fixture-result.json", import.meta.url);
const checkedAt = "2026-12-03T12:00:00.000Z";
const digest = (value) => `sha256:${createHash("sha256").update(JSON.stringify(value)).digest("hex")}`;
const viewports = [[1440, 900], [1280, 720], [768, 1024], [390, 844], [360, 800]];
const result = {
  status: "RUNNING", startedAt: new Date().toISOString(),
  scope: "Explicit fictional public/member API and tile fixtures in the real Next UI; not real authentication, RLS, source coverage or buyer verification.",
  rawRecordsSaved: false, personalFieldsPrinted: false, screenshotsSaved: false,
  realCloudWrites: 0, scenarios: [],
};
let step = "launch browser";
let browser;

function fixtureRecords(mode) {
  return Array.from({ length: 23 }, (_, index) => {
    const label = String(index + 1).padStart(2, "0");
    const permitId = String(8100000 + index);
    return {
      id: `qa-fictional-opportunity-${label}`,
      organizationId: mode === "public" ? "public" : "qa-fictional-workspace",
      businessName: `QA Fictional Project ${label}`,
      address: `${100 + index} QA Fixture Street, Suite ${label}, Austin, TX 78701`,
      signal: "Tenant improvement", signalDate: "2026-12-02T10:00:00.000Z",
      distance: null, score: 99 - index, bucket: "HOT", scorePolicyVersion: "qa-fictional-policy",
      scoreBreakdown: null, sourceCount: 1, assigneeUserId: null, nextAction: null,
      nextActionDueAt: null, stage: "NEW", version: 1,
      latitude: 30.2672 + index * 0.0002, longitude: -97.7431 - index * 0.0002,
      evidence: [{
        signalId: `qa-fictional-signal-${label}`, source: "QA Fictional Permit Source",
        sourceKey: "austin.construction_permits.commercial", recordId: permitId,
        observedAt: checkedAt, publishedAt: "2026-12-02T10:00:00.000Z",
        url: `https://data.austintexas.gov/resource/3syk-w9eu.json?project_id=${permitId}`,
        rawHash: digest({ fixture: true, permitId }), license: "PUBLIC_DOMAIN",
        licenseUrl: "https://data.austintexas.gov/d/3syk-w9eu",
      }],
    };
  });
}

function merchantResult(record, index) {
  const label = String(index + 1).padStart(2, "0");
  const website = `https://merchant-${label}.example.com/`;
  const url = `${website}team`;
  const osm = {
    sourceKey: "merchant.osm", recordId: `node:${9100000 + index}`,
    url: `https://www.openstreetmap.org/node/${9100000 + index}`,
    observedAt: checkedAt, rawHash: digest({ fixture: true, index, source: "osm" }),
    license: "APPROVED", licenseUrl: "https://opendatacommons.org/licenses/odbl/1.0/",
    attribution: "© OpenStreetMap contributors · ODbL",
  };
  const official = {
    sourceKey: "merchant.official_website", recordId: digest(url), url,
    observedAt: checkedAt, rawHash: digest({ fixture: true, index, source: "official" }),
    license: "APPROVED", licenseUrl: url,
    attribution: "Public business facts from the merchant website",
  };
  const common = {
    opportunityId: record.id, businessName: record.businessName, address: record.address,
    merchantName: `QA Fictional Merchant ${label}`, website,
    status: "UNVERIFIED", permission: "PUBLIC_SOURCE", purchasingAuthority: "UNCONFIRMED",
  };
  return {
    opportunityId: record.id, state: "RELEVANT_PERSON", checkedAt,
    merchantName: common.merchantName, website, purchasingAuthority: "UNCONFIRMED",
    // Deliberately return the business channel first; the table must rank people.
    contacts: [
      { ...common, id: `${record.id}:merchant-business`, name: null, role: "Business contact", contactKind: "BUSINESS_CHANNEL", phone: `512-555-${String(100 + index).padStart(4, "0")}`, email: `office${label}@example.com`, provenance: osm },
      { ...common, id: `${record.id}:merchant-person`, name: `QA Fictional Person ${label}`, role: "Owner", contactKind: "PERSON", phone: null, email: `person${label}@example.com`, provenance: official },
    ],
    contactEvidence: [osm, official],
  };
}

function permitResult(record, index) {
  const proof = {
    sourceKey: record.evidence[0].sourceKey, recordId: record.evidence[0].recordId,
    url: record.evidence[0].url, observedAt: checkedAt,
    rawHash: digest({ fixture: true, index, source: "permit-contact" }), license: "PUBLIC_DOMAIN",
  };
  return {
    opportunityId: record.id, state: "FOUND", contactEvidence: [proof],
    contacts: [{
      id: `${record.id}:permit-applicant`, opportunityId: record.id,
      businessName: record.businessName, address: record.address,
      name: `QA Fictional Filing Agent ${String(index + 1).padStart(2, "0")}`,
      role: "Permit applicant", email: null, phone: "512-555-0199",
      status: index === 0 ? "SUPPRESSED" : "UNVERIFIED", permission: "PUBLIC_SOURCE", provenance: proof,
    }],
  };
}

async function scenario(mode) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  // This non-project cookie only requests the existing SESSION_PENDING display
  // path. It is not an Auth credential; all member APIs remain fixtures below.
  if (mode === "member") await context.addCookies([{ name: "sb-qa-auth-token", value: "fictional-display-hint-only", url: base }]);
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  const records = fixtureRecords(mode);
  const byId = new Map(records.map((record, index) => [record.id, { record, index }]));
  const attempts = [], completed = [], aborted = [], unexpectedApi = [], external = [];
  const requests = new Map();
  const pageErrors = [], consoleErrors = [];
  let publicReads = 0, memberReads = 0, permitBatches = 0, manualLookups = 0;
  const checks = [];
  page.on("pageerror", error => pageErrors.push(error.name));
  page.on("console", entry => { if (entry.type() === "error") consoleErrors.push(digest(entry.text())); });
  page.on("requestfinished", request => {
    if (requests.has(request)) completed.push(requests.get(request));
  });
  page.on("requestfailed", request => {
    if (requests.has(request)) aborted.push(requests.get(request));
  });
  await context.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname === "tile.openstreetmap.org") return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#f4f1e9"/></svg>' });
    if (url.origin !== base) {
      external.push(url.origin);
      return route.fulfill({ status: 204, body: "" });
    }
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (url.pathname === "/api/public-opportunities") {
      publicReads++;
      return json({ items: records, totalCount: 23, scope: "catalog", snapshotAt: checkedAt, sourceCount: 1, completedSources: 1, degradedSources: [], quarantined: 0, nextCursor: null, traceId: "qa-fictional-public" });
    }
    if (url.pathname === "/api/opportunities/discover") {
      memberReads++;
      return json({ items: records, state: "READY", scope: "discovery", snapshotAt: checkedAt, sourceHealth: [], organization: { name: "QA Fictional Workspace", role: "owner" }, traceId: "qa-fictional-member" });
    }
    if (url.pathname === "/api/merchant-contacts") {
      assert.equal(request.method(), "POST", "MERCHANT_FIXTURE_EXPECTS_POST");
      const body = request.postDataJSON();
      assert.ok(Array.isArray(body.opportunities), "MERCHANT_FIXTURE_EXPECTS_BATCH");
      assert.ok(body.opportunities.every(item => byId.has(item.id)), "MERCHANT_FIXTURE_UNEXPECTED_RECORD");
      const size = body.opportunities.length;
      attempts.push(size);
      requests.set(request, size);
      return json({ results: body.opportunities.map(item => {
        const { record, index } = byId.get(item.id);
        return merchantResult(record, index);
      }), traceId: "qa-fictional-merchant" });
    }
    if (url.pathname === "/api/permit-contacts") {
      permitBatches++;
      const body = request.postDataJSON();
      return json({ results: body.opportunities.map(item => {
        const found = byId.get(item.id);
        assert.ok(found, "PERMIT_FIXTURE_UNEXPECTED_RECORD");
        return permitResult(found.record, found.index);
      }), traceId: "qa-fictional-permit" });
    }
    if (url.pathname === "/api/public-business-contacts") {
      manualLookups++;
      return json({ state: "NO_MATCH", contacts: [], contactEvidence: [] });
    }
    if (url.pathname.startsWith("/api/")) {
      unexpectedApi.push(/^[a-z/-]+$/i.test(url.pathname) ? url.pathname : "redacted-api-path");
      return json({ code: "QA_FIXTURE_ROUTE_UNEXPECTED" }, 403);
    }
    return route.continue();
  });
  async function check(name, action) {
    step = `${mode}: ${name}`;
    await action();
    checks.push(name);
  }
  try {
    step = `${mode}: load real Next UI with intercepted fixtures`;
    await page.goto(`${base}/opportunities`, { waitUntil: "networkidle", timeout: 120000 });
    await check("23 opportunities automatically finish in three batches before opening Contacts", async () => {
      await page.waitForFunction(() => {
        const region = document.querySelector('[aria-label="Automatic buyer contact matching"]');
        return region?.textContent?.includes("23/23 opportunities") && region.textContent.includes("Public-source research checked");
      }, { timeout: 45000 });
      await page.waitForLoadState("networkidle");
      assert.deepEqual(completed, [10, 10, 3], "MERCHANT_FIXTURE_COMPLETED_BATCHES");
      assert.equal(await page.getByRole("tab", { name: "Discover", exact: true }).getAttribute("aria-selected"), "true");
      assert.equal(await page.locator("[data-opportunity-card]").count(), 20);
      assert.equal(mode === "public" ? memberReads : publicReads, 0, "MERCHANT_FIXTURE_SCOPE_FALLBACK");
    });
    await page.getByRole("tab", { name: "Contacts", exact: true }).click();
    const person = page.locator(`[data-contact-row="${records[0].id}:merchant-person"]`);
    const business = page.locator(`[data-contact-row="${records[0].id}:merchant-business"]`);
    await check("merchant people precede business channels and unconfirmed project contacts", async () => {
      await person.waitFor();
      await page.waitForFunction(() => document.querySelectorAll("[data-contact-row]").length === 66);
      assert.equal(await page.locator(`[data-contact-row="${records[22].id}:merchant-person"]`).count(),1,"MATCHED_PERSON_FROM_LATER_OPPORTUNITY_PAGE_IS_VISIBLE");
      assert.match(await page.locator("[data-contact-row]").first().getAttribute("data-contact-row"), /:merchant-person$/);
      assert.ok((await business.locator("summary").textContent()).includes("Business contact"));
      assert.ok(!(await business.textContent()).includes("Name not provided"));
      assert.ok((await page.locator(`[data-contact-row="${records[0].id}:permit-applicant"]`).textContent()).includes("Project contact · buyer unconfirmed"));
      assert.equal(await page.locator(`[data-contact-id="${records[0].id}:permit-applicant"]`).isDisabled(), true);
    });
    await check("keyboard details expose website candidate, authority and attributed license", async () => {
      const summary = business.locator("summary");
      await summary.focus();
      await page.keyboard.press("Enter");
      assert.equal(await business.locator("details").getAttribute("open"), "");
      assert.ok((await business.textContent()).includes("Website candidate"));
      assert.ok((await business.textContent()).includes("Unconfirmed for this purchase"));
      assert.ok((await business.textContent()).includes("© OpenStreetMap contributors · ODbL"));
      assert.equal(await business.getByRole("link", { name: /Website candidate/ }).getAttribute("href"), "https://merchant-01.example.com/");
      assert.ok(await business.locator('a[href="https://opendatacommons.org/licenses/odbl/1.0/"]').count());
    });
    await check("one selected fictional person exports attributed candidate fields without suppression", async () => {
      await person.locator('input[type="checkbox"]').check();
      const pending = page.waitForEvent("download");
      await page.getByRole("button", { name: "Export 1 selected contacts", exact: true }).click();
      const download = await pending;
      const csv = await readFile(await download.path(), "utf8");
      assert.ok(csv.startsWith("\uFEFF"));
      assert.equal(csv.split("\r\n").length, 2);
      assert.ok(csv.includes("Merchant,Website candidate,Contact kind,Purchasing authority,License URL,Attribution"));
      assert.ok(csv.includes("PERSON,UNCONFIRMED"));
      assert.ok(csv.includes("Public business facts from the merchant website"));
      assert.ok(!csv.includes("QA Fictional Filing Agent"));
      await download.delete();
    });
    await check("pagination and tab switches retain automatic research without request loops", async () => {
      const before = completed.length;
      await page.getByRole("navigation", { name: "Opportunity pages" }).getByRole("button", { name: "Next →", exact: true }).click();
      await page.waitForFunction(() => document.querySelectorAll("[data-contact-row]").length === 49);
      await page.getByRole("navigation", { name: "Opportunity pages" }).getByRole("button", { name: "← Previous", exact: true }).click();
      await page.waitForFunction(() => document.querySelectorAll("[data-contact-row]").length === 66);
      await page.getByRole("tab", { name: "Discover", exact: true }).click();
      await page.getByRole("tab", { name: "Contacts", exact: true }).click();
      await page.waitForLoadState("networkidle");
      assert.equal(completed.length, before, "MERCHANT_FIXTURE_REQUEST_LOOP");
      assert.equal(attempts.length - aborted.length, 3, "MERCHANT_FIXTURE_UNFINISHED_OR_DUPLICATE_REQUEST");
      assert.equal(manualLookups, 0);
    });
    const viewportResults = [];
    await check("five viewports preserve contact tables, keyboard drawer and reduced motion", async () => {
      for (const [width, height] of viewports) {
        await page.setViewportSize({ width, height });
        await page.getByRole("tab", { name: "Contacts", exact: true }).click();
        await page.evaluate(() => window.scrollTo(0, 0));
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "MERCHANT_FIXTURE_CONTACT_OVERFLOW");
        await page.getByRole("tab", { name: "Discover", exact: true }).click();
        const opener = page.getByRole("button", { name: `${records[0].businessName} opportunity`, exact: true });
        await opener.focus();
        await page.keyboard.press("Enter");
        const drawer = page.getByRole("dialog", { name: records[0].businessName, exact: true });
        await drawer.waitFor();
        assert.ok((await drawer.boundingBox()).width <= width);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "MERCHANT_FIXTURE_DRAWER_OVERFLOW");
        await drawer.getByRole("tab", { name: "Overview", exact: true }).focus();
        await page.keyboard.press("End");
        assert.equal(await drawer.getByRole("tab", { name: "Evidence", exact: true }).getAttribute("aria-selected"), "true");
        await page.keyboard.press("Home");
        await page.keyboard.press("ArrowRight");
        assert.equal(await drawer.getByRole("tab", { name: "Contact & email", exact: true }).getAttribute("aria-selected"), "true");
        await page.keyboard.press("Escape");
        await drawer.waitFor({ state: "hidden" });
        assert.equal(await opener.evaluate(element => element === document.activeElement), true, "MERCHANT_FIXTURE_DRAWER_FOCUS_RETURN");
        viewportResults.push({ width, height, contactOverflow: false, drawerOverflow: false, keyboardDrawer: true });
      }
      await page.emulateMedia({ reducedMotion: "reduce" });
      assert.equal(await page.evaluate(() => matchMedia("(prefers-reduced-motion:reduce)").matches), true);
      await page.getByRole("tab", { name: "Contacts", exact: true }).focus();
      await page.keyboard.press("Enter");
      assert.equal(await page.getByRole("tab", { name: "Contacts", exact: true }).getAttribute("aria-selected"), "true");
    });
    await page.waitForLoadState("networkidle");
    assert.equal(pageErrors.length, 0, "MERCHANT_FIXTURE_PAGE_ERRORS");
    assert.equal(consoleErrors.length, 0, "MERCHANT_FIXTURE_CONSOLE_ERRORS");
    assert.equal(unexpectedApi.length, 0, "MERCHANT_FIXTURE_UNEXPECTED_API");
    assert.equal(external.length, 0, "MERCHANT_FIXTURE_UNEXPECTED_EXTERNAL");
    result.scenarios.push({ mode, status: "PASS", fictionalOpportunityCount: 23, completedBatchSizes: completed, attemptedBatchSizes: attempts, abortedBatchSizes: aborted, publicReads, memberReads, permitBatches, manualLookups, checks, selectedExportRows: 1, viewports: viewportResults, pageErrors: 0, consoleErrors: 0, unexpectedApi: 0, externalRequests: 0 });
  } finally {
    await context.close();
  }
}

try {
  browser = await chromium.launch({ headless: true });
  await scenario("public");
  await scenario("member");
  result.status = "PASS";
} catch (error) {
  result.status = "FAIL";
  result.failureStep = step;
  result.errorName = error?.name ?? "UnknownError";
  result.errorHash = digest(String(error?.message ?? error));
  // Failure location is enough for debugging without serializing page content.
  result.failureLocation = String(error?.stack ?? "").split("\n").find(line => line.includes("check-merchant-ui-fixture.mjs"))?.trim();
  process.exitCode = 1;
} finally {
  result.finishedAt = new Date().toISOString();
  await browser?.close();
  await writeFile(output, JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify(result));
}
