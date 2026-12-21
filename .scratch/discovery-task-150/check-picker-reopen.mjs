import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
const consoleErrors = [],
  failedResponses = [];
page.on("console", (m) => {
  if (m.type() === "error")
    consoleErrors.push(
      m.text().match(/Failed to load resource: .*/)?.[0] ?? "CONSOLE_ERROR",
    );
});
page.on("response", (r) => {
  if (r.status() >= 400)
    failedResponses.push({
      path: new URL(r.url()).pathname,
      status: r.status(),
    });
});
try {
  await page.route("https://tile.openstreetmap.org/**", (r) =>
    r.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#f4f1e9"/></svg>',
    }),
  );
  await page.goto("http://127.0.0.1:3000/opportunities", {
    waitUntil: "networkidle",
  });
  const picker = page.getByRole("combobox", {
    name: "Search states and cities",
  });
  await picker.click();
  await page.keyboard.press("Escape");
  assert.equal(await picker.getAttribute("aria-expanded"), "false");
  assert.equal(
    await picker.evaluate((el) => el === document.activeElement),
    true,
  );
  await picker.click();
  assert.equal(
    await picker.getAttribute("aria-expanded"),
    "true",
    "Closed focused input must reopen when clicked",
  );
} finally {
  console.log(JSON.stringify({ consoleErrors, failedResponses }));
  await browser.close();
}
