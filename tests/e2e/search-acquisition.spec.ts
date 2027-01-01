import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { expect, test, type Page } from "playwright/test";

const local = process.env.SEO_LOCAL_ORIGIN;
if (local && !/^http:\/\/(?:127\.0\.0\.1|\[::1\]):\d{1,5}$/.test(local)) {
  throw new Error(
    "SEO_LOCAL_ORIGIN must be an HTTP loopback origin with an explicit port",
  );
}
test.use({ offline: !local, serviceWorkers: "block", reducedMotion: "reduce" });
const origin = local || "https://signflow.invalid";
const build = resolve("apps/web", process.env.NEXT_DIST_DIR ?? ".next");
const site = resolve("apps/web/public");
const renderLanding = () =>
  execFileSync(
    process.execPath,
    [
      "-e",
      `
  global.fetch=async()=>{throw new Error("Offline verification")};
  require(process.argv[1]).routeModule.userland.GET().then(async r=>process.stdout.write(await r.text()));
`,
      resolve(build, "server/app/route.js"),
    ],
    {
      cwd: resolve("apps/web"),
      env: { NODE_ENV: "production" },
      encoding: "utf8",
    },
  );

async function preparePublicPages(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("response", (res) => {
    if (res.status() >= 400) errors.push(res.url());
  });
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    const path = decodeURIComponent(url.pathname);
    // Keep the existing real-time price integration offline. No other remote script is allowed.
    if (
      url.href ===
      "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js"
    )
      return route.fulfill({ contentType: "text/javascript", body: "" });
    if (url.origin !== origin) {
      errors.push("unexpected remote " + url.origin);
      return route.fulfill({ status: 204 });
    }
    // Embedded workspaces have separate tests and do not need tenant data here.
    if (
      route.request().resourceType() === "document" &&
      route.request().frame() !== page.mainFrame()
    )
      return route.fulfill({
        body: "<!doctype html>",
        contentType: "text/html",
      });
    if (local) {
      if (route.request().method() !== "GET" || path.startsWith("/api/")) {
        errors.push("unexpected application request " + path);
        return route.fulfill({ status: 403 });
      }
      return route.continue();
    }
    if (path === "/")
      return route.fulfill({ body: renderLanding(), contentType: "text/html" });
    if (
      ["/terms", "/refund", "/privacy"].includes(path) &&
      url.searchParams.has("_rsc")
    )
      return route.fulfill({
        path: resolve(build, "server/app" + path + ".rsc"),
        contentType: "text/x-component",
      });
    if (path.startsWith("/_next/static/"))
      return route.fulfill({
        path: resolve(build, path.slice("/_next/".length)),
      });
    if (path === "/_next/image") {
      const src = url.searchParams.get("url")!;
      expect(src).toMatch(/^\/landing\/assets\/[\w-]+\.webp$/);
      return route.fulfill({ path: resolve(site, "." + src) });
    }
    if (/^\/(guides|solutions|tools|privacy)(\/[a-z0-9-]+)?$/.test(path))
      return route.fulfill({
        path: resolve(build, "server/app" + path + ".html"),
      });
    if (/^\/(landing\/assets\/|brand\/|fonts\/|seo\/|favicon\.ico)/.test(path))
      return route.fulfill({ path: resolve(site, "." + path) });
    errors.push("unexpected path " + path);
    return route.fulfill({ status: 404 });
  });
  await page.addInitScript(() => {
    document.addEventListener("signflow:tool-complete", () => {
      document.documentElement.dataset.completions = String(
        Number(document.documentElement.dataset.completions || 0) + 1,
      );
    });
    window.print = () => {
      document.documentElement.dataset.printed = "true";
    };
  });
  return errors;
}

test("marketing links reach the HTML landing page and its pricing section", async ({
  page,
}) => {
  test.setTimeout(60000);
  const errors = await preparePublicPages(page);
  for (const [name, target] of [
    ["SignFlow home", "/"],
    ["Pricing", "/#pricing"],
    ["© SignFlow", "/"],
    ["Home", "/"],
    ["See pricing", "/#pricing"],
  ]) {
    await page.goto(origin + "/solutions/sign-shop-software");
    const link = page.getByRole("link", { name, exact: true });
    await expect(link).toHaveAttribute("href", target);
    await link.click();
    await expect(page).toHaveURL(origin + target);
    await expect(page.locator("footer [data-access-open]")).toHaveCount(1);
    if (target.endsWith("#pricing")) {
      await expect(page.locator("section#pricing")).toBeInViewport();
    }
  }
  expect(errors).toEqual([]);
});

