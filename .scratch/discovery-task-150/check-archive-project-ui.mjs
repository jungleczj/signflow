import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
const errors = [];
page.on("pageerror", () => errors.push("PAGE_ERROR"));
page.on("console", (m) => {
  if (m.type() === "error") errors.push("CONSOLE_ERROR");
});
try {
  const sourceResponse = await page.request.get(
    "http://127.0.0.1:3000/api/public-opportunities?scope=catalog",
  );
  assert.equal(sourceResponse.status(), 200);
  const currentSource = (await sourceResponse.json()).items.find(
    (item) => item.id === "discovery:2",
  );
  assert.ok(currentSource);
  const path =
    "/projects/new?discoveryLead=discovery%3A2&region=US%3ATX%3ACITY%3AAUSTIN";
  const response = await page.goto(`http://127.0.0.1:3000${path}`, {
    waitUntil: "networkidle",
  });
  assert.equal(response.status(), 200);
  await page
    .getByRole("heading", { name: "New Project", exact: true })
    .waitFor();
  assert.equal(
    await page.locator("#new-project-client-name").inputValue(),
    "Muse Coffee",
  );
  const address = await page.locator("#new-project-address").inputValue();
  assert.ok(address.includes("1212"));
  if (currentSource.discovery.facts.postalStatus === "CONFLICT") {
    assert.ok(
      !/\b\d{5}(?:-\d{4})?$/.test(address),
      "Do not silently choose a conflicting ZIP",
    );
  } else {
    assert.equal(currentSource.discovery.facts.postalStatus, "VERIFIED");
    assert.ok(
      address.endsWith(currentSource.discovery.facts.postalCode),
      "Use the current sourced site ZIP",
    );
  }
  const signIn = page.getByRole("link", {
    name: "Sign in to create",
    exact: true,
  });
  assert.ok(
    (await signIn.getAttribute("href")).includes(encodeURIComponent(path)),
  );
  const views = [];
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    await page.locator("#new-project-client-name").focus();
    await page.keyboard.press("Tab");
    assert.equal(
      await page
        .locator("#new-project-address")
        .evaluate((n) => n === document.activeElement),
      true,
    );
    await page.screenshot({
      path: new URL(`./project-source-${width}x${height}.png`, import.meta.url)
        .pathname,
    });
    const nav =
      width >= 768
        ? page.locator("aside.sidebar")
        : page.locator("nav.mobile-nav");
    await page.evaluate(() => scrollTo(0, 0));
    const before = await nav.boundingBox();
    await page.evaluate(() =>
      scrollTo(0, document.documentElement.scrollHeight),
    );
    const after = await nav.boundingBox();
    assert.ok(
      before && after && Math.abs(after.y - before.y) < 1,
      "Navigation stays at its viewport position",
    );
    await page.evaluate(() => scrollTo(0, 0));
    views.push({
      width,
      height,
      overflow: false,
      keyboard: true,
      navigationStable: true,
    });
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(
    "http://127.0.0.1:3000/projects/new?discoveryLead=invalid&region=US%3ATX%3ACITY%3AAUSTIN",
    { waitUntil: "networkidle" },
  );
  assert.ok(
    (await page.locator("p[role='alert']").innerText()).includes(
      "source Opportunity link is invalid",
    ),
  );
  await page.goto("http://127.0.0.1:3000/projects/new", {
    waitUntil: "networkidle",
  });
  assert.equal(await page.locator("#new-project-client-name").inputValue(), "");
  assert.equal(await page.locator("#new-project-address").inputValue(), "");
  assert.equal(errors.length, 0);
  const result = {
    status: "PASS",
    views,
    publicSourcePreview: true,
    missingZipNotInvented: true,
    loginReturnPreserved: true,
    invalidSourceBlocked: true,
    independentManualForm: true,
    reducedMotion: true,
    consoleErrors: 0,
    authenticatedWriteJourney: "UNVERIFIED",
    writes: 0,
  };
  await writeFile(
    new URL("./archive-project-ui.json", import.meta.url),
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
