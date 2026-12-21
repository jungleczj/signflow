import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  acceptDownloads: true,
});
const errors = [];
const writes = [];
const results = [];
page.on("pageerror", () => errors.push("PAGE_ERROR"));
page.on("console", (item) => {
  if (item.type() === "error") errors.push("CONSOLE_ERROR");
});
page.on("request", (request) => {
  const url = new URL(request.url());
  if (
    url.origin === "http://localhost:3000" &&
    request.method() !== "GET" &&
    request.method() !== "HEAD"
  )
    writes.push(url.pathname);
});

try {
  const response = await page.request.get(
    "http://localhost:3000/api/public-opportunities?scope=catalog",
  );
  assert.equal(response.status(), 200);
  const body = await response.json();
  assert.equal(body.items.length, 2);
  assert.equal(body.totalCount, 2);
  assert.ok(
    body.items.every(
      (item) =>
        item.id.startsWith("discovery:") &&
        item.organizationId === "public" &&
        !item.contacts?.length,
    ),
  );
  await page.goto("http://localhost:3000/opportunities?view=list", {
    waitUntil: "networkidle",
  });
  await page.locator("[data-opportunity-card]").first().waitFor();
  assert.equal(await page.locator("[data-opportunity-card]").count(), 2);
  for (const item of body.items) {
    const card = page.locator(`[data-opportunity-card="${item.id}"]`);
    assert.ok((await card.innerText()).includes(item.businessName));
    assert.ok((await card.innerText()).includes("Contact not yet found"));
    await card.locator("button.opportunity-row").click();
    const dialog = page.locator("dialog[open]");
    await dialog.waitFor();
    await dialog.getByRole("tab", { name: "Overview", exact: true }).click();
    assert.ok((await dialog.innerText()).includes("Needs verification"));
    await dialog.getByRole("tab", { name: "Evidence", exact: true }).click();
    const hrefs = await dialog
      .locator('a[href^="https://"]')
      .evaluateAll((nodes) => nodes.map((node) => node.href));
    assert.ok(item.evidence.some((evidence) => hrefs.includes(evidence.url)));
    await dialog
      .getByRole("tab", { name: "Contact & email", exact: true })
      .click();
    assert.equal(
      await dialog.locator('a[href^="mailto:"], a[href^="tel:"]').count(),
      0,
    );
    assert.equal(
      await dialog
        .getByRole("button", { name: /Sign in to create a Project/ })
        .isDisabled(),
      true,
    );
    await page.keyboard.press("Escape");
    results.push({
      recordId: item.evidence[0].recordId,
      sourceLinkShown: true,
      candidateNotPublished: true,
    });
  }
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export filtered opportunities", exact: true })
    .click();
  const file = await download;
  const csv = await readFile(await file.path(), "utf8");
  assert.equal(csv.split("\r\n").length - 1, 2);
  for (const item of body.items) assert.ok(csv.includes(item.evidence[0].url));
  await file.delete();
  await page.getByRole("tab", { name: "Contacts", exact: true }).click();
  await page.getByRole("region", { name: "Contacts", exact: true }).waitFor();
  assert.equal(await page.locator("[data-contact-row]").count(), 0);
  const viewports = [];
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    );
    assert.equal(overflow, false);
    viewports.push({ width, height, overflow });
  }
  assert.equal(
    (
      await page.request.get("http://localhost:3000/api/opportunities/discover")
    ).status(),
    401,
  );
  assert.equal(errors.length, 0);
  // Read-only contact research POST endpoints are allowed. No tenant mutation.
  assert.equal(
    writes.filter(
      (path) =>
        !/^\/api\/(?:merchant-contacts|merchant-directory-contacts|permit-contacts|public-business-contacts)$/.test(
          path,
        ),
    ).length,
    0,
  );
  const output = {
    status: "PASS",
    checkedAt: new Date().toISOString(),
    recordCount: 2,
    details: results,
    csvRows: 2,
    visibleValidContacts: 0,
    memberUnauthorizedStatus: 401,
    viewports,
    consoleAndPageErrors: errors.length,
    unexpectedWrites: 0,
    businessAPIsMocked: false,
    screenshotsSaved: false,
  };
  await writeFile(
    new URL("./two-leads-ui.json", import.meta.url),
    JSON.stringify(output, null, 2),
  );
  console.log(JSON.stringify(output));
} finally {
  await browser.close();
}