if (local) {
  test("comparison navigation records the page where consent is granted", async ({
    page,
    context,
  }) => {
    const errors = await preparePublicPages(page);
    const touch = async () =>
      (await context.cookies()).find(
        (cookie) => cookie.name === "sf_seo_first_touch",
      )?.value;
    await page.goto(origin + "/guides");
    await page.locator('header a[href="/solutions/compare"]').click();
    await expect(page).toHaveURL(origin + "/solutions/compare");
    expect(await touch()).toBeUndefined();
    await page.getByRole("button", { name: "Accept", exact: true }).click();
    const first = await touch();
    expect(JSON.parse(decodeURIComponent(first!)).path).toBe(
      "/solutions/compare",
    );
    await page.locator('main a[href="/solutions/signflow-vs-vuely"]').click();
    await expect(page).toHaveURL(origin + "/solutions/signflow-vs-vuely");
    expect(await touch()).toBe(first);
    expect(errors).toEqual([]);
  });

  test("directory referral survives blog redirect and is removable on the real privacy page", async ({
    page,
    context,
  }) => {
    const errors = await preparePublicPages(page);
    const firstTouch = async () =>
      (await context.cookies()).find(
        (cookie) => cookie.name === "sf_seo_first_touch",
      )?.value;
    const query = "?utm_source=producthunt&utm_medium=referral";
    await page.goto(origin + "/blog" + query);
    await expect(page).toHaveURL(origin + "/guides" + query);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      "https://signflow.cn/guides",
    );
    expect(await firstTouch()).toBeUndefined();
    await page.getByRole("button", { name: "Accept", exact: true }).click();
    const first = await firstTouch();
    expect(JSON.parse(decodeURIComponent(first!))).toEqual({
      source: "producthunt",
      path: "/guides",
      at: expect.any(String),
    });
    await page.locator('header a[href="/solutions"]').click();
    await expect(page).toHaveURL(origin + "/solutions");
    expect(await firstTouch()).toBe(first);
    await page.getByRole("link", { name: "Cookie settings" }).click();
    await page.locator("[data-cookie-settings]").click();
    await page.getByRole("button", { name: "Reject", exact: true }).click();
    expect(await firstTouch()).toBeUndefined();
    expect(errors).toEqual([]);
  });

  test("Next HTTP exposes all canonical pages, feeds, redirects and real 404s", async ({
    request,
  }) => {
    test.setTimeout(120000);
    const get = async (path: string, status = 200) => {
      const response = await request.get(origin + path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(status);
      return response;
    };
    const site = "https://signflow.cn";
    expect(await (await get("/robots.txt")).text()).toContain(
      "Sitemap: " + site + "/sitemap.xml",
    );
    const sitemap = await (await get("/sitemap.xml")).text();
    const locations = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map(
      (m) => new URL(m[1]).href,
    );
    expect(new Set(locations).size).toBe(52);
    for (const location of locations) {
      const { pathname } = new URL(location);
      expect(location).toBe(site + pathname);
      const page = await get(pathname);
      expect(page.headers()["x-robots-tag"] || "").not.toContain("noindex");
      const html = await page.text();
      expect(
        html.includes('<link rel="canonical" href="' + location + '"'),
        pathname,
      ).toBe(true);
      expect(
        html.includes('name="robots" content="index, follow'),
        pathname,
      ).toBe(true);
    }
    const rss = await (await get("/guides/feed.xml")).text();
    expect(
      [...rss.matchAll(/<guid[^>]*>(.*?)<\/guid>/g)].map((m) => m[1]).sort(),
    ).toEqual(
      locations.filter((url) => url.startsWith(site + "/guides/")).sort(),
    );
    expect((await get("/blog", 308)).headers().location).toBe("/guides");
    for (const section of ["guides", "solutions", "tools"]) {
      await get("/" + section + "/missing-signflow-page", 404);
    }
    await get("/solutions/signflow-vs-unknown", 404);
    const trial = await get("/free-trial", 307);
    const destination = new URL(trial.headers().location, origin);
    expect(destination.pathname).toBe("/login");
    expect(destination.searchParams.get("next")).toBe("/dashboard");
    expect(
      (await (await get("/login")).text()).includes('content="noindex'),
    ).toBe(true);
  });
}

async function pauseChecklistScripts(page: Page) {
  let resume!: () => void;
  const scriptsReady = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route("**/_next/static/**/*.js*", async (route) => {
    await scriptsReady;
    await route.fallback();
  });
  await page.goto(origin + "/tools/site-survey-checklist", {
    waitUntil: "commit",
  });
  return resume;
}

