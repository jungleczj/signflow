import { expect, test } from "playwright/test";

const baseUrl = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3018";

test("map, list, selection, filters, and sorting persist in the URL", async ({
  page,
}) => {
  await page.goto(`${baseUrl}/opportunities`);

  await expect(
    page.getByRole("heading", { name: "Opportunities" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Opportunity map" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "List view" }).click();
  await expect(page).toHaveURL(/view=list/);

  await page
    .getByRole("searchbox", { name: "Search opportunities" })
    .fill("Ritual");
  await page
    .getByRole("combobox", { name: "Sort opportunities" })
    .selectOption("score-desc");
  await page.getByRole("button", { name: "Ritual Coffee opportunity" }).click();

  await expect(page).toHaveURL(/q=Ritual/);
  await expect(page).toHaveURL(/sort=score-desc/);
  await expect(page).toHaveURL(/selected=opp-ritual/);
  await expect(
    page.getByRole("complementary", { name: "Opportunity detail" }),
  ).toContainText("Ritual Coffee");
});

test("source evidence dialog traps focus and restores it to its trigger", async ({
  page,
}) => {
  await page.goto(`${baseUrl}/opportunities?selected=opp-ritual`);

  const trigger = page.getByRole("button", { name: "View source evidence" });
  await trigger.click();

  const dialog = page.getByRole("dialog", { name: "Source evidence" });
  await expect(dialog).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Close evidence" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("deterministic score and six human actions are visible without auto outreach", async ({
  page,
}) => {
  await page.goto(`${baseUrl}/opportunities?selected=opp-ritual`);

  await page.getByRole("button", { name: "Show score breakdown" }).click();
  await expect(page.getByText("40 + 20 + 15 + 6 + 10 − 3 = 88")).toBeVisible();
  await expect(page.getByText("Policy phase1-v1")).toBeVisible();

  for (const name of [
    "Confirm opportunity",
    "Reject opportunity",
    "Merge opportunity",
    "Assign opportunity",
    "Set next action",
    "Suppress opportunity",
  ]) {
    await expect(page.getByRole("button", { name })).toBeVisible();
  }
  await expect(page.getByText(/auto outreach/i)).toHaveCount(0);
});

test("reduced motion disables workspace entrance movement", async ({
  browser,
}) => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto(`${baseUrl}/opportunities`);

  const animationName = await page
    .getByTestId("opportunity-workspace")
    .evaluate((element) => getComputedStyle(element).animationName);
  expect(animationName).toBe("none");
  await context.close();
});
