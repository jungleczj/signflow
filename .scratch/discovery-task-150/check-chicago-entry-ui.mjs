import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
const origin = "http://localhost:3000";
const source = await readFile(new URL("../../apps/web/src/lib/opportunities/source-attribution.ts", import.meta.url), "utf8");
const notice = source.match(/export const CHICAGO_DATA_NOTICE\s*=\s*"([^"]+)"/)[1];
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
const errors = [], writes = [], failures = [];
page.on("pageerror", () => errors.push("PAGE_ERROR"));
page.on("console", message => { if (message.type() === "error") errors.push("CONSOLE_ERROR"); });
page.on("request", request => { const u = new URL(request.url()); if (u.origin === origin && u.pathname.startsWith("/api/") && request.method() !== "GET") writes.push({ path: u.pathname, method: request.method() }); });
page.on("response", response => { const u = new URL(response.url()); if (u.origin === origin && response.status() >= 400) failures.push({ path: u.pathname, status: response.status() }); });
await page.route("https://tile.openstreetmap.org/**", route => route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#f4f1e9"/></svg>' }));
const result = { status: "RUNNING", observedAt: new Date().toISOString(), businessApisMocked: false, tilesIntercepted: true, piiOrCsvBodiesRetained: false, memberAuthorization: "UNVERIFIED_NOT_SIMULATED", newProjectOrOutreach: false };
let step = "actual database-backed APIs";
async function catalog(region, expected) {
 const q = new URLSearchParams({ scope: "catalog" }); if (region) q.set("region", region);
 const response = await page.request.get(`${origin}/api/public-opportunities?${q}`); assert.equal(response.status(), 200);
 const data = await response.json(); assert.equal(data.items.length, expected); assert.equal(data.totalCount, expected); assert.ok(data.items.every(x => !x.contacts.length)); return data.items;
}
try {
 await catalog(null, 8);
 await catalog("US:IL", 1);
 const chicago = await catalog("US:IL:CITY:CHICAGO", 1);
 assert.equal(chicago[0].discovery.facts.permitNumber, "101089416");
 assert.equal(chicago[0].discovery.signCheck.status, "AMBIGUOUS");
 assert.equal(chicago[0].discovery.identityStatus, "UNKNOWN");
 assert.equal(chicago[0].discovery.supplierSelection, "UNKNOWN");
 assert.equal(chicago[0].businessName, chicago[0].discovery.plannedUse);
 assert.equal(chicago[0].discovery.facts.sourceAgency, "Chicago Department of Buildings");
 await catalog("US:TX:CITY:AUSTIN", 2); await catalog("US:NY:CITY:NEW_YORK_CITY", 2); await catalog("US:TN:CITY:NASHVILLE_AND_DAVIDSON_COUNTY", 3);
 const response = await page.goto(`${origin}/opportunities?market=US%3AIL%3ACITY%3ACHICAGO`, { waitUntil: "domcontentloaded" }); assert.equal(response.status(), 200);
 const row = page.locator(`[data-opportunity-card="${chicago[0].id}"] button.opportunity-row`);
 await row.waitFor(); assert.equal(await page.locator("[data-opportunity-card]").count(), 1);
 const dialog = page.locator("dialog[open]"); const viewports = [];
 step = "five viewport real source statement";
 for (const [width, height] of [[1440,900],[1280,720],[768,1024],[390,844],[360,800]]) {
  await page.setViewportSize({ width, height });
  const nav = page.locator(width >= 768 ? ".sidebar" : ".mobile-nav").first(); assert.equal(await nav.isVisible(), true);
  await page.evaluate(() => scrollTo(0,0)); const before = await nav.boundingBox();
  await page.evaluate(() => scrollTo(0,document.documentElement.scrollHeight)); const after = await nav.boundingBox();
  assert.equal(Math.round(before.y),Math.round(after.y)); if (width < 768) assert.equal(Math.round(after.y+after.height),height);
  await row.press("Enter");
  const overview = dialog.getByRole("tab", { name: "Overview", exact: true }); await overview.waitFor(); await overview.focus(); await page.keyboard.press("End");
  assert.equal(await dialog.getByRole("tab", { name: "Evidence", exact: true }).getAttribute("aria-selected"),"true");
  const text = dialog.getByText(notice, { exact: true }); assert.equal(await text.count(),1); await text.scrollIntoViewIfNeeded();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),false);
  assert.equal(await dialog.evaluate(node => node.scrollWidth > node.clientWidth),false);
  await page.screenshot({ path: new URL(`./chicago-evidence-${width}x${height}.png`,import.meta.url).pathname });
  await page.keyboard.press("Escape"); assert.equal(await row.evaluate(node => node === document.activeElement),true);
  viewports.push({ width,height,overflow:false,noticeShownOnce:true,keyboardFocusRestored:true,fixedNavigation:true });
 }
 assert.equal(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches),true);
 step = "actual CSV download";
 const pending = page.waitForEvent("download"); await page.getByRole("button", { name: "Export filtered opportunities", exact: true }).click(); const download = await pending;
 const chunks=[]; for await (const chunk of await download.createReadStream()) chunks.push(chunk); const csv=Buffer.concat(chunks).toString("utf8");
 assert.ok(csv.split("\r\n")[0].endsWith(",Source attribution")); assert.equal(csv.split("\r\n").length,2); assert.ok(csv.includes(notice));
 assert.equal(csv.match(/This site provides applications/g).length,1);
 step = "default country catalog";
 await page.goto(`${origin}/opportunities`, { waitUntil:"domcontentloaded" }); await page.waitForFunction(() => document.querySelectorAll("[data-opportunity-card]").length===8);
 assert.equal(await page.getByRole("combobox", { name:"Search states and cities" }).inputValue(),"All registered regions");
 assert.deepEqual(errors,[]); assert.deepEqual(failures,[]); assert.deepEqual(writes,[]);
 Object.assign(result,{ status:"PASS",defaultCountryCount:8,chicagoAndIllinoisCount:1,otherRegionsUnchanged:true,anonymousContacts:0,sourceAttributionMatchesReviewedTerms:true,csvRows:1,csvAttributionOnce:true,viewports,reducedMotion:true,consoleErrors:0,writes:0 });
} catch(error) { Object.assign(result,{ status:"FAIL",step,failure:error instanceof assert.AssertionError?error.message:error.name,errors,failures,writes }); throw error; }
finally { await writeFile(new URL("./chicago-entry-ui-result.json",import.meta.url),JSON.stringify(result,null,2)); console.log(JSON.stringify(result)); await browser.close(); }
