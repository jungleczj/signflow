import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
const browser = await chromium.launch({ headless: true, proxy: { server: "http://127.0.0.1:7897" } });
const context = await browser.newContext();
const page = await context.newPage();
const result = { status: "RUNNING", boundary: "REAL_PUBLIC_BROWSER_NO_AUTH_OR_TENANT_WRITE_NO_PROTECTION_BYPASS", deploymentId: "dpl_Fk4Ye8WHrcgwDLWV6hDjDHgZn2Sv" };
const errors = [], chunks = [];
page.on("pageerror", error => errors.push(error.name));
page.on("response", response => {
  if (response.url().includes("/_next/static/") && response.url().split("?")[0].endsWith(".js")) {
    chunks.push(response.text().then(body => ({ newFlow: body.includes("Workspace setup could not be confirmed"), oldBlock: body.includes("Workspace created, but the first source sync") })).catch(() => ({ unavailable: true })));
  }
});
try {
  const response = await page.goto("https://signflow.cn/onboarding", { waitUntil: "domcontentloaded", timeout: 30000 });
  assert.equal(response.status(), 200);
  await page.getByLabel("Sign shop name").waitFor({ state: "visible", timeout: 30000 });
  await page.getByRole("button", { name: "Create and find opportunities" }).waitFor();
  await page.screenshot({ path: new URL("./production-onboarding.png", import.meta.url).pathname });
  const code = await Promise.all(chunks);
  assert.ok(code.some(row => row.newFlow)); assert.ok(!code.some(row => row.oldBlock));
  result.onboardingStatus = 200; result.formVisible = true; result.deployedRepairBundle = true;
  let callback = null, startStatus = null;
  await context.route(/^https:\/\/cqgahycxekkmjgowwldo\.supabase\.co\/auth\/v1\/authorize/, route => {
    callback = new URL(route.request().url()).searchParams.get("redirect_to");
    return route.abort(); // Stop at the real provider boundary; do not initiate a provider login.
  });
  page.on("response", response => {
    if (response.url().startsWith("https://signflow.cn/auth/google/start")) {
      startStatus = response.status();
      const location = new URL(response.headers().location, response.url());
      result.googleRedirectOrigin = location.origin;
      result.googleRedirectPath = location.pathname;
      callback = location.searchParams.get("redirect_to");
    }
  });
  await page.goto("https://signflow.cn/auth/google/start?next=%2Fopportunities", { waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => {});
  assert.equal(startStatus, 307);
  assert.equal(callback, "https://signflow.cn/auth/callback?next=%2Fopportunities");
  assert.deepEqual(errors, []);
  Object.assign(result, { status: "PASS", googleStartStatus: startStatus, callback, pageErrors: 0, fullProviderLogin: "USER_SESSION_REQUIRED" });
} catch (error) { Object.assign(result, { status: "FAIL", error: error.message, errors }); throw error; }
finally { await writeFile(new URL("./production-browser-final.json", import.meta.url), JSON.stringify(result, null, 2)); await browser.close(); }
console.log(JSON.stringify(result));
