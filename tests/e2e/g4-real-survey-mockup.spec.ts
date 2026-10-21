import { expect, test } from "playwright/test";

import { addCookieHeader, baseUrl } from "./helpers";

const authorized = process.env.RUN_G4_REAL === "I_AM_THE_PRODUCT_OWNER";
const sessionCookie = process.env.G4_SESSION_COOKIE;
const projectId = process.env.G4_PROJECT_ID;
const photoPath = process.env.G4_PHOTO_PATH;
const artworkPath = process.env.G4_ARTWORK_PATH;

test.describe("G4 real authenticated Survey and Mockup", () => {
  test.skip(
    !authorized || !sessionCookie || !projectId || !photoPath || !artworkPath,
    "Requires Product Owner authorization, a real session/project, and real asset paths.",
  );

  test("uploads, reopens, renders and accepts real project assets", async ({
    page,
  }) => {
    await addCookieHeader(page.context(), sessionCookie as string);
    await page.goto(`${baseUrl}/projects/${projectId}`);
    await expect(page).not.toHaveURL(/\/login(?:\?|$)/);

    await page.locator("#site-survey .button.primary").click();
    await page.getByTestId("survey-sign-card").first().getByRole("button", { name: /^Open .* survey$/ }).click();
    await page
      .locator('input[type="file"][accept="image/png,image/jpeg"]')
      .setInputFiles(photoPath as string);
    await expect(page.getByAltText("Uploaded storefront survey")).toBeVisible();

    await page.reload();
    await page.getByTestId("survey-sign-card").first().getByRole("button", { name: /^Open .* survey$/ }).click();
    await expect(page.getByAltText("Uploaded storefront survey")).toBeVisible();

    await page.getByRole("button", { name: "Back to Survey", exact: true }).click();
    await page.getByRole("button", { name: "Back to Project", exact: true }).click();
    await page.getByRole("button", { name: "Select Mockups" }).click();
    await page
      .locator('input[type="file"][accept*="image/svg+xml"]')
      .setInputFiles(artworkPath as string);
    await expect(page.getByAltText("Customer artwork placement")).toBeVisible();
    await page
      .getByRole("button", { name: "Generate day / night review" })
      .click();
    await expect(
      page.getByRole("heading", { name: "3. Review result" }),
    ).toBeVisible({ timeout: 60_000 });
    await expect(page.locator(".render-result-grid figure")).toHaveCount(2);

    await page.reload();
    await page
      .locator(".project-stage-nav")
      .getByRole("button", { name: /Mockups/ })
      .click();
    await expect(page.locator(".render-result-grid figure")).toHaveCount(2);
    await page.getByRole("button", { name: "Accept concept" }).click();
    await expect(
      page.getByRole("button", { name: "Concept accepted" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Calculate price" }),
    ).toBeDisabled();
    await expect(page.getByText(/Visual review is available/)).toBeVisible();
  });
});
