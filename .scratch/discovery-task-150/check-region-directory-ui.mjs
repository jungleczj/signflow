import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";

const origin = "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  acceptDownloads: true,
});
const errors = [],
  failedResponses = [],
  writes = [],
  apiReads = new Set();
let step = "directory";
page.on("pageerror", () => errors.push("PAGE_ERROR"));
page.on("console", (message) => {
  if (message.type() === "error")
    errors.push(
      message.text().match(/Failed to load resource: .*/)?.[0] ??
        "CONSOLE_ERROR",
    );
});
page.on("response", (response) => {
  if (response.status() >= 400)
    failedResponses.push({
      path: new URL(response.url()).pathname,
      status: response.status(),
    });
});
page.on("request", (request) => {
  const url = new URL(request.url());
  if (url.origin === origin && url.pathname.startsWith("/api/")) {
    if (request.method() !== "GET")
      writes.push({ method: request.method(), path: url.pathname });
    else apiReads.add(url.pathname);
  }
});
// Match existing UI QA policy: preserve real business APIs, avoid fetching OSM tiles in a multi-viewport run.
await page.route("https://tile.openstreetmap.org/**", (route) =>
  route.fulfill({
    contentType: "image/svg+xml",
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#f4f1e9"/></svg>',
  }),
);
const picker = page.getByRole("combobox", { name: "Search states and cities" });
const toggle = page.getByRole("button", { name: "Show all states and cities" });
const list = page.getByRole("listbox", {
  name: "Registered states and cities",
});
const cards = page.locator("[data-opportunity-card]");
const result = {
  state: "RUNNING",
  checkedAt: new Date().toISOString(),
  businessApisMocked: false,
  tilesIntercepted: true,
  personalContactScreenshots: false,
};

