// Local interaction check only. No user credentials or published contact values.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const origin = "http://127.0.0.1:3000";
const checks = {
  liveSession: "anonymous",
  memberBrowser: "NOT_RUN",
  interactionMode:
    "local anonymous browser with redacted SQL replay injected into data response",
  widths: [],
  errors: 0,
  writes: 0,
};
const dir = JSON.parse(
  fs.readFileSync(
    "apps/web/src/lib/opportunities/discovery-region-snapshot.json",
  ),
);
const items = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
assert.equal(items.length, 38);
assert.equal(items.flatMap((i) => i.phoneReferences ?? []).length, 7);
assert(
  items
    .flatMap((i) => [...i.contacts, ...(i.phoneReferences ?? [])])
    .every((c) => /^512-555-01\d\d$/.test(c.phone)),
);
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.setDefaultTimeout(35000);
    page.on("pageerror", () => checks.errors++);
    page.on("console", (msg) => {
      if (msg.type() === "error") checks.errors++;
    });
    page.on("request", (r) => {
      if (!["GET", "HEAD"].includes(r.method()) && r.url().includes("/api/"))
        checks.writes++;
    });
    const resp = page.waitForResponse((r) =>
      r.url().includes("/api/public-opportunities?"),
    );
    await page.goto(
      origin +
        "/opportunities?market=US%3AND%3ACITY%3AFARGO&tab=contacts&view=list",
      { waitUntil: "domcontentloaded", timeout: 60000 },
    );
    const live = await resp;
    assert.equal(live.status(), 200);
    const data = await live.json();
    assert(data.items.length > 0);
    assert(data.items.every((item) => !item.contacts?.length));
    await page
      .getByRole("heading", { name: "No sourced contacts yet" })
      .waitFor();
    assert.equal(await page.locator("[data-contact-row]").count(), 0);
    checks.liveAnonymous = {
      region: "Fargo",
      leads: data.items.length,
      contacts: 0,
    };
    await page.route("**/api/opportunities/regions", (r) =>
      r.fulfill({ json: dir }),
    );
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
      const p = width === 1280 || width === 390 ? 2 : 1;
      await page.goto(origin + "/opportunities?market=US&view=list&page=" + p, {
        waitUntil: "domcontentloaded",
      });
      await page.locator("[data-opportunity-card]").first().waitFor();
      const tab = page.getByRole("tab", { name: "Contacts", exact: true });
      await tab.focus();
      await page.keyboard.press("Enter");
      const rows = page.locator("[data-contact-row]");
      await rows.nth(1).waitFor();
      assert.equal(await rows.count(), 9);
      assert.equal(
        await rows.filter({ hasText: /Permit applicant/ }).count(),
        6,
      );
      assert.equal(
        await rows.filter({ hasText: /Permit contractor/ }).count(),
        1,
      );
      assert.equal(await rows.filter({ hasText: /Reference only/ }).count(), 7);
      const allDownload = page.waitForEvent("download");
      await page.getByRole("button", { name: "Export contacts CSV" }).click();
      const allCsv = fs.readFileSync(await (await allDownload).path(), "utf8");
      assert.equal((allCsv.match(/512-555-01/g) ?? []).length, 9);
      assert.equal((allCsv.match(/Permit applicant/g) ?? []).length, 6);
      assert.equal(
        await page
          .getByRole("navigation", { name: "Opportunity pages" })
          .count(),
        0,
      );
      const search = page.getByRole("searchbox", {
        name: "Search found contacts",
      });
      await search.fill("Permit contractor");
      await rows.nth(1).waitFor({ state: "detached" });
      assert.equal(await rows.count(), 1);
      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: "Export contacts CSV" }).click();
      const csv = await download;
      assert.equal(csv.suggestedFilename(), "signflow-contacts-filtered.csv");
      const csvContent = fs.readFileSync(await csv.path(), "utf8");
      assert(
        csvContent.includes("discovery:32") &&
          csvContent.includes("Permit contractor") &&
          !csvContent.includes("Permit applicant"),
      );
      await search.fill("");
      await rows.nth(1).waitFor();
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
      await page.getByRole("tab", { name: "Discover", exact: true }).click();
      await page
        .getByRole("navigation", { name: "Opportunity pages" })
        .getByText("Page " + p, { exact: true })
        .waitFor();
      checks.widths.push({
        width,
        height,
        page: p,
        contacts: 9,
        allCsvRows: 9,
        applicants: 6,
        contractors: 1,
        search: 1,
        csvRows: 1,
        overflow: false,
        keyboard: true,
        reducedMotion: true,
        discoverPagePreserved: true,
      });
    }
    assert.equal(checks.writes, 0);
    assert.equal(checks.errors, 0);
  } finally {
    await browser.close();
    console.log(JSON.stringify(checks, null, 2));
  }
})().catch((e) => {
  console.error(
    e.name,
    e.stack
      .split("\n")
      .filter((x) => x.includes("phone-references-"))
      .join("\n"),
  );
  process.exitCode = 1;
});
