import { expect, test } from "playwright/test";
import { mkdir } from "node:fs/promises";

import { baseUrl } from "./helpers";

const sections = [
  ["Organization", "organization"],
  ["Preferences", "preferences"],
  ["Survey", "survey"],
  ["Sign Codes", "sign-codes"],
  ["Diagrams", "diagrams"],
  ["Pricing", "pricing"],
  ["Billing", "billing"],
  ["Account", "account"],
] as const;

for (const [width, height] of [
  [1440, 900],
  [1280, 720],
  [768, 1024],
  [390, 844],
  [360, 800],
] as const) {
  test(`all Settings sections use one top tab row at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.goto(`${baseUrl}/settings?tab=organization`);

    const nav = page.getByRole("navigation", { name: "Settings sections" });
    await expect(nav).toBeVisible();
    const links = nav.getByRole("link");
    await expect(links).toHaveCount(sections.length);
    const topEdges = await links.evaluateAll((items) =>
      items.map((item) => Math.round(item.getBoundingClientRect().top)),
    );
    expect(new Set(topEdges).size).toBe(1);

    for (const [label, tab] of sections) {
      const link = nav.getByRole("link", { name: label, exact: true });
      await link.click();
      await expect(page).toHaveURL(new RegExp(`/settings\\?tab=${tab}$`));
      await expect(
        page
          .getByRole("navigation", { name: "Settings sections" })
          .getByRole("link", { name: label, exact: true }),
      ).toHaveAttribute("aria-current", "page");
      await expect(
        page.getByRole("heading", {
          name: tab === "pricing" ? "Pricing settings" : label,
          exact: true,
        }),
      ).toBeVisible();
      const activeTabPosition = await page
        .getByRole("navigation", { name: "Settings sections" })
        .evaluate((element) => {
          const active = element.querySelector('[aria-current="page"]');
          const navBounds = element.getBoundingClientRect();
          const activeBounds = active?.getBoundingClientRect();
          return {
            navLeft: navBounds.left,
            navRight: navBounds.right,
            activeLeft: activeBounds?.left ?? -1,
            activeRight: activeBounds?.right ?? -1,
          };
        });
      expect(activeTabPosition.activeLeft).toBeGreaterThanOrEqual(
        activeTabPosition.navLeft - 1,
      );
      expect(activeTabPosition.activeRight).toBeLessThanOrEqual(
        activeTabPosition.navRight + 1,
      );
    }

    await nav.getByRole("link", { name: "Pricing", exact: true }).click();
    await expect(page).toHaveURL(/\/settings\?tab=pricing$/);
    await expect(
      page.getByRole("heading", { name: "Pricing settings", exact: true }),
    ).toBeVisible();
    await mkdir(".scratch/settings-tabs/evidence", { recursive: true });
    await page.screenshot({
      path: `.scratch/settings-tabs/evidence/task-122-${width}x${height}.png`,
      fullPage: true,
    });
    const firstLink = nav.getByRole("link", {
      name: "Organization",
      exact: true,
    });
    await firstLink.focus();
    await expect(firstLink).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(
      nav.getByRole("link", { name: "Preferences", exact: true }),
    ).toBeFocused();

    expect(
      await page.evaluate(() =>
        Math.max(0, document.documentElement.scrollWidth - innerWidth),
      ),
    ).toBe(0);
    expect(errors).toEqual([]);
  });
}
