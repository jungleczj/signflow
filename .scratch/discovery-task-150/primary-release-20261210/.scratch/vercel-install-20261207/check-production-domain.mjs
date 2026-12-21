import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
const browser = await chromium.launch({
  headless: true,
  args: ["--no-proxy-server"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", () => errors.push("PAGE_ERROR"));
const result = {
  status: "RUNNING",
  origin: "https://signflow.cn",
  connection: "NORMAL_DOMAIN_DIRECT_BROWSER_NO_PROXY",
  certificateValidation: true,
};
try {
  let response = await page.goto("https://signflow.cn/", {
    waitUntil: "domcontentloaded",
    timeout: 45000,
  });
  assert.equal(response.status(), 200);
  assert.ok((await page.content()).toLowerCase().includes("signflow"));
  await page.screenshot({
    path: new URL("./production-home.png", import.meta.url).pathname,
  });
  response = await page.goto("https://signflow.cn/opportunities?view=list", {
    waitUntil: "domcontentloaded",
    timeout: 45000,
  });
  assert.equal(response.status(), 200);
  await page
    .locator("[data-opportunity-card]")
    .first()
    .waitFor({ timeout: 45000 });
  const count = await page.locator("[data-opportunity-card]").count();
  assert.equal(count, 11);
  await page.screenshot({
    path: new URL("./production-opportunities.png", import.meta.url).pathname,
  });
  assert.deepEqual(errors, []);
  Object.assign(result, {
    status: "PASS",
    homeStatus: 200,
    opportunitiesStatus: 200,
    leadCount: count,
    pageErrors: 0,
  });
} catch (error) {
  Object.assign(result, { status: "FAIL", failure: error.message, errors });
  throw error;
} finally {
  await writeFile(
    new URL("./production-browser-result.json", import.meta.url),
    JSON.stringify(result, null, 2),
  );
  await browser.close();
}
