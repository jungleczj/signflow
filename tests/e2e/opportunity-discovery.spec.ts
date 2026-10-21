import { expect, test } from "playwright/test";

import { opportunityTestRecords } from "../../apps/web/app/opportunities/opportunity.test-fixture";
import {
  addCookieHeader,
  baseUrl,
  openDemoWorkspace,
  routePublicOpportunityFixture,
  selectFirstOpportunity,
} from "./helpers";

test("G1-01: map, list, selection, filters, and sorting persist in the URL", async ({
  page,
}) => {
  await openDemoWorkspace(page, "/opportunities");

  await expect(
    page.getByRole("heading", { name: "Opportunities", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Opportunity map" }),
  ).toBeVisible();
  const listStatus = page.getByRole("region", {
    name: "Opportunity list status",
  });
  await expect(listStatus).toContainText("4 prioritized opportunities");
  await expect(listStatus).not.toContainText(/sources? queried|sources? healthy/i);

  await page.getByRole("button", { name: "List view" }).click();
  await expect(page).toHaveURL(/view=list/);

  await page.getByRole("searchbox", { name: "Search opportunities" }).fill("");
  await page
    .getByRole("combobox", { name: "Sort opportunities" })
    .selectOption("score-desc");
  const selected = await selectFirstOpportunity(page);

  await expect(page).toHaveURL(/sort=score-desc/);
  await expect(page).toHaveURL(new RegExp(`selected=${selected.id}`));
  await expect(
    page.getByRole("complementary", { name: "Opportunity detail" }),
  ).toBeVisible();
});

test("G1-02: source evidence dialog traps focus and restores it to its trigger", async ({
  page,
}) => {
  await openDemoWorkspace(page, "/opportunities");
  await selectFirstOpportunity(page);

  const trigger = page.getByRole("button", { name: "View source evidence" });
  await trigger.click();

  const dialog = page.getByRole("dialog", { name: "Source evidence" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("link", { name: "Open source data table" }),
  ).toHaveAttribute("href", "https://example.test/source");
  await expect(
    page.getByRole("button", { name: "Close evidence" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("G1-03: deterministic score is concise and project conversion is the only primary review action", async ({
  page,
}) => {
  await openDemoWorkspace(page, "/opportunities");
  await selectFirstOpportunity(page);

  await expect(page.getByText("Deterministic score")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Show score breakdown" }),
  ).toHaveCount(0);
  await expect(page.locator(".score-breakdown")).toHaveCount(0);

  const detail = page.getByRole("complementary", {
    name: "Opportunity detail",
  });
  await expect(
    detail.getByRole("button", { name: "Sign in to create a Project" }),
  ).toBeVisible();
  await expect(
    detail.locator(".project-conversion-actions .button"),
  ).toHaveCount(1);
  await expect(detail.locator("input, textarea, select")).toHaveCount(0);
  await expect(detail.getByText("Owner & next step")).toHaveCount(0);
  await expect(detail.getByText("Human review")).toHaveCount(0);
  await expect(page.getByText(/auto outreach/i)).toHaveCount(0);
});

test("G1-03A: public opportunity review never substitutes a sample Project", async ({
  page,
}) => {
  await openDemoWorkspace(page, "/opportunities");
  await selectFirstOpportunity(page);

  const mutationRequests: string[] = [];
  page.on("request", (request) => {
    if (
      new URL(request.url()).origin === new URL(baseUrl).origin &&
      ["POST", "PUT", "PATCH", "DELETE"].includes(request.method())
    ) {
      mutationRequests.push(`${request.method()} ${request.url()}`);
    }
  });

  await expect(
    page.getByRole("button", { name: "Sign in to create a Project" }),
  ).toBeDisabled();
  await expect(page.getByText("Sign in to create a Project")).toBeVisible();
  expect(mutationRequests).toEqual([]);
});

test("G1-03AA: authenticated confirmed opportunity uses the real Project command boundary", async ({
  page,
}) => {
  await addCookieHeader(
    page.context(),
    "sb-cqgahycxekkmjgowwldo-auth-token.0=illustrative-session",
  );
  const confirmed = opportunityTestRecords.map((record, index) =>
    index === 0 ? { ...record, stage: "CONFIRMED" as const } : record,
  );
  await page.route("**/api/opportunities?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        state: "READY",
        items: confirmed,
        sourceHealth: [],
        organization: { name: "SignFlow", role: "owner" },
      }),
    });
  });
  let projectWrites = 0;
  await page.route("**/api/projects", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    projectWrites += 1;
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ projectId: "test-project-1", replayed: false }),
    });
  });
  await page.goto(`${baseUrl}/opportunities`);
  await selectFirstOpportunity(page);

  await page.getByRole("button", { name: "Create project" }).click();
  await expect(
    page.getByRole("status", { name: "Project conversion preview" }),
  ).toContainText("Project created");
  await expect(
    page.getByRole("button", { name: "Open project" }),
  ).toBeVisible();
  expect(projectWrites).toBe(1);
});

test("G1-03B: NEW and REVIEW opportunities expose no legacy review controls", async ({
  page,
}) => {
  await openDemoWorkspace(page, "/opportunities");
  const rows = page.locator('button[aria-controls^="opportunity-detail-"]');
  const legacyActions = [
    "Start opportunity review",
    "Confirm opportunity",
    "Reject opportunity",
    "Merge opportunity",
    "Assign opportunity",
    "Set next action",
    "Suppress opportunity",
  ];

  for (const index of [0, 1]) {
    await rows.nth(index).click();
    const detail = page.getByRole("complementary", {
      name: "Opportunity detail",
    });
    await expect(
      detail.getByRole("button", { name: "Sign in to create a Project" }),
    ).toHaveCount(1);
    for (const name of legacyActions) {
      await expect(detail.getByRole("button", { name })).toHaveCount(0);
    }
  }
});

