import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ reducedMotion: "reduce" });
const errors = [];
page.on("pageerror", () => errors.push("PAGE_ERROR"));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push("CONSOLE_ERROR");
});
const evidence = {
  status: "RUNNING",
  fixtureOnly: true,
  authenticationSimulated: false,
  viewports: [],
};
try {
  await page.goto(
    "http://127.0.0.1:4305/.scratch/task155-contact-list/preview.html",
  );
  const cards = page.locator("[data-opportunity-card]");
  await cards.first().waitFor();
  assert.equal(await cards.count(), 3);
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    const area = cards.first().getByRole("group", { name: "Contact details" });
    assert.ok((await area.innerText()).includes("casey@example.com"));
    const phone = await area.boundingBox();
    const title = await cards.first().locator("strong").first().boundingBox();
    if (width > 900) assert.ok(phone.x > title.x + title.width);
    else assert.ok(phone.y > title.y);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    assert.equal(
      await cards.evaluateAll((nodes) =>
        nodes.some((n) => n.scrollWidth > n.clientWidth),
      ),
      false,
    );
    const row = cards.first().getByRole("button", { name: / opportunity$/ });
    await row.focus();
    await page.keyboard.press("Enter");
    assert.equal(await row.getAttribute("aria-pressed"), "true");
    assert.equal(await row.evaluate((n) => n === document.activeElement), true);
    await page.screenshot({
      path: new URL(`./list-${width}x${height}.png`, import.meta.url).pathname,
    });
    evidence.viewports.push({
      width,
      height,
      overflow: false,
      keyboardSelect: true,
    });
  }
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export fixture CSV" }).click();
  const download = await pending;
  const buffers = [];
  for await (const c of await download.createReadStream()) buffers.push(c);
  const csv = Buffer.concat(buffers).toString("utf8");
  assert.ok(csv.includes("Contact names,Contact roles,Emails,Phones"));
  assert.ok(csv.includes("casey@example.com"));
  assert.ok(csv.includes("https://wa.me/15125550100"));
  await page.getByRole("button", { name: "Toggle map cards" }).click();
  assert.equal(
    await page.getByRole("group", { name: "Contact details" }).count(),
    0,
  );
  await page.getByRole("button", { name: "Toggle map cards" }).click();
  await page.getByRole("button", { name: "Toggle restricted access" }).click();
  assert.ok(
    (await cards.first().innerText()).includes(
      "Contact details require workspace access",
    ),
  );
  assert.ok(!(await cards.first().innerText()).includes("casey@example.com"));
  assert.deepEqual(errors, []);
  Object.assign(evidence, {
    status: "PASS",
    consoleErrors: 0,
    pageErrors: 0,
    csvDownload: true,
    mapUnchanged: true,
    restrictedAccess: true,
    reducedMotion: await page.evaluate(
      () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
  });
} catch (error) {
  Object.assign(evidence, { status: "FAIL", error: error.message, errors });
  throw error;
} finally {
  await writeFile(
    new URL("./ui-result.json", import.meta.url),
    JSON.stringify(evidence, null, 2),
  );
  await browser.close();
}
