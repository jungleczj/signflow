import { expect, test, type Page } from "playwright/test";
import { resolve } from "node:path";

test.use({ offline: true, serviceWorkers: "block" });
// Model the production origin in an offline context. All requests, including
// those from any additional tab, are intercepted before navigation.
const origin = "https://signflow.cn";
const tool = "/tools/sign-area-calculator";
const id = "G-TEST123456";

// Isolate the consent code from third-party scripts. No request leaves the browser.
async function setup(page: Page, measurement = id) {
  const remote: string[] = [];
  const withdrawals: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) {
      remote.push(url.href);
      return route.fulfill({ contentType: "text/javascript", body: "" });
    }
    if (url.pathname === "/api/seo/withdraw") {
      withdrawals.push(route.request().method());
      return route.fulfill({ status: 204 });
    }
    if (["/seo/analytics.js", "/seo/consent.css"].includes(url.pathname)) {
      return route.fulfill({ path: resolve("apps/web/public" + url.pathname) });
    }
    await route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="en"><head>
        <link rel="canonical" href="https://signflow.cn${url.pathname}">
        <link rel="stylesheet" href="/seo/consent.css">
        <script defer data-measurement-id="${measurement}" src="/seo/analytics.js"></script>
        </head><body style="margin:0">
        <a href="/free-trial" onclick="event.preventDefault()">Free trial</a>
        <main style="height:200vh"></main>
        <button data-cookie-settings id="cookie-settings">Cookie settings</button>
        </body></html>`,
    });
  });
  return { remote, withdrawals, errors };
}
const cookie = async (page: Page, name: string) =>
  (await page.context().cookies()).find((item) => item.name === name);
const commands = (page: Page) =>
  page.evaluate(() =>
    ((window as Window & { dataLayer?: IArguments[] }).dataLayer || []).map(
      (args) => Array.from(args),
    ),
  );
const complete = (page: Page) =>
  page.evaluate(() => {
    document.dispatchEvent(new Event("signflow:tool-complete"));
  });

for (const [width, height] of [
  [1440, 900],
  [1280, 720],
  [768, 1024],
  [390, 844],
  [360, 800],
]) {
  test(`nonblocking consent and keyboard choices at ${width}`, async ({
    page,
  }, testInfo) => {
    const { remote, errors } = await setup(page);
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(origin);
    const bar = page.getByRole("complementary", { name: "Cookie settings" });
    await expect(bar).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await page.evaluate(() => {
      document.documentElement.dataset.theme =
        innerWidth === 1280 || innerWidth === 390 ? "dark" : "light";
      window.scrollTo(0, document.body.scrollHeight);
    });
    const settings = page.getByRole("button", { name: "Cookie settings" });
    const footer = (await settings.boundingBox())!;
    expect(footer.y + footer.height).toBeLessThanOrEqual(
      (await bar.boundingBox())!.y,
    );
    await page.screenshot({
      path: testInfo.outputPath(`consent-${width}.png`),
    });
    await page.emulateMedia({ media: "print" });
    await expect(page.locator("#sf-cookie-bar")).toBeHidden();
    await expect(page.locator("#sf-cookie-space")).toBeHidden();
    await page.emulateMedia({ media: "screen", reducedMotion: "reduce" });
    await expect(bar).toBeVisible();
    await page.getByRole("button", { name: "Reject" }).focus();
    await page.keyboard.press("Enter");
    await expect(bar).toBeHidden();
    await settings.click();
    await expect(page.getByRole("button", { name: "Reject" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(settings).toBeFocused();
    await page.reload();
    await expect(bar).toBeHidden();
    expect(await cookie(page, "sf_seo_first_touch")).toBeUndefined();
    expect(remote).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("opt-in, explicit events, first-touch preservation and linked withdrawal", async ({
  page,
}) => {
  const { remote, withdrawals, errors } = await setup(page);
  await page.goto(origin + tool, {
    referer: "https://www.google.com/search?q=never-forward",
  });
  await complete(page);
  await page.getByText("Free trial").click();
  expect(await commands(page)).toHaveLength(0);
  expect(remote).toEqual([]);
  expect(await cookie(page, "sf_seo_first_touch")).toBeUndefined();
  await page.getByRole("button", { name: "Accept" }).click();
  await expect.poll(() => remote.length).toBe(1);
  await expect
    .poll(async () =>
      (await commands(page)).some(([, name]) => name === "page_view"),
    )
    .toBe(true);
  const touch = (await cookie(page, "sf_seo_first_touch"))!;
  expect(touch.secure).toBe(true);
  expect(touch.expires - Date.now() / 1000).toBeCloseTo(30 * 86400, -1);
  expect(JSON.parse(decodeURIComponent(touch.value))).toEqual({
    path: tool,
    source: "google",
    at: expect.any(String),
  });
  await complete(page);
  await page.getByText("Free trial").click();
  const calls = await commands(page);
  expect(
    calls.filter(([type]) => type === "event").map(([, name]) => name),
  ).toEqual(["page_view", "tool_complete", "free_trial_click"]);
  expect(calls.find(([type]) => type === "config")?.[2]).toMatchObject({
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_referrer: "",
  });
  expect(JSON.stringify(calls)).not.toContain("never-forward");
  await page.goto(origin + "/guides");
  await expect.poll(() => remote.length).toBe(2);
  expect((await cookie(page, "sf_seo_first_touch"))?.value).toBe(touch.value);
  await page.context().addCookies(
    ["sf_seo_linked", "_ga", "_ga_TEST123456"].map((name) => ({
      url: origin,
      name,
      value: "1",
    })),
  );
  await page.goto(origin + "/privacy#cookie-settings");
  await page.locator("[data-cookie-settings]").click();
  await page.getByRole("button", { name: "Reject" }).click();
  await expect.poll(() => withdrawals).toEqual(["POST"]);
  expect((await cookie(page, "sf_analytics_consent"))?.value).toBe("denied");
  for (const name of ["sf_seo_first_touch", "_ga", "_ga_TEST123456"])
    expect(await cookie(page, name)).toBeUndefined();
  await page.goto(origin + tool);
  await expect.poll(() => withdrawals.length).toBe(2);
  await complete(page);
  await page.getByText("Free trial").click();
  expect(remote).toHaveLength(2);
  expect(errors).toEqual([]);
});

test("cross-tab rejection disables an already loaded tag and re-consent does not replay clicks", async ({
  page,
}) => {
  const { remote, errors } = await setup(page);
  await page.goto(origin + "/?utm_medium=social&utm_source=linkedin#pricing");
  await page.getByRole("button", { name: "Accept" }).click();
  await expect
    .poll(
      async () =>
        (await commands(page)).find(([name]) => name === "config")?.[2],
    )
    .toMatchObject({
      page_location: origin + "/",
      campaign_source: "linkedin",
      campaign_medium: "social",
    });
  const privacy = await page.context().newPage();
  const management = await setup(privacy);
  await privacy.goto(origin + "/privacy#cookie-settings");
  await privacy.locator("[data-cookie-settings]").click();
  await privacy.getByRole("button", { name: "Reject" }).click();
  await expect
    .poll(async () => (await commands(page)).at(-1))
    .toEqual([
      "consent",
      "update",
      expect.objectContaining({ analytics_storage: "denied" }),
    ]);
  await privacy.close();
  await page.getByText("Free trial").click();
  await page.locator("[data-cookie-settings]").click();
  await page.getByRole("button", { name: "Accept" }).click();
  const calls = await commands(page);
  expect(calls.filter(([name]) => name === "consent").at(-1)).toEqual([
    "consent",
    "update",
    expect.objectContaining({ analytics_storage: "granted" }),
  ]);
  expect(calls.some(([, name]) => name === "free_trial_click")).toBe(false);
  expect(JSON.stringify(calls)).not.toMatch(/utm_|#pricing/);
  expect(remote).toHaveLength(1);
  expect(management.remote).toEqual([]);
  expect([...errors, ...management.errors]).toEqual([]);
});

test("no external traffic on private paths, raw URLs or absent configuration", async ({
  page,
}) => {
  const { remote, errors } = await setup(page);
  await page.goto(origin + "/privacy");
  await page.locator("[data-cookie-settings]").click();
  await page.getByRole("button", { name: "Accept" }).click();
  for (const path of [
    "/dashboard",
    "/auth/callback",
    "/sign/example",
    "/projects",
    "/opportunities",
    "/guides/name%40host.com",
  ]) {
    await page.goto(origin + path);
    expect(await cookie(page, "sf_seo_first_touch")).toBeUndefined();
  }
  await page.goto(origin + tool + "?gclid=never-forward#hidden", {
    referer: "https://www.google.com/",
  });
  const touch = JSON.parse(
    decodeURIComponent((await cookie(page, "sf_seo_first_touch"))!.value),
  );
  expect(touch).toEqual({
    path: tool,
    source: "other",
    at: expect.any(String),
  });
  await complete(page);
  expect(remote).toEqual([]);
  expect(errors).toEqual([]);
  await page.unrouteAll();
  const unconfigured = await setup(page, "");
  await page.goto(origin + "/solutions");
  await page.getByText("Free trial").click();
  expect(unconfigured.remote).toEqual([]);
  expect(unconfigured.errors).toEqual([]);
});
test("the old first touch must be removed before a new opt-in", async ({
  page,
}) => {
  const { remote, errors } = await setup(page);
  await page.context().addCookies([
    { url: origin, name: "sf_analytics_consent", value: "denied" },
    { url: origin, name: "sf_seo_linked", value: "1" },
  ]);
  await page.goto(origin + tool);
  await page.locator("[data-cookie-settings]").click();
  await page.getByRole("button", { name: "Accept" }).click();
  await expect(page.getByRole("status")).toContainText("Analytics are off");
  expect(remote).toEqual([]);
  expect((await cookie(page, "sf_analytics_consent"))?.value).toBe("denied");
  await page.route("**/api/seo/withdraw", (route) =>
    route.fulfill({
      status: 204,
      headers: { "set-cookie": "sf_seo_linked=; Path=/; Max-Age=0; Secure" },
    }),
  );
  await page.getByRole("button", { name: "Accept" }).click();
  await expect.poll(() => remote.length).toBe(1);
  expect((await cookie(page, "sf_analytics_consent"))?.value).toBe("granted");
  expect(errors).toEqual([]);
});
