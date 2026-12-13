// Isolated fictional response replay only. No session, identity, SQL write or outreach.
const { chromium } = require("playwright");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const ts = require("typescript");
const dir = ".scratch/discovery-task-150";
const mod = {};
new Function(
  "exports",
  ts.transpile(
    fs.readFileSync(
      "apps/web/app/opportunities/opportunity.test-fixture.ts",
      "utf8",
    ),
    { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  ),
)(mod);
const origin = "http://127.0.0.1:3000";
const items = ["matched", "unpublished", "different", "printed"].map(
  (kind, index) => {
    const record = mod.opportunityTestRecord(kind);
    const provenance = {
      sourceKey: "merchant.official_website",
      recordId: "sha256:" + "b".repeat(64),
      url: "https://fixture.example/contact",
      observedAt: "2026-12-01T00:00:00Z",
      rawHash: "sha256:" + "c".repeat(64),
      license: "APPROVED",
      licenseUrl: "https://fixture.example/contact",
      attribution: "Public business facts from the merchant website",
    };
    const contact = {
      id: kind + "-contact",
      opportunityId: record.id,
      businessName: record.businessName,
      address: record.address,
      name: null,
      role: "Business contact",
      phone: "512-555-010" + index,
      email: null,
      merchantName: record.businessName,
      website: "https://fixture.example",
      contactKind: "BUSINESS_CHANNEL",
      purchasingAuthority: "UNCONFIRMED",
      status: "UNVERIFIED",
      permission: "PUBLIC_SOURCE",
      provenance,
      socialLinks:
        kind === "unpublished" || kind === "printed"
          ? []
          : [{ platform: "WHATSAPP", url: "https://wa.me/15125550100" }],
    };
    if (kind === "printed") contact.publishedWhatsAppNumbers = [contact.phone];
    return {
      ...record,
      signalDate: new Date().toISOString(),
      contacts: [contact],
      contactEvidence: [provenance],
    };
  },
);
const checks = {
  mode: "FICTIONAL_RESPONSE_REPLAY",
  memberSession: "NOT_RUN",
  widths: [],
  errors: [],
  writes: 0,
};
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(35000);
    page.on("pageerror", (e) => checks.errors.push(e.name));
    page.on("console", (m) => {
      if (m.type() === "error") checks.errors.push(m.text().slice(0, 150));
    });
    page.on("request", (r) => {
      if (
        r.url().startsWith(origin + "/api/") &&
        !["GET", "HEAD"].includes(r.method())
      )
        checks.writes++;
    });
    await page.route("https://*.tile.openstreetmap.org/**", (r) => r.abort());
    const response = page.waitForResponse((r) =>
      r.url().includes("/api/public-opportunities?"),
    );
    await page.goto(
      origin + "/opportunities?market=US&tab=contacts&view=list",
      { waitUntil: "domcontentloaded", timeout: 60000 },
    );
    const actual = await response;
    assert.equal(actual.status(), 200);
    const data = await actual.json();
    assert(
      data.items.every(
        (row) => !row.contacts?.length && !row.phoneReferences?.length,
      ),
    );
    checks.anonymous = { status: actual.status(), phones: 0, icons: 0 };
    await page.route("**/api/public-opportunities?**", (r) =>
      r.fulfill({ json: { ...data, items, totalCount: items.length } }),
    );
    for (const [width, height] of [
      [1440, 900],
      [1280, 720],
      [768, 1024],
      [390, 844],
      [360, 800],
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto(
        origin + "/opportunities?market=US&tab=contacts&view=list",
        { waitUntil: "domcontentloaded" },
      );
      const rows = page.locator("[data-contact-row]");
      await rows.nth(3).waitFor();
      assert.equal(await rows.count(), 4);
      const icon = page.locator(
        '[data-contact-row="matched-contact"] [data-whatsapp-same-number]',
      );
      assert.equal(await icon.count(), 1);
      assert.equal(
        await page
          .locator(
            '[data-contact-row="printed-contact"] [data-whatsapp-same-number]',
          )
          .count(),
        1,
      );
      assert.equal(
        await page
          .locator(
            '[data-contact-row="unpublished-contact"] [data-whatsapp-same-number]',
          )
          .count(),
        0,
      );
      assert.equal(
        await page
          .locator(
            '[data-contact-row="different-contact"] [data-whatsapp-same-number]',
          )
          .count(),
        0,
      );
      assert(
        (await icon.locator("title").textContent()).includes(
          "https://fixture.example/contact",
        ),
      );
      assert.equal(
        await icon.evaluate((el) =>
          Math.round(el.getBoundingClientRect().width),
        ),
        16,
      );
      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: "Export contacts CSV" }).click();
      const csv = fs.readFileSync(await (await download).path(), "utf8");
      assert.equal(csv.split("PUBLISHED_SAME_NUMBER").length - 1, 2);
      assert(csv.includes("WhatsApp evidence hash"));
      await page.screenshot({
        path: dir + "/whatsapp-phone-20261213-" + width + ".png",
        fullPage: true,
      });
      if (width <= 768) {
        await icon.scrollIntoViewIfNeeded();
        await page.screenshot({
          path: dir + "/whatsapp-phone-20261213-phone-" + width + ".png",
          fullPage: true,
        });
      }
      const summary = page
        .locator('[data-contact-row="matched-contact"] summary')
        .first();
      await summary.focus();
      await page.keyboard.press("Enter");
      await page
        .getByRole("button", { name: "View opportunity", exact: true })
        .first()
        .click();
      const tab = page.getByRole("tab", {
        name: "Contact & email",
        exact: true,
      });
      await tab.waitFor();
      await tab.focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog");
      assert.equal(
        await dialog.locator("[data-whatsapp-same-number]").count(),
        1,
      );
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
      assert.equal(
        await page.evaluate(
          () => matchMedia("(prefers-reduced-motion: reduce)").matches,
        ),
        true,
      );
      checks.widths.push({
        width,
        height,
        contactIcon: 1,
        differentIcon: 0,
        unpublishedIcon: 0,
        drawerIcon: 1,
        csvMatched: 2,
        printedIcon: 1,
        overflow: 0,
        keyboard: true,
        reducedMotion: true,
      });
      await page.keyboard.press("Escape");
    }
    assert.equal(checks.errors.length, 0);
    assert.equal(checks.writes, 0);
  } finally {
    await browser.close();
    fs.writeFileSync(
      dir + "/whatsapp-phone-20261213.browser.json",
      JSON.stringify(checks, null, 2) + "\n",
    );
  }
})().catch((e) => {
  console.error(e.name + ": " + e.message);
  process.exitCode = 1;
});
