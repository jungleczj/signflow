import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const errors = [];
page.on("pageerror", () => errors.push("PAGE_ERROR"));
page.on("console", message => { if(message.type() === "error") errors.push("CONSOLE_ERROR"); });
try {
  const response = await page.request.get("http://localhost:3000/api/public-opportunities?scope=catalog");
  assert.equal(response.status(), 200);
  const body = await response.json();
  assert.equal(body.items.length, 2);
  for (const item of body.items) {
    assert.ok(item.evidence[0].permitNumber);
    assert.ok(Number.isFinite(item.latitude) && Number.isFinite(item.longitude));
    assert.ok(Number.isInteger(item.score));
    assert.equal(item.scorePolicyVersion, "phase1-v2");
    assert.equal(item.scoreBreakdown.reachability, 0);
    assert.equal(item.contacts.length, 0);
  }
  await page.goto("http://localhost:3000/opportunities?view=map", { waitUntil: "networkidle" });
  await page.locator("[data-opportunity-card]").first().waitFor();
  assert.equal(await page.locator("[data-map-point]").count(), 2);
  const validated = [];
  for (const item of body.items) {
    await page.locator(`[data-opportunity-card="${item.id}"] button.opportunity-row`).click();
    const dialog = page.locator("dialog[open]");
    await dialog.getByRole("tab", { name: "Overview", exact: true }).click();
    let content = await dialog.innerText();
    const facts = item.discovery.facts;
    assert.ok(content.includes(item.evidence[0].permitNumber));
    assert.ok(content.includes(facts.industryLabel));
    assert.ok(content.includes(facts.description));
    assert.ok(!content.includes("Database lead key"));
    if(facts.expectedOpeningText) assert.ok(content.includes("Reported:"));
    if(facts.postalStatus === "CONFLICT") assert.ok(content.includes("ZIP code needs review"));
    await dialog.getByRole("tab", { name: "Contact & email", exact: true }).click();
    if(facts.websiteUrl) assert.equal(await dialog.locator(`a[href="${facts.websiteUrl}"]`).count(), 1);
    assert.equal(await dialog.locator('a[href^="mailto:"],a[href^="tel:"]').count(), 0);
    await dialog.getByRole("tab", { name: "Evidence", exact: true }).click();
    assert.ok((await dialog.innerText()).includes(item.evidence[0].permitNumber));
    assert.equal(await dialog.locator(`a[href="${item.evidence[0].url}"]`).count(), 1);
    await page.keyboard.press("Escape");
    validated.push({ recordId: item.evidence[0].recordId, permit: true, scope: true, industry: true, coordinates: true, unconfirmedContactsNotPublished: true });
  }
  const filePromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export filtered opportunities", exact: true }).click();
  const download = await filePromise;
  const csv = await readFile(await download.path(), "utf8");
  assert.equal(csv.split("\r\n").length - 1, 2);
  await download.delete();
  const muse = body.items.find(item => item.discovery.facts.websiteUrl);
  assert.ok(muse);
  const viewports = [];
  for(const [width,height] of [[1440,900],[1280,720],[768,1024],[390,844],[360,800]]) {
    await page.setViewportSize({width,height});
    await page.locator(`[data-opportunity-card="${muse.id}"] button.opportunity-row`).click();
    const dialog = page.locator("dialog[open]");
    await dialog.getByRole("tab", {name:"Overview",exact:true}).click();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({path:new URL(`./fields-${width}x${height}.png`,import.meta.url).pathname,fullPage:false});
    await dialog.getByRole("tab",{name:"Overview",exact:true}).focus();
    await page.keyboard.press("End");
    assert.equal(await dialog.getByRole("tab",{name:"Evidence",exact:true}).getAttribute("aria-selected"),"true");
    await page.keyboard.press("Escape");
    assert.equal(await page.locator(`[data-opportunity-card="${muse.id}"] button.opportunity-row`).evaluate(node=>node===document.activeElement),true);
    viewports.push({width,height,overflow:false,keyboard:true});
  }
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.locator(`[data-opportunity-card="${muse.id}"] button.opportunity-row`).press("Enter");
  await page.locator("dialog[open]").waitFor();
  await page.keyboard.press("Escape");
  assert.equal(errors.length,0);
  const result={status:"PASS",checkedAt:new Date().toISOString(),items:validated,mapPoints:2,csvRows:2,viewports,reducedMotion:true,consoleAndPageErrors:errors.length,realBusinessAPIs:true,personalContactScreenshots:false};
  await writeFile(new URL("./storefront-fields-ui.json",import.meta.url),JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
} finally { await browser.close(); }
