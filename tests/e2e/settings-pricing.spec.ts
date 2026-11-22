import { expect, test } from "playwright/test";
import { mkdir } from "node:fs/promises";

import { baseUrl } from "./helpers";

const viewports = [
  [1440, 900],
  [1280, 720],
  [768, 1024],
  [390, 844],
  [360, 800],
] as const;
for (const [width, height] of viewports) {
  test(`pricing settings preserve the approved layout and local controls at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors: string[] = [];
    const writes: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("request", (request) => {
      if (
        !["GET", "HEAD"].includes(request.method()) &&
        request.url().includes("/api/")
      )
        writes.push(request.method());
    });
    await page.goto(`${baseUrl}/settings?tab=pricing`);
    await expect(
      page.getByRole("heading", { name: "Pricing settings", exact: true }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("navigation", { name: "Settings sections", exact: true })
        .getByRole("link", { name: "Pricing", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".danger-zone")).toHaveCount(0);
    const base = page.getByRole("textbox", {
      name: "Base rate per inch",
      exact: true,
    });
    await expect(base).toHaveValue("26");
    await mkdir(".scratch/settings-pricing/implementation", {
      recursive: true,
    });
    await page.screenshot({
      path: `.scratch/settings-pricing/implementation/pricing-${width}x${height}.png`,
      fullPage: true,
    });
    expect(
      await page.evaluate(() =>
        Math.max(0, document.documentElement.scrollWidth - innerWidth),
      ),
    ).toBe(0);
    const nav = page.locator(width >= 768 ? ".sidebar" : ".mobile-nav");
    const before = await nav.boundingBox();
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    const after = await nav.boundingBox();
    expect(after?.y).toBe(before?.y);
    if (width < 768)
      expect(Math.round((after?.y ?? 0) + (after?.height ?? 0))).toBe(height);
    await base.focus();
    await base.fill("-1");
    await expect(base).toHaveAttribute("aria-invalid", "true");
    await expect(
      page.getByRole("button", { name: "Save changes", exact: true }),
    ).toBeDisabled();
    await base.fill("28.75");
    await expect(base).toHaveAttribute("aria-invalid", "false");
    await expect(page.getByRole("status")).toContainText("Unsaved changes");
    expect(
      await base.evaluate(
        (element) => getComputedStyle(element.parentElement!).outlineStyle,
      ),
    ).not.toBe("none");
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("textbox", { name: "Electrical hookup", exact: true }),
    ).toBeFocused();
    const summary = page
      .locator("summary")
      .filter({ hasText: "Advanced material costs" });
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("textbox", {
        name: "Aluminum returns: Base per letter",
        exact: true,
      }),
    ).not.toBeVisible();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("textbox", {
        name: "Aluminum returns: Base per letter",
        exact: true,
      }),
    ).toBeVisible();
    if (width <= 950)
      await page
        .locator("summary")
        .filter({ hasText: "Pricing category" })
        .click();
    await page
      .locator("button:visible")
      .filter({ hasText: /^General$/ })
      .click();
    await expect(
      page.getByRole("textbox", { name: "Material markup", exact: true }),
    ).toHaveValue("1.75");
    await page
      .locator("button:visible")
      .filter({ hasText: /^Labor Rates$/ })
      .click();
    await expect(
      page.getByRole("textbox", { name: "Production", exact: true }),
    ).toHaveValue("65");
    await page
      .locator("button:visible")
      .filter({ hasText: /^Channel Letters$/ })
      .click();
    await expect(base).toHaveValue("28.75");
    await expect(
      page.locator("button:visible").filter({ hasText: /^Cabinet Signs$/ }),
    ).toBeDisabled();
    expect(
      await page.evaluate(
        () => matchMedia("(prefers-reduced-motion: reduce)").matches,
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
    expect(writes).toEqual([]);
  });
}
