import { expect, test } from "playwright/test";

import { baseUrl } from "./helpers";

const viewports = [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 360, height: 800 },
] as const;

test("product prototype exposes the shared interactive application surfaces", async ({ browser }) => {
  test.setTimeout(90_000);
  for (const viewport of viewports) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));

    for (const [path, heading] of [
      ["/dashboard", "Welcome back"],
      ["/artwork", "Artwork"],
      ["/proposal-templates", "Templates"],
      ["/settings", "Settings"],
    ] as const) {
      await page.goto(`${baseUrl}${path}`, { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { name: new RegExp(heading) })).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${path} must not overflow at ${viewport.width}px`).toBeLessThanOrEqual(0);
    }

    await page.goto(`${baseUrl}/dashboard`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Feedback", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Send feedback" })).toBeVisible();
    await page.getByRole("button", { name: "Close feedback" }).click();
    await expect(page.getByRole("button", { name: "Feedback", exact: true })).toBeFocused();

    await page.screenshot({
      path: `.scratch/vuely-product-prototype/dashboard-${viewport.width}x${viewport.height}.png`,
      fullPage: true,
    });
    expect(errors).toEqual([]);
    await context.close();
  }
});
