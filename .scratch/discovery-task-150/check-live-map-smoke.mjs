import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";

// One normal viewport/page navigation; no tile interception, prefetch or direct tile downloads.
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [],
  tileResponses = [],
  failures = [];
page.on("console", (message) => {
  if (message.type() === "error")
    errors.push(
      message.text().match(/Failed to load resource: .*/)?.[0] ??
        "CONSOLE_ERROR",
    );
});
page.on("pageerror", () => errors.push("PAGE_ERROR"));
page.on("response", (response) => {
  if (new URL(response.url()).hostname === "tile.openstreetmap.org")
    tileResponses.push(response.status());
});
page.on("requestfailed", (request) => {
  if (new URL(request.url()).hostname === "tile.openstreetmap.org")
    failures.push(request.failure()?.errorText ?? "NETWORK_ERROR");
});
const result = {
  checkedAt: new Date().toISOString(),
  status: "UNVERIFIED",
  tilesIntercepted: false,
  viewport: { width: 1440, height: 900 },
};
try {
  const response = await page.goto(
    "http://127.0.0.1:3000/opportunities?view=map",
    { waitUntil: "domcontentloaded" },
  );
  result.pageStatus = response.status();
  await page
    .locator("[data-opportunity-card]")
    .first()
    .waitFor({ timeout: 30000 });
  try {
    await page.waitForFunction(
      () => {
        const tiles = [
          ...document.querySelectorAll(
            'img[src^="https://tile.openstreetmap.org/"]',
          ),
        ];
        return tiles.length > 0 && tiles.every((tile) => tile.complete);
      },
      null,
      { timeout: 15000 },
    );
  } catch {
    /* Report observed timeout rather than turning it into availability. */
  }
  result.tiles = await page.evaluate(() => {
    const tiles = [
      ...document.querySelectorAll(
        'img[src^="https://tile.openstreetmap.org/"]',
      ),
    ];
    return {
      requested: tiles.length,
      loaded: tiles.filter((tile) => tile.complete && tile.naturalWidth > 0)
        .length,
      failed: tiles.filter((tile) => tile.complete && tile.naturalWidth === 0)
        .length,
    };
  });
  result.status =
    result.tiles.requested > 0 &&
    result.tiles.requested === result.tiles.loaded &&
    errors.length === 0
      ? "PASS"
      : "LIMITATION";
} catch (error) {
  result.status = "FAIL";
  result.failure = error.name;
} finally {
  Object.assign(result, {
    consoleAndPageErrors: errors.length,
    errors,
    tileResponses,
    failures,
    scope:
      "Single actual public Austin page; browser-generated visible OSM requests only. This does not prove all region maps, uptime or authenticated access.",
  });
  await writeFile(
    new URL("./live-map-smoke.json", import.meta.url),
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result));
  await browser.close();
}