test("records a single checklist completion even if the Next scripts are still loading", async ({
  page,
}) => {
  const errors = await preparePublicPages(page);
  const resume = await pauseChecklistScripts(page);
  try {
    await page.getByRole("button", { name: "Accept", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Print checklist" }),
    ).toBeDisabled();
    const tasks = page.getByRole("checkbox");
    await expect(tasks).toHaveCount(12);
    for (const item of await tasks.all()) await item.check();
    await expect(page.locator("html")).toHaveAttribute("data-completions", "1");
  } finally {
    resume();
  }
  await expect(page.getByRole("status")).toHaveText("12 of 12 checked");
  await expect(page.locator("html")).toHaveAttribute("data-completions", "1");
  expect(errors).toEqual([]);
});

test("preserves checklist input entered before hydration", async ({ page }) => {
  const errors = await preparePublicPages(page);
  const resume = await pauseChecklistScripts(page);
  const tasks = page.getByRole("checkbox");
  const progress = page.locator("main").getByRole("status");
  try {
    await tasks.first().check();
    await expect(tasks.first()).toBeChecked();
    await expect(progress).toHaveText("0 of 12 checked");
  } finally {
    resume();
  }
  await expect(progress).toHaveText("1 of 12 checked");
  await tasks.nth(1).check();
  await expect(progress).toHaveText("2 of 12 checked");
  await expect(tasks.first()).toBeChecked();
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.locator("input:checked")).toHaveCount(0);
  await expect(progress).toHaveText("0 of 12 checked");
  expect(errors).toEqual([]);
});