test("G1-04: reduced motion disables workspace entrance movement", async ({
  browser,
}) => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await routePublicOpportunityFixture(page);
  await page.goto(`${baseUrl}/opportunities`);

  const animationName = await page
    .getByTestId("opportunity-workspace")
    .evaluate((element) => getComputedStyle(element).animationName);
  expect(animationName).toBe("none");
  await context.close();
});

test("G1-07A: authenticated workspace fetches one bounded page at a time", async ({
  page,
}) => {
  await addCookieHeader(
    page.context(),
    "sb-cqgahycxekkmjgowwldo-auth-token.0=illustrative-session",
  );
  const requestedCursors: string[] = [];
  await page.route("**/api/opportunities?**", async (route) => {
    const url = new URL(route.request().url());
    const afterId = url.searchParams.get("afterId");
    requestedCursors.push(afterId ?? "FIRST");
    const firstPage = afterId === null;
    const start = firstPage ? 1 : 51;
    const end = firstPage ? 50 : 75;
    const items = Array.from({ length: end - start + 1 }, (_, offset) =>
      fullOpportunity(start + offset),
    );

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        state: "READY",
        organization: {
          id: "42",
          name: "Northstar Signs",
          role: "owner",
          actorUserId: "10000000-0000-4000-8000-000000000001",
        },
        items,
        sourceHealth: [],
        traceId: firstPage ? "trace-page-1" : "trace-page-2",
        nextCursor: firstPage
          ? { createdAt: "2026-09-04T08:00:00.000Z", id: "50" }
          : null,
      }),
    });
  });

  await page.goto(`${baseUrl}/opportunities`);
  await expect(
    page.getByRole("status", { name: "Loading opportunities" }),
  ).toHaveCount(0);
  await expect(page.getByText("50 opportunities on page 1", { exact: true })).toBeVisible();
  expect(requestedCursors).toEqual(["FIRST"]);

  await page.getByRole("button", { name: "Next →" }).click();
  await expect(page.getByText("25 opportunities on page 2", { exact: true })).toBeVisible();
  expect(requestedCursors).toEqual(["FIRST", "50"]);
});

test("G1-07B: source sync continues across bounded HTTP batches before refreshing", async ({
  page,
}) => {
  await addCookieHeader(
    page.context(),
    "sb-cqgahycxekkmjgowwldo-auth-token.0=illustrative-session",
  );
  let opportunityReads = 0;
  let syncBatches = 0;
  await page.route("**/api/opportunities?**", async (route) => {
    opportunityReads += 1;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        state: "READY",
        organization: { name: "Northstar Signs", role: "owner" },
        items: opportunityTestRecords,
        sourceHealth: [],
        nextCursor: null,
      }),
    });
  });
  await page.route("**/api/sources/sync", async (route) => {
    syncBatches += 1;
    const hasMoreSources = syncBatches === 1 ? 2 : 0;
    await route.fulfill({
      status: hasMoreSources ? 202 : 200,
      contentType: "application/json",
      headers: { "x-trace-id": `trace-sync-${syncBatches}` },
      body: JSON.stringify({
        sourcesRun: 4,
        pagesRun: 4,
        completedSources: 4 - hasMoreSources,
        hasMoreSources,
        logicalSignals: 100,
        opportunitiesCreated: 90,
        quarantined: 0,
        replayedPages: 0,
        replayedSources: 0,
        traceId: `trace-sync-${syncBatches}`,
      }),
    });
  });

  await page.goto(`${baseUrl}/opportunities`);
  await page.getByRole("button", { name: "Refresh opportunities" }).click();

  await expect.poll(() => syncBatches).toBe(2);
  await expect.poll(() => opportunityReads).toBeGreaterThanOrEqual(2);
  await expect(
    page.getByRole("button", { name: "Refresh opportunities" }),
  ).toBeEnabled();
});

function fullOpportunity(index: number) {
  const padded = String(index).padStart(4, "0");
  return {
    id: `mock-${index}`,
    organizationId: "42",
    businessName: `Business ${padded}`,
    address: `${index} Congress Ave, Austin, TX 78701`,
    signal: "Tenant improvement",
    signalDate: "2026-09-04T08:00:00.000Z",
    distance: null,
    score: 75,
    bucket: "HOT",
    scorePolicyVersion: "phase1-v1",
    scoreBreakdown: {
      intent: 25,
      timing: 20,
      fit: 15,
      reachability: 5,
      corroboration: 10,
      penalty: 0,
    },
    sourceCount: 1,
    assigneeUserId: null,
    nextAction: null,
    nextActionDueAt: null,
    stage: "NEW",
    version: 1,
    latitude: 30.2672 + index / 1_000_000,
    longitude: -97.7431 - index / 1_000_000,
    evidence: [
      {
        signalId: `signal-${index}`,
        source: "City of Austin",
        sourceKey: "austin.construction_permits.commercial",
        recordId: `project-${index}`,
        observedAt: "2026-09-04T08:00:00.000Z",
        url: `https://data.austintexas.gov/resource/3syk-w9eu.json?project_id=project-${index}`,
        rawHash: `sha256:${"a".repeat(64)}`,
        license: "PUBLIC_DOMAIN",
        licenseUrl:
          "https://data.austintexas.gov/stories/s/City-of-Austin-Open-Data-Terms-of-Use/ranj-cccq/",
      },
    ],
  } as const;
}
