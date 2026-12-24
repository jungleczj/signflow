import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect, test } from "playwright/test";
import { opportunityTestRecords } from "../../apps/web/app/opportunities/opportunity.test-fixture";

const site = resolve("apps/web/public");
const build = resolve("apps/web", process.env.NEXT_DIST_DIR ?? ".next");
const widths = [
  [1440, 900],
  [1280, 720],
  [820, 1180],
  [768, 1024],
  [390, 844],
  [360, 800],
  [320, 700],
];

// The photo, wordmark and animated header must share one coordinate system.
// Serve only the local landing artifact. No server, credentials or external requests.
for (const [width, height] of widths) {
  test(`landing signage and gallery at ${width}px`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (e) => {
      if (e.type() === "error") errors.push(e.text());
    });
    await page.setViewportSize({ width, height });
    await page.route("**/*", async (route) => {
      const { origin, pathname, searchParams } = new URL(route.request().url());
      if (origin === "https://tile.openstreetmap.org")
        return route.fulfill({
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#eff1e7"/></svg>',
        });
      if (origin !== "https://signflow.invalid")
        return route.fulfill({ status: 204 });
      if (pathname === "/landing/opportunity-map") {
        return route.fulfill({
          path: resolve(build, "server/app/landing/opportunity-map.html"),
        });
      }
      if (pathname.startsWith("/_next/static/")) {
        return route.fulfill({
          path: resolve(build, pathname.slice("/_next/".length)),
        });
      }
      if (
        pathname === "/api/public-opportunities" &&
        searchParams.get("region") === "US:TX:CITY:AUSTIN" &&
        searchParams.get("scope") === "catalog"
      ) {
        return route.fulfill({
          json: {
            items: opportunityTestRecords,
            totalCount: opportunityTestRecords.length,
            nextCursor: null,
            degradedSources: [],
          },
        });
      }
      if (pathname === "/") {
        const html = await readFile(
          resolve(site, "landing/index.html"),
          "utf8",
        );
        return route.fulfill({
          contentType: "text/html",
          body: html.replaceAll('src="assets/', 'src="/landing/assets/'),
        });
      }
      if (
        pathname.startsWith("/landing/assets/") ||
        pathname.startsWith("/fonts/") ||
        pathname === "/favicon.ico"
      ) {
        return route.fulfill({ path: resolve(site, "." + pathname) });
      }
      return route.fulfill({ status: 404 });
    });
    await page.goto("https://signflow.invalid/");
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    const image = page.locator(".hero-photo");
    const checkScene = async (scene: "day" | "dusk") => {
      await expect
        .poll(() =>
          image.evaluate((photo: HTMLImageElement) => photo.currentSrc),
        )
        .toBe(`https://signflow.invalid/landing/assets/signflow-${scene}.webp`);
      await image.evaluate((photo: HTMLImageElement) => photo.decode());
      const day = scene === "day";
      const blank = day ? "gallery-site-day.webp" : "gallery-site.webp";
      const finished = day ? "gallery-day.webp" : "gallery-lit.webp";
      const photos = await page
        .locator('img[src*="gallery-"]:not(.twilight), image[href*="gallery-"]')
        .evaluateAll((els) =>
          els.map((el) =>
            (el.getAttribute("src") ?? el.getAttribute("href"))
              ?.split("/")
              .pop(),
          ),
        );
      expect(photos.length).toBeGreaterThanOrEqual(16);
      expect(
        photos.every((src) =>
          [blank, finished, "gallery-day.webp"].includes(src!),
        ),
      ).toBe(true);
      await expect(page.locator("#placement .backlight").first()).toHaveCSS(
        "display",
        day ? "none" : "inline",
      );
      await expect(page.locator(".viewer .lightfall")).toHaveCSS(
        "display",
        day ? "none" : "block",
      );
      await expect(page.locator(".sun-switch .day")).toHaveAttribute(
        "aria-pressed",
        String(day),
      );
      await expect(page.locator(".before-after img").first()).toHaveAttribute(
        "src",
        "/landing/assets/" + blank,
      );
      await expect(
        page.locator('.proof-images img[data-img="forma"]'),
      ).toHaveAttribute("src", "/landing/assets/" + finished);
      expect(
        await page
          .locator(".resource-card")
          .nth(1)
          .evaluate((el) => getComputedStyle(el, "::before").backgroundImage),
      ).toContain(blank);
      const lettering = page.locator(".hero .shop-logo").first();
      if (scene === "day") {
        await expect(lettering).toHaveCSS("text-shadow", "none");
        await expect(page.locator(".hero .band-return")).toHaveCSS(
          "box-shadow",
          "none",
        );
      } else {
        await expect(lettering).not.toHaveCSS("text-shadow", "none");
      }
    };
    await checkScene("day");
    const bounds = await image.boundingBox();
    expect(bounds).toBeTruthy();
    const { x, width: w, height: h } = bounds!;
    expect(w / h).toBeCloseTo(1672 / 941, 2);
    expect(x + (w * 440) / 1672).toBeGreaterThan(0);
    expect(x + (w * 990) / 1672).toBeLessThan(width);
    const band = await page.locator(".hero .logo-band").boundingBox();
    expect(Math.abs((band!.width / w) * 1672 - 1120)).toBeLessThan(2);
    expect(Math.abs(((band!.y - bounds!.y) / h) * 941 - 776)).toBeLessThan(2);
    const corner = await page.locator(".band-return").boundingBox();
    expect(Math.abs(band!.x + band!.width - corner!.x)).toBeLessThan(0.5);
    expect(Math.abs(band!.y - corner!.y)).toBeLessThan(0.5);
    await page.screenshot({ path: info.outputPath("hero.png") });
    const toggle = page.locator("[data-motion-toggle]");
    const track = page.locator(".logo-band .marquee-track");
    const state = () =>
      track.evaluate((el) => el.getAnimations()[0]?.playState);
    await expect.poll(state).toBe("running");
    await toggle.click();
    await expect.poll(state).toBe("paused");
    // playState changes before the compositor commits the final paused frame.
    await track.evaluate((el) => el.getAnimations()[0].ready.then(() => {}));
    const phase = () =>
      page
        .locator(".marquee-track")
        .evaluateAll((strips) =>
          strips.map((strip) => strip.getAnimations()[0].currentTime),
        );
    const [front, side] = await phase();
    expect(side).toBe(front);
    const theme = page.locator("#site-theme-button");
    await theme.click();
    await checkScene("dusk");
    expect(await image.boundingBox()).toEqual(bounds);
    expect(await page.locator(".hero .logo-band").boundingBox()).toEqual(band);
    await page.screenshot({ path: info.outputPath("hero-dark.png") });
    await theme.click();
    await checkScene("day");
    expect(await phase()).toEqual([front, side]);
    await page.locator(".logo-band .marquee").press("ArrowRight");
    const [forward, continuation] = await phase();
    expect(continuation).toBe(forward);
    expect(forward).not.toEqual(front);
    await toggle.click();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(state).toBe("paused");
    await expect(toggle).toBeHidden();
    const gallery = page.locator("#tour");
    await expect(gallery.locator(".study-item")).toHaveCount(8);
    await gallery.locator(".discovery-preview").evaluate((el) =>
      el.scrollIntoView({
        block: "center",
        inline: "center",
        behavior: "instant",
      }),
    );
    const map = gallery.frameLocator(".discovery-preview");
    const overview = map.getByRole("region", { name: "U.S. opportunity map" });
    await expect(overview).toBeInViewport();
    await expect(overview.getByText("Illustrative distribution")).toBeVisible();
    await expect(
      map.locator("[data-map-point], [data-map-cluster]"),
    ).toHaveCount(0);
    const nationalMap = overview.locator("[data-us-artwork]");
    await expect(nationalMap).toHaveCSS("color-scheme", "light");
    await expect(nationalMap).toHaveCSS("background-image", /us-markets\.svg/);
    await expect(overview.getByRole("button")).toHaveCount(7);
    await page.screenshot({ path: info.outputPath("national.png") });
    const austin = map.getByRole("button", { name: "Explore Austin, TX" });
    await austin.press("Enter");
    await expect(
      map.getByRole("region", { name: "Opportunity map" }),
    ).toBeVisible();
    await expect(map.getByText("OpenStreetMap")).toBeInViewport();
    const artwork = map.locator("[data-austin-artwork]");
    await expect(artwork).toHaveCSS("color-scheme", "light");
    await expect(artwork).toHaveCSS("background-image", /austin\.svg/);
    await expect(map.getByText("City of Austin")).toBeInViewport();
    await page.screenshot({ path: info.outputPath("gallery.png") });
    await map.getByRole("button", { name: "Zoom in" }).click();
    await map.getByRole("button", { name: "Reset map" }).click();
    await map.locator("[data-map-point], [data-map-cluster]").first().click();
    if (!(await map.locator("[data-map-summary]").count())) {
      await map.locator("[data-map-point]").first().click();
    }
    await expect(map.locator("[data-map-details]")).toBeInViewport();
    await page.screenshot({ path: info.outputPath("selection.png") });
    const selectedPoint = await map
      .locator("[data-map-summary]")
      .getAttribute("data-map-summary");
    const selection = map.locator('[data-map-point][aria-pressed="true"]');
    await expect(selection).toHaveAttribute("data-map-point", selectedPoint!);
    const pointIsVisible = () =>
      selection.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return element.contains(
          document.elementFromPoint(x + width / 2, y + height / 2),
        );
      });
    await expect.poll(pointIsVisible, { timeout: 1500 }).toBe(true);
    const pinColor = () =>
      selection
        .locator("span")
        .evaluate((el) => getComputedStyle(el).backgroundColor);
    const lightPin = await pinColor();
    await theme.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(map.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(map.locator("[data-map-summary]")).toHaveAttribute(
      "data-map-summary",
      selectedPoint!,
    );
    await expect(selection).toHaveAttribute("data-map-point", selectedPoint!);
    await expect.poll(pinColor).not.toBe(lightPin);
    await expect.poll(pointIsVisible).toBe(true);
    await map.getByRole("button", { name: "Reset map" }).click();
    await expect(artwork).toHaveCSS("color-scheme", "dark");
    await map.getByRole("button", { name: "Back to U.S. map" }).click();
    await expect(austin).toBeFocused();
    await expect(nationalMap).toHaveCSS("color-scheme", "dark");
    await page.screenshot({ path: info.outputPath("national-dark.png") });
    if (width <= 760) {
      await page.locator('[data-view="placement"]').click();
      await expect(page.locator('[data-view="placement"]')).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    } else {
      await page.locator("#next").click();
      await expect(page.locator("#prev")).toBeEnabled();
      await gallery.focus();
      await page.keyboard.press("ArrowRight");
    }
    const scale = page.getByRole("slider", { name: "Scale", exact: true });
    await scale.focus();
    await page.keyboard.press("ArrowRight");
    await expect(scale).toHaveValue("101");
    await expect(page.locator(".params output").first()).toHaveText("101%");
    const frame = page.locator("#placement polygon");
    const survey = page.locator("#survey-frame polygon");
    const before = await frame.getAttribute("points");
    const measured = await survey.getAttribute("points");
    await page
      .getByRole("slider", { name: "Position", exact: true })
      .press("ArrowLeft");
    expect(await frame.getAttribute("points")).not.toEqual(before);
    expect(await survey.getAttribute("points")).toEqual(measured);
    await page
      .getByRole("slider", { name: "Before and after comparison" })
      .press("End");
    await expect(page.locator(".stage:not(.facade)")).toHaveCSS(
      "--pos",
      "100%",
    );
    await page.locator(".sun-switch .day").click();
    await expect(page.locator(".daylight")).toHaveAttribute(
      "aria-hidden",
      "false",
    );
    await page.locator(".sun-switch .night").click();
    await expect(page.locator(".daylight")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    await page.locator(".angle-ui input").press("ArrowRight");
    await expect(page.locator(".angle-ui output")).toHaveText("-31°");
    await page
      .locator(".angle-ui")
      .evaluate((el) =>
        el.scrollIntoView({ block: "center", behavior: "instant" }),
      );
    expect(
      await page
        .locator(".viewer:not(.daylight-test)")
        .evaluate((el) => el.scrollTop),
    ).toBe(0);
    await page.screenshot({ path: info.outputPath("lighting.png") });
    if (width <= 760) await page.locator('[data-view="proposal"]').click();
    else await page.locator(".study-item").last().scrollIntoViewIfNeeded();
    await expect(page.locator(".demo-slide")).toBeInViewport({ ratio: 0.9 });
    await expect(
      page.locator('.demo-slide [data-accuracy="VISUAL_ONLY"]'),
    ).toHaveText("Visual only · Draft");
    const total = await page
      .locator(".demo-slide [data-estimate-total]")
      .innerText();
    expect(total).toBe("$8,780.00");
    await expect(page.locator("[data-estimate-total]")).toHaveText([
      total,
      total,
      total,
    ]);
    await page.screenshot({ path: info.outputPath("proposal.png") });
    const comparison = page.locator("#comparison-slider");
    await comparison.press("Home");
    await expect(page.locator(".before-after")).toHaveCSS("--split", "0%");
    const picks = page.locator(".page-picks button");
    const stack = page.locator(".proof-stack");
    const stackHeight = await stack.evaluate((el) => el.clientHeight);
    for (const i of [1, 2, 0]) {
      if (i === 0) await picks.nth(i).press("Enter");
      else await picks.nth(i).click();
      const sheet = page.locator('.folio[aria-hidden="false"]');
      await expect(sheet).toHaveAttribute("data-sheet", String(i));
      if (i === 1) {
        const budget = sheet.locator(".estimate-list dd");
        await expect(budget).toHaveCount(6);
        await expect(budget.last()).toBeVisible();
        expect(await budget.last().innerText()).toBe(total);
        await expect(page.locator("[data-costs] dd")).toHaveText(
          await budget.allTextContents(),
        );
      }
      expect(await stack.evaluate((el) => el.clientHeight)).toBe(stackHeight);
      expect(
        await sheet.evaluate((el) =>
          Math.max(
            el.scrollHeight - el.clientHeight,
            el.scrollWidth - el.clientWidth,
          ),
        ),
      ).toBe(0);
    }
    const steps = page.locator("[data-demo-step]");
    for (let i = 0; i < 8; i++) {
      await steps.nth(i).click();
      const step = await steps.nth(i).getAttribute("data-demo-step");
      await expect(page.locator(".demo-panel.active")).toHaveAttribute(
        "data-demo-panel",
        step!,
      );
      await expect(page.locator(".demo-panel[inert]")).toHaveCount(7);
      if (step === "pricing") {
        const amount = page.locator("[data-costs] dd").last();
        await amount.evaluate((el) =>
          el.scrollIntoView({ block: "center", behavior: "instant" }),
        );
        // An absolutely positioned photo can cover a visible, correctly priced list.
        await expect
          .poll(() =>
            amount.evaluate((el) => {
              const { x, y, width, height } = el.getBoundingClientRect();
              return el.contains(
                document.elementFromPoint(x + width / 2, y + height / 2),
              );
            }),
          )
          .toBe(true);
      }
      if (step === "proposal" || step === "signatures") {
        const panel = page.locator(".demo-panel.active .proposal-preview");
        await expect(panel.locator("[data-estimate-total]")).toBeVisible();
        const specs = await panel.locator(".proposal-spec").boundingBox();
        const summary = await panel.locator(".proposal-amount").boundingBox();
        expect(specs!.x + specs!.width).toBeLessThan(summary!.x);
        if (step === "signatures") {
          await expect(panel.locator("small span")).toHaveText([
            "✓ Seller signed",
            "✓ Client signed",
          ]);
        }
      }
    }
    await steps.last().press("ArrowRight");
    await expect(steps.first()).toBeFocused();
    await page.locator("#billing-annual").click();
    const price = page.locator(".price-value").first();
    await expect(price).toHaveText((await price.getAttribute("data-annual"))!);
    await page.locator("#billing-monthly").click();
    await expect(price).toHaveText((await price.getAttribute("data-monthly"))!);
    await page.locator("#quotes-slider").press("ArrowRight");
    await expect(page.locator("#roi-total")).toHaveText("$113,400");
    const faq = page.locator(".faq-button").first();
    await faq.press("Enter");
    await expect(page.locator(".faq-answer").first()).toBeVisible();
    await faq.press("Enter");
    await expect(page.locator(".faq-answer").first()).toBeHidden();
    await theme.click();
    await expect(map.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator("footer [data-access-open]")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBe(0);
    expect(errors).toEqual([]);
  });
}