for (const [width, height] of [
  [1440, 900],
  [1280, 720],
  [768, 1024],
  [390, 844],
  [360, 800],
]) {
  test(
    "comparison directory and product workflows at " + width,
    async ({ page }, info) => {
      test.setTimeout(65000);
      const errors = await preparePublicPages(page);
      await page.setViewportSize({ width, height });
      const shot = async (name: string) => {
        await page.evaluate(() => document.fonts.ready);
        await page
          .locator("main img")
          .first()
          .evaluate((img: HTMLImageElement) => img.decode());
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth - innerWidth,
          ),
        ).toBeLessThanOrEqual(0);
        await page.screenshot({
          path: info.outputPath(name + "-" + width + ".png"),
          fullPage: true,
          animations: "disabled",
        });
      };
      await page.goto(origin + "/guides");
      await page.getByRole("button", { name: "Reject", exact: true }).click();
      const link = page
        .getByRole("navigation", { name: "Resources" })
        .getByRole("link", { name: "Compare", exact: true });
      await page.keyboard.press("Tab");
      await link.focus();
      await expect(link).toBeFocused();
      expect(
        await link.evaluate((el) => getComputedStyle(el).outlineStyle),
      ).not.toBe("none");
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(origin + "/solutions/compare");
      const choices = page.locator('main a[href^="/solutions/signflow-vs-"]');
      await expect(choices).toHaveCount(6);
      await shot("compare");
      const slugs = await choices.evaluateAll((links) =>
        links.map((link) => link.getAttribute("href")!),
      );
      for (const slug of slugs) {
        await page.locator('main a[href="' + slug + '"]').press("Enter");
        await expect(page).toHaveURL(origin + slug);
        const article = page.locator("article");
        await expect(article.locator("h1")).toHaveText(/^SignFlow vs .+/);
        await expect(article.locator("tbody tr")).toHaveCount(3);
        await expect(article.locator('a[href^="https://"]')).toHaveCount(1);
        await expect(article.locator('a[href="/free-trial"]')).toHaveCount(2);
        for (const resource of await article.locator("aside a").all()) {
          expect((await resource.innerText()).trim().length).toBeGreaterThan(3);
        }
        await shot(slug.split("/").pop()!);
        await page.getByRole("link", { name: "Compare workflows" }).click();
        await expect(article.locator("table")).toBeInViewport();
        await page.getByRole("link", { name: "All comparisons" }).click();
        await expect(page).toHaveURL(origin + "/solutions/compare");
      }
      expect(errors).toEqual([]);
    },
  );

  test("organic landing to tools at " + width, async ({ page }, info) => {
    test.setTimeout(65000);
    const errors = await preparePublicPages(page);
    await page.setViewportSize({ width, height });
    const shot = async (name: string) => {
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
        name,
      ).toBeLessThanOrEqual(0);
      await page.screenshot({
        path: info.outputPath(name + "-" + width + ".png"),
        animations: "disabled",
      });
    };
    await page.goto(origin + "/");
    await expect(page.locator(".resource-card h3 a")).toHaveCount(3);
    await expect(page.locator(".resource-card b a")).toHaveCount(3);
    await expect(page.locator("footer [data-access-open]")).toHaveCount(1);
    await expect(
      page.getByRole("button", { name: "Reject", exact: true }),
    ).toBeVisible();
    await shot("home");
    await page.getByRole("button", { name: "Reject", exact: true }).click();
    await page.locator('footer a[href="/guides"]').click();
    await expect(page.locator("main h3")).toHaveCount(30);
    await expect(page.locator("main img").first()).toHaveJSProperty(
      "complete",
      true,
    );
    await shot("guides");
    await page.keyboard.press("Tab");
    await expect(page.getByText("Skip to content")).toBeFocused();
    expect(
      await page
        .locator(":focus")
        .evaluate((el) => getComputedStyle(el).outlineStyle),
    ).not.toBe("none");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(origin + "/guides#content");
    await page.locator('a[href="/guides/storefront-survey"]').click();
    await expect(page.locator("article h1")).toBeVisible();
    await expect(page.locator("article aside a").first()).not.toBeEmpty();
    await expect(
      page.locator('article header a[href="/tools/site-survey-checklist"]'),
    ).toBeVisible();
    await shot("story");
    await page
      .getByRole("navigation", { name: "On this page" })
      .getByRole("link")
      .first()
      .click();
    await expect(page).toHaveURL(/#part-1$/);
    await page.locator('header a[href="/solutions"]').click();
    await shot("solutions");
    await page.locator('a[href="/solutions/sign-business-leads"]').click();
    await expect(
      page.getByRole("link", { name: "Explore opportunities" }),
    ).toHaveAttribute("href", "/opportunities");
    await expect(
      page.locator('header a[href="/free-trial"]').first(),
    ).toBeVisible();
    await shot("leads");
    await page.locator('header a[href="/tools"]').click();
    await shot("tools");
    await page.locator('a[href="/tools/sign-area-calculator"]').click();
    await page.getByRole("button", { name: "Calculate area" }).click();
    await expect(page.locator("form").getByRole("alert")).toBeVisible();
    await page.getByLabel("Width in feet").fill("12");
    await page.getByLabel("Width in inches").fill("6");
    await page.getByLabel("Height in feet").fill("3");
    expect(
      await page
        .locator("form")
        .evaluate((form) => [...new FormData(form).keys()]),
    ).toEqual([]);
    await page.getByLabel("Height in feet").press("Enter");
    await expect(page.getByRole("status")).toContainText("37.5");
    await expect(page.getByRole("status")).toContainText("5,400");
    await expect(page.locator("html")).toHaveAttribute("data-completions", "1");
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot("area");
    await page.getByRole("button", { name: "Clear" }).click();
    await expect(page.getByRole("status")).not.toContainText("37.5");
    await page.locator('a[href="/tools/site-survey-checklist"]').click();
    const tasks = page.getByRole("checkbox");
    await expect(tasks).toHaveCount(12);
    await tasks.first().focus();
    await page.keyboard.press("Space");
    await expect(tasks.first()).toBeChecked();
    for (const item of (await tasks.all()).slice(1)) await item.check();
    await expect(page.getByRole("status")).toHaveText("12 of 12 checked");
    await expect(page.locator("html")).toHaveAttribute("data-completions", "1");
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(page.getByRole("status")).toHaveText("0 of 12 checked");
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot("checklist");
    await page.getByRole("button", { name: "Print checklist" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-printed", "true");
    await page.emulateMedia({ media: "print" });
    await expect(page.getByText(/Site \/ suite/)).toBeVisible();
    await expect(
      page.getByText("SignFlow · signflow.cn/tools/site-survey-checklist"),
    ).toBeVisible();
    await expect(page.locator("footer")).toBeHidden();
    await expect(page.getByRole("checkbox")).toHaveCount(12);
    if (width === 1440)
      await page.pdf({
        path: info.outputPath("checklist.pdf"),
        format: "Letter",
        margin: {
          top: "0.4in",
          bottom: "0.4in",
          left: "0.5in",
          right: "0.5in",
        },
      });
    await page.emulateMedia({ media: "screen", colorScheme: "dark" });
    await page.goto(origin + "/guides");
    await shot("dark");
    await page.getByRole("link", { name: "Cookie settings" }).click();
    await page.locator("[data-cookie-settings]").click();
    await expect(page.getByRole("button", { name: "Reject" })).toBeFocused();
    await shot("privacy");
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-cookie-settings]")).toBeFocused();
    expect(errors).toEqual([]);
  });
}
