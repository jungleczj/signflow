import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ reducedMotion: "reduce" });
const base = "http://127.0.0.1:4306/.scratch/onboarding-auth-repair-20261207/preview.html";
const result = { status: "RUNNING", boundary: "REAL_COMPONENT_CONTROLLED_HTTP_AND_MAIL_TRANSPORT_NO_AUTH_OR_DB_WRITE", widths: [], consoleErrors: 0, sourceSyncRequests: 0, realWrites: 0 };
const errors = [];
try {
  for (const [width, height] of [[1440,900],[1280,720],[768,1024],[390,844],[360,800]]) {
    const page = await context.newPage();
    await page.setViewportSize({ width, height });
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", entry => { if (entry.type() === "error") errors.push(entry.text()); });
    let posts = 0, release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route("**/api/onboarding", async route => { posts++; await gate; await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ organizationId: "42", replayed: false }) }); });
    page.on("request", request => { if (request.url().includes("/api/sources/sync")) result.sourceSyncRequests++; });
    await page.goto(base + "?next=" + encodeURIComponent("/projects/new?discoveryLead=discovery%3A123"));
    const input = page.getByLabel("Sign shop name");
    await input.fill("Synthetic shop"); await input.focus(); await page.keyboard.press("Tab");
    const button = page.getByRole("button", { name: "Create and find opportunities" });
    assert.equal(await button.evaluate(el => el === document.activeElement), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: new URL(`./onboarding-${width}x${height}.png`, import.meta.url).pathname });
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Creating workspace…" }).waitFor();
    assert.equal(await page.getByRole("button").isDisabled(), true);
    release();
    await page.waitForFunction(() => window.__destination);
    assert.equal(await page.evaluate(() => window.__destination), "/projects/new?discoveryLead=discovery%3A123");
    assert.equal(posts, 1); assert.equal(await page.getByRole("alert").count(), 0);
    assert.equal(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches), true);
    result.widths.push({ width, height, horizontalOverflow: false, keyboardSubmit: true, bootstrapPosts: posts });
    await page.close();
  }
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  let attempts = 0;
  await page.route("**/api/onboarding", route => {
    attempts++;
    return route.fulfill({ status: attempts === 1 ? 401 : 200, contentType: "application/json", body: JSON.stringify(attempts === 1 ? { code: "AUTHENTICATION_REQUIRED" } : { organizationId: "42", replayed: true }) });
  });
  await page.goto(base);
  await page.getByLabel("Sign shop name").fill("Synthetic shop");
  await page.getByRole("button").click();
  await page.getByRole("alert").waitFor();
  assert.match(await page.getByRole("alert").innerText(), /session expired/);
  assert.equal(await page.getByRole("button").isEnabled(), true);
  await page.getByRole("button").click();
  await page.waitForFunction(() => window.__destination === "/opportunities");
  await page.goto(base + "?email=1&next=%2Fprojects%2Fnew");
  await page.getByLabel("Email address").fill("synthetic@example.invalid");
  await page.getByRole("button", { name: "Send secure sign-in link" }).click();
  await page.waitForFunction(() => window.__mail);
  assert.equal(await page.evaluate(() => window.__mail.options.emailRedirectTo), "http://127.0.0.1:4306/auth/callback?next=%2Fprojects%2Fnew");
  assert.deepEqual(errors, []); assert.equal(result.sourceSyncRequests, 0);
  Object.assign(result, { status: "PASS", retryReenabled: true, idempotentReplayNavigation: true, emailUsesSafeCallback: true, consoleErrors: errors.length });
} catch (error) {
  Object.assign(result, { status: "FAIL", failure: error.message, errors }); throw error;
} finally {
  await writeFile(new URL("./ui-result.json", import.meta.url), JSON.stringify(result, null, 2));
  await browser.close();
}
console.log(JSON.stringify(result));
