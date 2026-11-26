import { expect, test } from "playwright/test";

import { baseUrl } from "./helpers";

test("sidebar responds immediately when a destination is still loading", async ({ page }) => {
  await page.goto(`${baseUrl}/dashboard`, { waitUntil: "networkidle" });
  await page.route(/\/projects\?_rsc=/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.continue();
  });

  const navigation = page.getByRole("complementary", { name: "Primary navigation" }).getByRole("link", { name: "Projects" }).click();
  await expect(page.getByRole("status", { name: "Opening page" })).toBeVisible();
  await navigation;
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole("status", { name: "Opening page" })).toHaveCount(0);
});
