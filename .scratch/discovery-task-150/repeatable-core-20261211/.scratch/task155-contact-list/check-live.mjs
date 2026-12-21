import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ reducedMotion: "reduce" });
const errors = [],
  writes = [];
page.on("pageerror", () => errors.push("PAGE_ERROR"));
page.on("console", (message) => {
  if (message.type() === "error") errors.push("CONSOLE_ERROR");
});
page.on("request", (request) => {
  const url = new URL(request.url());
  if (
    url.origin === "http://localhost:3000" &&
    url.pathname.startsWith("/api/") &&
    request.method() !== "GET"
  )
    writes.push(url.pathname);
});
const result = {
  status: "RUNNING",
  businessApisMocked: false,
  authenticatedContactReadback: "NOT_TESTED_NO_AUTHORIZED_BROWSER",
  screenshotsContainContactValues: false,
};
try {
  const response = await page.request.get(
    "http://localhost:3000/api/public-opportunities?scope=catalog",
  );
  assert.equal(response.status(), 200);
  const data = await response.json();
  assert.ok(data.items.length > 0);
  assert.ok(data.items.every((row) => row.contacts.length === 0));
  await page.goto("http://localhost:3000/opportunities?view=list", {
    waitUntil: "domcontentloaded",
  });
  const cards = page.locator("[data-opportunity-card]");
  await cards.first().waitFor({ timeout: 60000 });
  assert.equal(await cards.count(), data.items.length);
  const viewports = [];
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(
      () => document.documentElement.scrollWidth <= innerWidth,
      {},
      { timeout: 3000 },
    );
    assert.ok(
      (
        await cards
          .first()
          .getByRole("group", { name: "Contact details" })
          .innerText()
      ).includes("Contact details require workspace access"),
    );
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    const row = cards.first().getByRole("button", { name: / opportunity$/ });
    await row.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    await page.keyboard.press("Escape");
    assert.equal(
      await row.evaluate((node) => node === document.activeElement),
      true,
    );
    await page.screenshot({
      path: new URL(`./live-list-${width}x${height}.png`, import.meta.url)
        .pathname,
    });
    viewports.push({
      width,
      height,
      overflow: false,
      detailKeyboardAndFocus: true,
    });
  }
  const pending = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export filtered opportunities", exact: true })
    .click();
  const download = await pending;
  const chunks = [];
  for await (const chunk of await download.createReadStream())
    chunks.push(chunk);
  const csv = Buffer.concat(chunks).toString("utf8");
  assert.ok(csv.includes("Contact names,Contact roles,Emails,Phones"));
  assert.equal(csv.split("\r\n").length, data.items.length + 1);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "Map view", exact: true }).click();
  assert.equal(
    await page.getByRole("group", { name: "Contact details" }).count(),
    0,
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(writes, []);
  Object.assign(result, {
    status: "PASS",
    publicLeadCount: data.items.length,
    publicContacts: 0,
    viewports,
    csvDownloaded: true,
    mapCardsUnchanged: true,
    consoleErrors: 0,
    pageErrors: 0,
    writes: 0,
  });
} catch (error) {
  Object.assign(result, {
    status: "FAIL",
    failure: error.message,
    errors,
    writes,
  });
  throw error;
} finally {
  await writeFile(
    new URL("./live-result.json", import.meta.url),
    JSON.stringify(result, null, 2),
  );
  await browser.close();
}
