import { expect, test } from "playwright/test";

import { openDemoWorkspace, selectFirstOpportunity } from "./helpers";

test("G1-05: inline detail and map follow one list selection", async ({
  page,
}) => {
  await openDemoWorkspace(page, "/opportunities");

  await expect(
    page.getByRole("group", { name: "Mapped opportunities" }),
  ).toHaveCount(0);
  const results = page.getByRole("region", { name: "Opportunity results" });
  const map = page.getByRole("region", { name: "Opportunity map" });
  const rows = results.locator('button[aria-controls^="opportunity-detail-"]');
  await expect(rows).toHaveCount(4);
  const second = rows.nth(1);
  const secondLabel = await second.getAttribute("aria-label");
  expect(secondLabel).toBeTruthy();
  const secondBusiness = secondLabel?.replace(/ opportunity$/, "") ?? "";
  await second.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/selected=/);
  const selectedId = new URL(page.url()).searchParams.get("selected");
  expect(selectedId).toBeTruthy();
  const detail = results.getByRole("complementary", {
    name: "Opportunity detail",
  });
  await expect(detail).toBeVisible();
  await expect(map).toBeVisible();
  await expect(page.locator(".workspace-grid > .detail-panel")).toHaveCount(0);
  await expect(second).toHaveAttribute("aria-pressed", "true");
  await expect(results.getByText(secondBusiness, { exact: true })).toHaveCount(
    1,
  );
  await expect(page.locator('iframe[title^="Google Map for"]')).toHaveAttribute(
    "title",
    `Google Map for ${secondLabel?.replace(/ opportunity$/, "")}`,
  );

  const third = rows.nth(2);
  const thirdLabel = await third.getAttribute("aria-label");
  expect(thirdLabel).toBeTruthy();
  await third.click();

  await expect(second).toHaveAttribute("aria-pressed", "false");
  await expect(third).toHaveAttribute("aria-pressed", "true");
  await expect(
    results.getByRole("complementary", { name: "Opportunity detail" }),
  ).toHaveCount(1);
  const thirdBusiness = thirdLabel?.replace(/ opportunity$/, "") ?? "";
  await expect(results.getByText(thirdBusiness, { exact: true })).toHaveCount(
    1,
  );
  await expect(page.locator('iframe[title^="Google Map for"]')).toHaveAttribute(
    "title",
    `Google Map for ${thirdLabel?.replace(/ opportunity$/, "")}`,
  );
  await expect
    .poll(() => new URL(page.url()).searchParams.get("selected"))
    .not.toBe(selectedId);
});

test("G1-06: bucket filter and ordering survive a document reload", async ({
  page,
}) => {
  await openDemoWorkspace(page, "/opportunities");
  await page
    .getByRole("combobox", { name: "Filter by score" })
    .selectOption("HOT");
  await page
    .getByRole("combobox", { name: "Sort opportunities" })
    .selectOption("distance");
  await expect(page).toHaveURL(/bucket=HOT/);
  await expect(page).toHaveURL(/sort=distance/);

  await page.reload();
  await expect(
    page.getByRole("status", { name: "Loading opportunities" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("combobox", { name: "Filter by score" }),
  ).toHaveValue("HOT");
  await expect(
    page.getByRole("combobox", { name: "Sort opportunities" }),
  ).toHaveValue("distance");
  const rows = page.locator('button[aria-label$=" opportunity"]');
  expect(
    await rows.count(),
    "G1 distance ordering requires real records.",
  ).toBeGreaterThan(0);
});

test("G1-07: closing detail clears selection while preserving list state", async ({
  page,
}) => {
  await openDemoWorkspace(page, "/opportunities?view=list&sort=score-desc");
  const selected = await selectFirstOpportunity(page);

  await page.getByRole("button", { name: "Close opportunity detail" }).click();
  await expect(page).toHaveURL(/view=list/);
  await expect(page).toHaveURL(/sort=score-desc/);
  await expect(page).not.toHaveURL(/selected=/);
  await expect(
    page.getByRole("complementary", { name: "Opportunity detail" }),
  ).toHaveCount(0);
});

test("G1-08: an empty search keeps a clear recovery state", async ({
  page,
}) => {
  await openDemoWorkspace(page, "/opportunities");
  await page
    .getByRole("searchbox", { name: "Search opportunities" })
    .fill(`no-match-${crypto.randomUUID()}`);

  await expect(
    page.getByRole("heading", { name: "No matching opportunities" }),
  ).toBeVisible();
  await expect(
    page.getByText("Clear a filter or search a different business name."),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Opportunity map" }),
  ).toBeVisible();
});