async function waitCount(count) {
  await page.waitForFunction(
    (expected) =>
      document.querySelectorAll("[data-opportunity-card]").length === expected,
    count,
  );
}
async function select(query, name) {
  await picker.fill(query);
  await list.getByRole("option", { name }).click();
}
async function waitRegion(key, count) {
  await page.waitForURL((url) => url.searchParams.get("market") === key);
  await waitCount(count);
}
async function catalog(region, count) {
  const response = await page.request.get(
    `${origin}/api/public-opportunities?${new URLSearchParams({ scope: "catalog", region })}`,
  );
  const body = await response.json();
  assert.equal(
    response.status(),
    200,
    `Public catalog ${region} returned ${response.status()} (${typeof body.code === "string" ? body.code : "no error code"})`,
  );
  assert.equal(body.items.length, count);
  assert.equal(body.totalCount, count);
  assert.equal(body.nextCursor, null);
  assert.ok(body.items.every((item) => item.contacts.length === 0));
  return body;
}
function parseCsv(text) {
  const rows = [],
    row = [];
  let cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && char === ",") {
      row.push(cell);
      cell = "";
    } else if (!quoted && char === "\r" && text[i + 1] === "\n") {
      row.push(cell);
      rows.push([...row]);
      row.length = 0;
      cell = "";
      i++;
    } else cell += char;
  }
  row.push(cell);
  rows.push(row);
  return rows;
}
try {
  const response = await page.request.get(
    `${origin}/api/opportunities/regions`,
  );
  assert.equal(response.status(), 200);
  const directory = await response.json();
  assert.equal(directory.regions.length, 102);
  assert.equal(
    directory.regions.filter((row) => row.type === "STATE").length,
    51,
  );
  assert.equal(
    directory.regions.filter((row) => row.type === "CITY").length,
    49,
  );
  assert.equal(
    directory.regions.filter((row) => row.type === "COUNTY").length,
    1,
  );
  assert.equal(
    directory.regions.filter((row) => row.type === "COUNTRY").length,
    1,
  );
  assert.equal(new Set(directory.regions.map((row) => row.key)).size, 102);
  const nashvilleRegion = directory.regions.find(
    (row) =>
      row.type === "CITY" &&
      row.stateCode === "TN" &&
      row.name.toLowerCase().includes("nashville"),
  );
  assert.ok(
    nashvilleRegion,
    "Nashville exists in the actual registered directory",
  );
  const tx = await catalog("US:TX", 2);
  const tn = await catalog("US:TN", 3);
  const nashville = await catalog(nashvilleRegion.key, 3);
  await catalog("US", 5);
  assert.deepEqual(
    tn.items.map((row) => row.id).sort(),
    nashville.items.map((row) => row.id).sort(),
  );
  assert.ok(
    tx.items.every((row) => row.discovery.regionKey === "US:TX:CITY:AUSTIN"),
  );
  assert.ok(
    nashville.items.every(
      (row) => row.discovery.regionKey === nashvilleRegion.key,
    ),
  );
  assert.ok(
    nashville.items.every((row) =>
      row.evidence.every(
        (evidence) => !evidence.sourceKey.startsWith("austin."),
      ),
    ),
  );
  step = "search and focus";
  await page.goto(`${origin}/opportunities`, { waitUntil: "domcontentloaded" });
  await cards.first().waitFor();
  await picker.click();
  assert.equal(await list.getByRole("option").count(), 102);
  for (const row of directory.regions)
    assert.ok(
      (await list.innerText()).includes(
        row.type === "COUNTRY" ? "All registered regions" : row.name,
      ),
      "Every registered region is present",
    );
  await picker.fill("texas");
  assert.equal(await list.getByRole("option").count(), 2);
  await picker.fill("TX");
  assert.equal(await list.getByRole("option").count(), 2);
  await picker.fill("Nashville");
  assert.equal(await list.getByRole("option").count(), 1);
  await picker.fill(
    directory.regions.find((row) => row.type === "COUNTY").name,
  );
  assert.ok((await list.getByRole("option").count()) >= 1);
  await picker.fill("");
  assert.equal(await list.getByRole("option").count(), 102);
  const previousUrl = page.url();
  await picker.fill("zz-no-match");
  await page
    .getByRole("status")
    .filter({ hasText: "No registered region matches your search." })
    .waitFor();
  assert.equal(await list.getByRole("option").count(), 0);
  await page.keyboard.press("Enter");
  assert.equal(page.url(), previousUrl);
  await page.keyboard.press("Escape");
  assert.equal(await picker.getAttribute("aria-expanded"), "false");
  assert.equal(
    await picker.evaluate((node) => node === document.activeElement),
    true,
  );
  await picker.click();
  assert.equal(
    await picker.getAttribute("aria-expanded"),
    "true",
    "Focused closed picker reopens on click",
  );
  await toggle.click();
  assert.equal(
    await picker.getAttribute("aria-expanded"),
    "false",
    "Toggle closes when input regains focus",
  );
  await toggle.click();
  assert.equal(await picker.getAttribute("aria-expanded"), "true");
  await page.keyboard.press("Tab");
  assert.equal(await picker.getAttribute("aria-expanded"), "false");
  await picker.focus();
  await picker.fill("TX");
  const beforeArrow = await picker.getAttribute("aria-activedescendant");
  await page.keyboard.press("ArrowDown");
  assert.notEqual(
    await picker.getAttribute("aria-activedescendant"),
    beforeArrow,
  );
  await page.keyboard.press("ArrowUp");
  assert.equal(await picker.getAttribute("aria-activedescendant"), beforeArrow);
  const focusOutline = await picker.evaluate(
    (node) => getComputedStyle(node.parentElement).outlineStyle,
  );
  assert.notEqual(focusOutline, "none");
  step = "unconnected region and history";
  await picker.fill("Anchorage");
  await page.keyboard.press("Enter");
  await waitRegion("US:AK:CITY:MUNICIPALITY_OF_ANCHORAGE", 0);
  await page
    .getByRole("heading", { name: /Anchorage.*not connected yet/ })
    .waitFor();
  assert.equal(
    await page
      .getByRole("button", {
        name: "Export filtered opportunities",
        exact: true,
      })
      .isDisabled(),
    true,
  );
  await select("Texas", /Texas.*State \+ registered cities/);
  await waitRegion("US:TX", 2);
  assert.deepEqual(
    (
      await cards.evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("data-opportunity-card")),
      )
    ).sort(),
    tx.items.map((row) => row.id).sort(),
  );
  await page.goBack({ waitUntil: "domcontentloaded" });
  await page
    .getByRole("heading", { name: /Anchorage.*not connected yet/ })
    .waitFor();
  await waitCount(0);
  await page.goForward({ waitUntil: "domcontentloaded" });
  await waitRegion("US:TX", 2);
  assert.equal(await picker.inputValue(), "Texas (TX)");
  step = "Nashville list map export";
  await select("Nashville", /Nashville/);
  await waitRegion(nashvilleRegion.key, 3);
  const ids = await cards.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("data-opportunity-card")),
  );
  assert.deepEqual(ids.sort(), nashville.items.map((row) => row.id).sort());
  await page.waitForFunction(
    () =>
      [
        ...document.querySelectorAll("[data-map-point],[data-map-cluster]"),
      ].reduce(
        (sum, node) => sum + Number(node.getAttribute("data-map-cluster") ?? 1),
        0,
      ) === 3,
  );
  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export filtered opportunities", exact: true })
    .click();
  const download = await downloadPromise;
  const csv = await readFile(await download.path(), "utf8");
  assert.ok(csv.startsWith("\uFEFF"));
  const rows = parseCsv(csv.slice(1));
  assert.equal(rows.length - 1, 3);
  assert.ok(
    nashville.items.every((item) =>
      rows
        .slice(1)
        .some(
          (row) =>
            row[0] === item.businessName &&
            row[1] === item.address &&
            row[7].includes(item.evidence[0].url),
        ),
    ),
  );
  await download.delete();
  await page.screenshot({
    path: new URL("./nashville-1440x900.png", import.meta.url).pathname,
  });
  await select("Tennessee", /Tennessee.*State \+ registered cities/);
  await waitRegion("US:TN", 3);
  await select("", /All registered regions/);
  await waitRegion("US", 5);
  step = "five viewports";
  const viewports = [];
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => scrollTo(0, 0));
    await picker.click();
    await picker.fill("");
    assert.equal(await list.getByRole("option").count(), 102);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    );
    assert.equal(overflow, false);
    await page.screenshot({
      path: new URL(`./regions-${width}x${height}.png`, import.meta.url)
        .pathname,
    });
    await page.keyboard.press("Escape");
    assert.equal(
      await picker.evaluate((node) => node === document.activeElement),
      true,
    );
    const navigation = page
      .locator(width < 768 ? ".mobile-nav" : ".sidebar")
      .first();
    assert.equal(await navigation.isVisible(), true);
    const before = await navigation.boundingBox();
    await page.evaluate(() =>
      scrollTo(0, document.documentElement.scrollHeight),
    );
    assert.ok(
      await page.evaluate(() => scrollY > 0),
      "Navigation tested on actual scrollable content",
    );
    const after = await navigation.boundingBox();
    assert.equal(Math.round(before.y), Math.round(after.y));
    if (width < 768) assert.equal(Math.round(after.y + after.height), height);
    await page.evaluate(() => scrollTo(0, 0));
    viewports.push({
      width,
      height,
      overflow,
      keyboardFocus: true,
      fixedNavigation: true,
    });
  }
  step = "reduced motion";
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(
    await page.evaluate(
      () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
    true,
  );
  await picker.click();
  await picker.fill("Nashville");
  await page.keyboard.press("Enter");
  await waitRegion(nashvilleRegion.key, 3);
  await picker.click();
  await picker.fill("");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  assert.equal(await picker.getAttribute("aria-expanded"), "false");
  assert.equal(
    await picker.evaluate((node) => node === document.activeElement),
    true,
  );
  await page.screenshot({
    path: new URL("./nashville-360x800.png", import.meta.url).pathname,
  });
  assert.equal(writes.length, 0);
  assert.deepEqual(failedResponses, []);
  assert.deepEqual(errors, []);
  Object.assign(result, {
    state: "PASS",
    regions: 102,
    statesAndDC: 51,
    cities: 49,
    counties: 1,
    catalogMode: directory.mode,
    directoryCapturedAt: directory.capturedAt,
    source: "actual_database_reference_directory",
    allOptions: true,
    stateCityAbbreviationCountySearch: true,
    clearAndNoMatch: true,
    focusedInputReopens: true,
    toggleCloses: true,
    keyboardFocus: true,
    stateIncludesRegisteredCities: true,
    unconnectedCityDoesNotShowAustin: true,
    backAndForwardRestored: true,
    nashville: {
      city: 3,
      state: 3,
      mapPlaces: 3,
      csvRows: 3,
      anonymousContacts: 0,
    },
    texas: 2,
    country: 5,
    viewports,
    reducedMotion: true,
    apiReads: [...apiReads].sort(),
    consoleAndPageErrors: errors.length,
    failedResponses,
    writes: writes.length,
  });
} catch (error) {
  Object.assign(result, {
    state: "FAIL",
    step,
    failure:
      error instanceof assert.AssertionError ? error.message : error.name,
    consoleAndPageErrors: errors.length,
    errors,
    failedResponses,
    writes: writes.length,
    apiReads: [...apiReads].sort(),
  });
  throw error;
} finally {
  await writeFile(
    new URL("./region-directory-ui.json", import.meta.url),
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result));
  await browser.close();
}
