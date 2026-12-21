import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";

const origin = "http://localhost:3000";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
const errors = [], writes = [], failures = [];
page.on("pageerror", () => errors.push("PAGE_ERROR"));
page.on("console", message => { if (message.type() === "error") errors.push("CONSOLE_ERROR"); });
page.on("request", request => {
 const url = new URL(request.url());
 if (url.origin === origin && url.pathname.startsWith("/api/") && request.method() !== "GET") writes.push({ path: url.pathname, method: request.method() });
});
page.on("response", response => {
 const url = new URL(response.url());
 if (url.origin === origin && response.status() >= 400) failures.push({ path: url.pathname, status: response.status() });
});
// Business APIs remain real. Only map tile visuals are isolated from third-party transport.
await page.route("https://tile.openstreetmap.org/**", route => route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#f4f1e9"/></svg>' }));
const result = { status: "RUNNING", observedAt: new Date().toISOString(), businessApisMocked: false, tilesIntercepted: true, piiOrCsvBodiesRetained: false, memberAuthorization: "UNVERIFIED_NOT_SIMULATED", writes: 0 };
let step = "actual database-backed API";
async function catalog(region, expected) {
 const query = new URLSearchParams({ scope: "catalog" }); if (region) query.set("region", region);
 const response = await page.request.get(`${origin}/api/public-opportunities?${query}`);
 assert.equal(response.status(), 200);
 const data = await response.json();
 assert.equal(data.items.length, expected); assert.equal(data.totalCount, expected);
 assert.ok(data.items.every(item => item.contacts.length === 0));
 return data.items;
}
try {
 await catalog(null, 11); await catalog("US:WA", 3);
 const seattle = await catalog("US:WA:CITY:SEATTLE", 3);
 const dahlia = seattle.find(item => item.discovery.facts.permitNumber === "7170560-CN");
 assert.ok(dahlia); assert.equal(dahlia.businessName, "Dahlia Press");
 assert.equal(dahlia.discovery.identityStatus, "VERIFIED");
 assert.equal(dahlia.discovery.facts.websiteUrl, "https://www.dahliapress.com/");
 assert.equal(dahlia.discovery.facts.sourceAgency, "Seattle Department of Construction and Inspections");
 assert.ok(dahlia.address.includes("83 COLUMBIA ST"));
 assert.ok(seattle.every(item => item.discovery.supplierSelection === "UNKNOWN" && item.discovery.signCheck.status === "AMBIGUOUS"));
 await catalog("US:TX:CITY:AUSTIN", 2); await catalog("US:NY:CITY:NEW_YORK_CITY", 2);
 await catalog("US:TN:CITY:NASHVILLE_AND_DAVIDSON_COUNTY", 3); await catalog("US:IL:CITY:CHICAGO", 1);
 const response = await page.goto(`${origin}/opportunities?market=US%3AWA%3ACITY%3ASEATTLE`, { waitUntil: "domcontentloaded" });
 assert.equal(response.status(), 200);
 const row = page.locator(`[data-opportunity-card="${dahlia.id}"] button.opportunity-row`);
 await row.waitFor(); assert.equal(await page.locator("[data-opportunity-card]").count(), 3);
 const dialog = page.locator("dialog[open]");
 const viewports = []; step = "five viewport current source facts";
 for (const [width, height] of [[1440,900],[1280,720],[768,1024],[390,844],[360,800]]) {
  await page.setViewportSize({ width, height });
  const nav = page.locator(width >= 768 ? ".sidebar" : ".mobile-nav").first(); assert.equal(await nav.isVisible(), true);
  await page.evaluate(() => scrollTo(0,0)); const before = await nav.boundingBox();
  await page.evaluate(() => scrollTo(0,document.documentElement.scrollHeight)); const after = await nav.boundingBox();
  assert.equal(Math.round(before.y),Math.round(after.y));
  if (width < 768) assert.equal(Math.round(after.y+after.height),height);
  await row.press("Enter");
  const overview = dialog.getByRole("tab", { name: "Overview", exact: true });
  await overview.waitFor(); await overview.focus(); await page.keyboard.press("End");
  assert.equal(await dialog.getByRole("tab", { name: "Evidence", exact: true }).getAttribute("aria-selected"),"true");
  assert.ok((await dialog.innerText()).includes("7170560-CN"));
  assert.ok(!(await dialog.innerText()).includes("This site provides applications"));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),false);
  assert.equal(await dialog.evaluate(node => node.scrollWidth > node.clientWidth),false);
  await page.screenshot({ path: new URL(`./seattle-evidence-${width}x${height}.png`,import.meta.url).pathname });
  await page.keyboard.press("Escape");
  assert.equal(await row.evaluate(node => node === document.activeElement),true);
  viewports.push({ width,height,overflow:false,keyboardFocusRestored:true,fixedNavigation:true });
 }
 assert.equal(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches),true);
 step = "actual Seattle CSV";
 const pending = page.waitForEvent("download");
 await page.getByRole("button", { name: "Export filtered opportunities", exact: true }).click();
 const download = await pending;
 const chunks=[]; for await (const chunk of await download.createReadStream()) chunks.push(chunk);
 const csv=Buffer.concat(chunks).toString("utf8");
 assert.equal(csv.split("\r\n").length,4);
 assert.ok(csv.includes("Dahlia Press")); assert.ok(csv.includes("7170560-CN"));
 assert.ok(!csv.includes("This site provides applications"));
 step = "default country catalog";
 await page.goto(`${origin}/opportunities`, { waitUntil:"domcontentloaded" });
 await page.waitForFunction(() => document.querySelectorAll("[data-opportunity-card]").length===11);
 assert.equal(await page.getByRole("combobox", { name:"Search states and cities" }).inputValue(),"All registered regions");
 assert.deepEqual(errors,[]); assert.deepEqual(failures,[]); assert.deepEqual(writes,[]);
 Object.assign(result,{ status:"PASS",defaultCountryCount:11,seattleAndWashingtonCount:3,otherRegionsUnchanged:true,anonymousContacts:0,
  verifiedMerchantAndWebsiteWithOriginalFutureSite:true,signMatchesAmbiguousRetained:true,supplierUnknown:true,csvRows:3,viewports,reducedMotion:true,consoleErrors:0 });
} catch(error) {
 Object.assign(result,{ status:"FAIL",step,failure:error instanceof assert.AssertionError?error.message:error.name,errors,failures,writes }); throw error;
} finally {
 await writeFile(new URL("./seattle-entry-ui-result.json",import.meta.url),JSON.stringify(result,null,2));
 console.log(JSON.stringify(result)); await browser.close();
}
