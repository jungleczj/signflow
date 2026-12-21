import { expect, test } from "playwright/test";

import { addCookieHeader, baseUrl } from "./helpers";

test("New Project keeps entries and identifies an invalid create response", async ({ page }) => {
  await addCookieHeader(
    page.context(),
    "sb-cqgahycxekkmjgowwldo-auth-token.0=project-create-error-fixture",
  );
  await page.route("**/api/**", (route) =>
    route.fulfill({ json: { items: [] } }),
  );
  await page.route("**/api/organization/surveyors", (route) =>
    route.fulfill({ json: { surveyors: [] } }),
  );
  await page.route("**/api/project-addresses/autocomplete", (route) =>
    route.fulfill({
      json: {
        suggestions: [{
          placeId: "project-create-error-address",
          label: "100 Congress Ave, Austin, TX, USA",
          primaryText: "100 Congress Ave",
          secondaryText: "Austin, TX, USA",
        }],
      },
    }),
  );
  await page.route("**/api/project-addresses/resolve", (route) =>
    route.fulfill({
      json: {
        address: {
          placeId: "project-create-error-address",
          formattedAddress: "100 Congress Ave, Austin, TX 78701",
          addressLine1: "100 Congress Ave",
          city: "Austin",
          region: "TX",
          postalCode: "78701",
          countryCode: "US",
          latitude: 30.2649,
          longitude: -97.7466,
        },
      },
    }),
  );
  await page.route("**/api/projects", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    return route.fulfill({
      status: 502,
      contentType: "application/json",
      headers: { "x-trace-id": "trace-invalid-create-response" },
      body: "null",
    });
  });

  await page.goto(`${baseUrl}/projects/new`);
  await page.getByLabel("Client Name", { exact: false }).fill("Newco");
  await page.getByRole("combobox", { name: "Project Address", exact: true }).fill("100 Cong");
  await page.getByRole("option", { name: /100 Congress Ave.*Austin/ }).click();
  await page.getByRole("button", { name: "Create Project" }).click();

  const errorMessage = page.locator(".new-project-page .form-message[role='alert']");
  await expect(errorMessage).toContainText(
    "PROJECT_CREATE_RESPONSE_INVALID",
  );
  await expect(errorMessage).toContainText(
    "trace-invalid-create-response",
  );
  await expect(page.getByLabel("Client Name", { exact: false })).toHaveValue("Newco");
  await expect(page).toHaveURL(`${baseUrl}/projects/new`);
});
