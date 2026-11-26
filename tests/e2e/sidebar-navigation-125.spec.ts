import { expect, test } from "playwright/test";

import { baseUrl } from "./helpers";

const destinations = [
  ["Home", "/dashboard"],
  ["Opportunities", "/opportunities"],
  ["Projects", "/projects"],
  ["Artwork", "/artwork"],
  ["Templates", "/proposal-templates"],
  ["Settings", "/settings"],
] as const;

test("every desktop sidebar link opens its destination and marks it active", async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${baseUrl}/dashboard`);

  for (const [label, href] of destinations) {
    const sidebar = page.getByRole("complementary", { name: "Primary navigation" });
    const link = sidebar.locator(`a[href="${href}"]`);
    await expect(link).toHaveAttribute("href", href);
    await expect(link).toContainText(label);
    await link.click();
    await expect(page).toHaveURL(`${baseUrl}${href}`);
    await expect(link).toHaveAttribute("aria-current", "page");
    await expect(sidebar.locator('a[aria-current="page"]')).toHaveCount(1);
    await expect(page.locator("body")).not.toContainText("Application error");
  }

  await expect(
    page.getByRole("complementary", { name: "Primary navigation" })
      .getByRole("link", { name: "Help & support" }),
  ).toHaveAttribute("href", "mailto:support@signflow.app");
  expect(errors).toEqual([]);
});

test("shared navigation fits the five required viewports", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(`${baseUrl}/projects`);
    await expect(page.locator(".app-shell")).toBeVisible();
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `${width}x${height} overflow`).toBe(0);
    const primary = width <= 600
      ? page.getByRole("navigation", { name: "Mobile navigation" })
      : page.getByRole("complementary", { name: "Primary navigation" });
    await expect(primary).toBeVisible();
    await expect(primary.locator('a[href="/projects"]')).toHaveAttribute("aria-current", "page");
  }
  expect(errors).toEqual([]);
});

test("unauthenticated sidebar destinations keep tenant data private and issue no writes", async ({ page }) => {
  const writes: string[] = [];
  page.on("request", (request) => {
    if (!["GET", "HEAD"].includes(request.method())) {
      writes.push(`${request.method()} ${request.url()}`);
    }
  });
  for (const [, href] of destinations) {
    const response = await page.goto(`${baseUrl}${href}`);
    expect(response?.status(), `${href} status`).toBe(200);
    await expect(page.locator(".org-switcher")).toContainText("Public workspace");
  }
  await page.goto(`${baseUrl}/projects`);
  await expect(page.getByText("Sign in to view real Projects.")).toBeVisible();
  await page.goto(`${baseUrl}/artwork`);
  await expect(page.getByText("Sign in to view your artwork library")).toBeVisible();
  await page.goto(`${baseUrl}/proposal-templates`);
  await expect(page.getByText("Your template library is private")).toBeVisible();
  await page.goto(`${baseUrl}/settings`);
  await expect(page.getByText("Read-only preview")).toBeVisible();
  expect(writes).toEqual([]);
});
