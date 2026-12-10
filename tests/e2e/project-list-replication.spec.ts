import { expect, test, type Page } from "playwright/test";

import { addCookieHeader, baseUrl } from "./helpers";

const fakeSession = "sb-cqgahycxekkmjgowwldo-auth-token.0=project-list-visual";

const projects = [
  project(
    "riverside",
    "Riverside monument",
    "concept_selected",
    "1840 Riverside Drive",
    "Austin",
    "TX",
    "78741",
    "2026-09-28T11:57:00.000Z",
  ),
  project(
    "beacon",
    "Beacon lobby signs",
    "survey_complete",
    "20 Oak Street",
    "Austin",
    "TX",
    "78701",
    "2026-09-23T12:00:00.000Z",
  ),
  project(
    "cedar",
    "Cedar Park wayfinding",
    "concept_selected",
    "900 Market Way",
    "Cedar Park",
    "TX",
    "78613",
    "2026-09-22T12:00:00.000Z",
  ),
  project(
    "harbor",
    "Harbor storefront survey",
    "details_complete",
    "117 Harbor Avenue",
    "Galveston",
    "TX",
    "77550",
    "2026-09-10T12:00:00.000Z",
  ),
  project(
    "northline",
    "Northline channel letters",
    "concept_selected",
    "720 Northline Road",
    "Houston",
    "TX",
    "77022",
    "2026-09-28T08:00:00.000Z",
  ),
  project(
    "grove",
    "Grove tenant signage",
    "agreement_executed",
    "1259 Grove Street",
    "Round Rock",
    "TX",
    "78664",
    "2026-09-25T12:00:00.000Z",
  ),
  {
    ...project(
      "ridge",
      "Ridge renewal",
      "concept_selected",
      "410 Ridge Road",
      "Austin",
      "TX",
      "78704",
      "2026-09-24T12:00:00.000Z",
    ),
    deal_outcome: "LOST",
  },
] as const;

test("Projects grid and list reproduce the supplied interactive surfaces", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 1600, height: 1334 },
  });
  await addCookieHeader(context, fakeSession);
  const page = await context.newPage();
  await routeProjects(page);

  await page.goto(`${baseUrl}/projects?view=grid`);
  await expect(page.locator(".replicated-project-card")).toHaveCount(7);
  await expect(
    page.locator(".replicated-project-card .project-created-at").first(),
  ).toHaveText("Created Sep 1, 2026");
  await page
    .getByRole("button", { name: "Actions for Riverside monument" })
    .click();
  await expect(
    page.getByRole("menuitem", { name: "Open Project" }),
  ).toBeVisible();
  await expectNoOverflow(page);
  await page.screenshot({
    path: ".scratch/project-list-replication/grid-1600x1334.png",
    fullPage: true,
  });

  await page.getByRole("button", { name: "List view" }).click();
  await expect(page).not.toHaveURL(/view=grid/);
  await expect(page.locator(".replicated-project-row")).toHaveCount(7);
  await expect(
    page.locator(".replicated-project-row .project-created-at").first(),
  ).toHaveText("Created Sep 1, 2026");
  await expect(
    page.getByRole("menuitem", { name: "Open Project" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("combobox", { name: "Sort projects" }).locator("option"),
  ).toHaveText([
    "Newest First",
    "Oldest First",
    "Recently Updated",
    "Most Stale",
    "Name A-Z",
    "Name Z-A",
  ]);
  await expect(
    page
      .getByRole("combobox", { name: "Filter projects by status" })
      .locator("option"),
  ).toHaveText([
    "All Status",
    "Needs Survey",
    "Survey in Progress",
    "Survey Complete",
    "In Design",
    "Proposal Ready",
    "Deal Won",
    "Deal Lost",
  ]);
  await page
    .getByRole("combobox", { name: "Sort projects" })
    .selectOption("name-asc");
  await expect(page.locator(".replicated-project-row h2").first()).toHaveText(
    "Beacon lobby signs",
  );
  await page
    .getByRole("combobox", { name: "Filter projects by status" })
    .selectOption("SURVEY_COMPLETE");
  await expect(page.locator(".replicated-project-row")).toHaveCount(1);
  await expect(page.locator(".replicated-project-row h2")).toHaveText(
    "Beacon lobby signs",
  );
  await page
    .getByRole("combobox", { name: "Filter projects by status" })
    .selectOption("DEAL_WON");
  await expect(page.locator(".replicated-project-row")).toHaveCount(1);
  await expect(page.locator(".replicated-project-row h2")).toHaveText(
    "Grove tenant signage",
  );
  await page
    .getByRole("combobox", { name: "Filter projects by status" })
    .selectOption("DEAL_LOST");
  await expect(page.locator(".replicated-project-row")).toHaveCount(1);
  await expect(page.locator(".replicated-project-row h2")).toHaveText(
    "Ridge renewal",
  );
  await page
    .getByRole("combobox", { name: "Filter projects by status" })
    .selectOption("ALL");
  await page.setViewportSize({ width: 1600, height: 1280 });
  await expectNoOverflow(page);
  await page.screenshot({
    path: ".scratch/project-list-replication/list-1600x1280.png",
    fullPage: true,
  });

  await context.close();
});

test("Projects list badge and status filter follow current Survey evidence", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  let surveyStatus: "SURVEY_COMPLETE" | "SURVEY_IN_PROGRESS" =
    "SURVEY_COMPLETE";
  await page.route("**/api/projects?**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        projects: [
          {
            ...project(
              "survey-evidence",
              "Survey evidence project",
              surveyStatus === "SURVEY_COMPLETE"
                ? "details_complete"
                : "survey_complete",
              "20 Oak Street",
              "Austin",
              "TX",
              "78701",
              "2026-10-09T00:00:00.000Z",
            ),
            survey_status: surveyStatus,
          },
        ],
        nextCursor: null,
      }),
    }),
  );

  await page.goto(`${baseUrl}/projects?view=list`);
  const badge = page.locator(".replicated-project-row .project-status-badge");
  await expect(badge).toContainText("Survey Complete");
  await expect(badge).toContainText("⌄");
  await expect(badge).toHaveClass(/is-complete/);
  await badge.click();
  await expect(page).toHaveURL(/stage=SURVEY_COMPLETE/);
  await expect(page.locator(".replicated-project-row")).toHaveCount(1);

  surveyStatus = "SURVEY_IN_PROGRESS";
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator(".replicated-project-row")).toHaveCount(0);
  await page
    .getByRole("combobox", { name: "Filter projects by status" })
    .selectOption("ALL");
  await expect(badge).toContainText("Survey in Progress");
  await expect(badge).toHaveClass(/is-survey/);
});

async function routeProjects(page: Page) {
  await page.route("**/api/projects?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ projects, nextCursor: null }),
    });
  });
}

async function expectNoOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
}

function project(
  id: string,
  name: string,
  current_milestone: string,
  address_line_1: string,
  city: string,
  region: string,
  postal_code: string,
  updated_at: string,
) {
  return {
    id,
    client_name: name,
    name,
    current_milestone,
    address_line_1,
    city,
    region,
    postal_code,
    sign_count: 2,
    map_count: 1,
    created_at: "2026-09-01T10:00:00.000Z",
    updated_at,
  };
}
