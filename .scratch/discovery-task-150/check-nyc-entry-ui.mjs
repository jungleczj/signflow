import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";

const origin = "http://localhost:3000";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [],
  consoleDiagnostics = [],
  failedResponses = [],
  writes = [],
  chunkFailures = [];
let step = "actual APIs";
page.on("pageerror", (error) =>
  errors.push(
    /ChunkLoadError|Loading chunk/.test(error.message)
      ? "CHUNK_LOAD_ERROR"
      : "PAGE_ERROR",
  ),
);
page.on("console", (message) => {
  if (message.type() === "error") {
    consoleDiagnostics.push(
      message
        .text()
        .replace(/https?:\/\/\S+/g, "[URL]")
        .replace(/[^\s]+@[^\s]+/g, "[ADDRESS]")
        .replace(/(?:\+?\d[\d().\-\s]{7,}\d)/g, "[NUMBER]")
        .slice(0, 350),
    );
    errors.push(
      message.text().match(/Failed to load resource: .*/)?.[0] ??
        "CONSOLE_ERROR",
    );
  }
});
page.on("request", (request) => {
  const url = new URL(request.url());
  if (
    url.origin === origin &&
    url.pathname.startsWith("/api/") &&
    request.method() !== "GET"
  )
    writes.push({ path: url.pathname, method: request.method() });
});
page.on("response", (response) => {
  const url = new URL(response.url());
  if (response.status() >= 400) {
    const entry = { path: url.pathname, status: response.status() };
    failedResponses.push(entry);
    if (url.pathname.startsWith("/_next/static/")) chunkFailures.push(entry);
  }
});
await page.route("https://tile.openstreetmap.org/**", (route) =>
  route.fulfill({
    contentType: "image/svg+xml",
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#f4f1e9"/></svg>',
  }),
);
const result = {
  status: "RUNNING",
  checkedAt: new Date().toISOString(),
  origin,
  businessApisMocked: false,
  tilesIntercepted: true,
  personalContactScreenshots: false,
  authenticatedSubmission: "UNVERIFIED",
  cloudIntegrity: "UNVERIFIED_BY_THIS_ANONYMOUS_BROWSER_RUN",
};
const picker = page.getByRole("combobox", { name: "Search states and cities" });
const cards = page.locator("[data-opportunity-card]");
const views = [
  [1440, 900],
  [1280, 720],
  [768, 1024],
  [390, 844],
  [360, 800],
];
async function catalog(region, count) {
  const params = new URLSearchParams({ scope: "catalog" });
  if (region) params.set("region", region);
  const response = await page.request.get(
    `${origin}/api/public-opportunities?${params}`,
  );
  assert.equal(response.status(), 200);
  const data = await response.json();
  assert.equal(data.items.length, count);
  assert.equal(data.totalCount, count);
  assert.ok(data.items.every((item) => item.contacts.length === 0));
  return data.items;
}
async function waitCount(count) {
  await page.waitForFunction(
    (expected) =>
      document.querySelectorAll("[data-opportunity-card]").length === expected,
    count,
  );
}
async function select(query, name, key, count) {
  await picker.fill(query);
  await page
    .getByRole("listbox", { name: "Registered states and cities" })
    .getByRole("option", { name })
    .click();
  await page.waitForURL(
    (url) =>
      url.searchParams.get("market") === key ||
      (key === "US" && !url.searchParams.has("market")),
  );
  await waitCount(count);
}
async function layoutAndNavigation(width, height) {
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  const nav = page.locator(width >= 768 ? ".sidebar" : ".mobile-nav").first();
  assert.equal(await nav.isVisible(), true);
  await page.evaluate(() => scrollTo(0, 0));
  const before = await nav.boundingBox();
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  const after = await nav.boundingBox();
  assert.equal(Math.round(after.y), Math.round(before.y));
  if (width < 768) assert.equal(Math.round(after.y + after.height), height);
  await page.evaluate(() => scrollTo(0, 0));
}
try {
  const all = await catalog(null, 7);
  const directoryResponse = await page.request.get(
    `${origin}/api/opportunities/regions`,
  );
  assert.equal(directoryResponse.status(), 200);
  const directory = await directoryResponse.json();
  const nashville = directory.regions.find(
    (row) =>
      row.type === "CITY" &&
      row.stateCode === "TN" &&
      row.name.toLowerCase().includes("nashville"),
  );
  assert.ok(nashville);
  await catalog("US:TX", 2);
  await catalog("US:TX:CITY:AUSTIN", 2);
  await catalog("US:TN", 3);
  await catalog(nashville.key, 3);
  await catalog("US:NY", 2);
  const nyc = await catalog("US:NY:CITY:NEW_YORK_CITY", 2);
  assert.equal(
    nyc.filter((row) => row.discovery.signCheck.status === "NO_MATCH_IN_SCOPE")
      .length,
    1,
  );
  assert.equal(
    nyc.filter((row) => row.discovery.signCheck.status === "AMBIGUOUS").length,
    1,
  );
  assert.ok(
    nyc.every(
      (row) =>
        row.discovery.identityStatus === "UNKNOWN" &&
        row.discovery.supplierSelection === "UNKNOWN",
    ),
  );
  assert.ok(nyc.every((row) => row.businessName === row.discovery.plannedUse));

  const cannon = all.find(
    (item) => item.discovery?.plannedUse === "Office converted to restaurant",
  );
  assert.ok(cannon);
  assert.equal(cannon.businessName, "Office converted to restaurant");
  const muse = all.find((item) => item.businessName === "Muse Coffee");
  assert.ok(muse);
  const response = await page.goto(`${origin}/opportunities`, {
    waitUntil: "domcontentloaded",
  });
  assert.equal(response.status(), 200);
  await waitCount(7);
  assert.equal(await picker.inputValue(), "All registered regions");
  const cannonCard = page.locator(`[data-opportunity-card="${cannon.id}"]`);
  assert.ok(
    (await cannonCard.innerText()).includes("Office converted to restaurant"),
  );
  assert.ok(
    !(await cannonCard.innerText()).includes(
      "4410 WILLIAM CANNON DR (operator not identified)",
    ),
  );
  await select("Texas", /Texas.*State \+ registered cities/, "US:TX", 2);
  await select("Austin", /Austin/, "US:TX:CITY:AUSTIN", 2);
  await select(
    "Tennessee",
    /Tennessee.*State \+ registered cities/,
    "US:TN",
    3,
  );
  await select("Nashville", /Nashville/, nashville.key, 3);
  await select("New York", /New York.*State \+ registered cities/, "US:NY", 2);
  await select(
    "New York City",
    /New York City.*City/,
    "US:NY:CITY:NEW_YORK_CITY",
    2,
  );
  await picker.fill("");
  await page
    .getByRole("listbox", { name: "Registered states and cities" })
    .getByRole("option", { name: /All registered regions/ })
    .click();
  await waitCount(7);
  step = "detail and login return";
  const sourcePath = `/projects/new?${new URLSearchParams({ discoveryLead: cannon.id, region: cannon.discovery.regionKey })}`;
  await cannonCard.locator("button.opportunity-row").press("Enter");
  const dialog = page.locator("dialog[open]");
  await dialog
    .getByRole("heading", {
      name: "Office converted to restaurant",
      exact: true,
    })
    .waitFor();
  const cta = dialog.getByRole("link", {
    name: /Sign in to create (?:a )?project/i,
  });
  await cta.waitFor();
  const loginHref = await cta.getAttribute("href");
  assert.ok(loginHref);
  const loginUrl = new URL(loginHref, origin);
  assert.equal(loginUrl.pathname, "/login");
  assert.equal(loginUrl.searchParams.get("next"), sourcePath);
  await cta.click();
  await page.waitForURL((url) => url.pathname === "/login");
  assert.equal(new URL(page.url()).searchParams.get("next"), sourcePath);
  step = "source form prefill";
  const forms = [];
  for (const item of [cannon, muse, nyc[0]]) {
    const path = `/projects/new?${new URLSearchParams({ discoveryLead: item.id, region: item.discovery.regionKey })}`;
    const formResponse = await page.goto(`${origin}${path}`, {
      waitUntil: "domcontentloaded",
    });
    assert.equal(formResponse.status(), 200);
    await page
      .getByRole("heading", { name: "New Project", exact: true })
      .waitFor();
    assert.equal(
      await page.locator("#new-project-client-name").inputValue(),
      item.businessName,
    );
    const expectedAddress =
      item.discovery.facts?.postalStatus === "CONFLICT"
        ? item.address.replace(/(\b[A-Z]{2})\s+\d{5}(?:-\d{4})?\s*$/, "$1")
        : item.address;
    assert.equal(
      await page.locator("#new-project-address").inputValue(),
      expectedAddress,
    );
    const formSignIn = page.getByRole("link", {
      name: "Sign in to create",
      exact: true,
    });
    assert.equal(
      new URL(await formSignIn.getAttribute("href"), origin).searchParams.get(
        "next",
      ),
      path,
    );
    const contactValues = await page
      .locator('input[id*="contact"]')
      .evaluateAll((nodes) => nodes.map((node) => node.value));
    assert.ok(contactValues.every((value) => !value));
    forms.push({
      source:
        item === cannon
          ? "unknown_operator"
          : item === muse
            ? "identified_business"
            : "new_nyc_candidate",
      clientNameMatches: true,
      addressMatches: true,
      anonymousContactsEmpty: true,
      returnParametersPreserved: true,
    });
    if (item === cannon) {
      for (const [width, height] of views) {
        await page.setViewportSize({ width, height });
        await layoutAndNavigation(width, height);
        await page.locator("#new-project-client-name").focus();
        await page.keyboard.press("Tab");
        assert.equal(
          await page
            .locator("#new-project-address")
            .evaluate((node) => node === document.activeElement),
          true,
        );
        await page.screenshot({
          path: new URL(
            `./nyc-entry-ui-project-${width}x${height}.png`,
            import.meta.url,
          ).pathname,
        });
      }
    }
  }
  step = "project error chunk";
  const chunkResponse = await page.request.get(
    `${origin}/_next/static/chunks/app/projects/error.js`,
  );
  assert.equal(chunkResponse.status(), 200);
  assert.ok(!/text\/html/.test(chunkResponse.headers()["content-type"] ?? ""));
  step = "five viewport discover";
  await page.goto(`${origin}/opportunities`, { waitUntil: "domcontentloaded" });
  await waitCount(7);
  const viewports = [];
  for (const [width, height] of views) {
    await page.setViewportSize({ width, height });
    await layoutAndNavigation(width, height);
    await picker.click();
    await picker.fill("");
    assert.equal(
      await page
        .getByRole("listbox", { name: "Registered states and cities" })
        .getByRole("option")
        .count(),
      102,
    );
    await page.keyboard.press("Escape");
    const row = page.locator(
      `[data-opportunity-card="${cannon.id}"] button.opportunity-row`,
    );
    await row.press("Enter");
    await dialog
      .getByRole("heading", {
        name: "Office converted to restaurant",
        exact: true,
      })
      .waitFor();
    const overview = dialog.getByRole("tab", { name: "Overview", exact: true });
    await overview.focus();
    await page.keyboard.press("End");
    assert.equal(
      await dialog
        .getByRole("tab", { name: "Evidence", exact: true })
        .getAttribute("aria-selected"),
      "true",
    );
    await page.keyboard.press("Escape");
    assert.equal(
      await row.evaluate((node) => node === document.activeElement),
      true,
    );
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({
      path: new URL(
        `./nyc-entry-ui-discover-${width}x${height}.png`,
        import.meta.url,
      ).pathname,
    });
    viewports.push({
      width,
      height,
      overflow: false,
      keyboardFocus: true,
      fixedNavigation: true,
      projectFormChecked: true,
    });
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(
    await page.evaluate(
      () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
    true,
  );
  await page
    .locator(`[data-opportunity-card="${cannon.id}"] button.opportunity-row`)
    .press("Enter");
  await dialog
    .getByRole("heading", {
      name: "Office converted to restaurant",
      exact: true,
    })
    .waitFor();
  await page.keyboard.press("Escape");
  assert.deepEqual(errors, []);
  assert.deepEqual(chunkFailures, []);
  assert.deepEqual(failedResponses, []);
  assert.equal(writes.length, 0);
  Object.assign(result, {
    status: "PASS",
    defaultCountryCount: 7,
    newYorkStateAndCity: 2,
    newYorkSignStatusesRetained: true,
    defaultCountrySelected: true,
    cannonTitleAndDetailsMatch: true,
    texasStateAndAustinCity: 2,
    tennesseeStateAndNashvilleCity: 3,
    anonymousContacts: 0,
    sourceForms: forms,
    detailLoginReturnPreserved: true,
    projectErrorChunkStatus: chunkResponse.status(),
    viewports,
    reducedMotion: true,
    consoleAndPageErrors: errors.length,
    consoleDiagnostics,
    chunkFailures,
    failedResponses,
    writes: writes.length,
  });
} catch (error) {
  Object.assign(result, {
    status: "FAIL",
    step,
    failure:
      error instanceof assert.AssertionError ? error.message : error.name,
    consoleAndPageErrors: errors.length,
    consoleDiagnostics,
    errors,
    chunkFailures,
    failedResponses,
    writes: writes.length,
  });
  throw error;
} finally {
  await writeFile(
    new URL("./nyc-entry-ui-result.json", import.meta.url),
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result));
  await browser.close();
}
