import { expect, test, type Page } from "playwright/test";
import { mkdir, readFile } from "node:fs/promises";

import { addCookieHeader, baseUrl } from "./helpers";
import { openSurveyStatusFixture } from "./fixtures/survey-status";

const fakeSession =
  "sb-cqgahycxekkmjgowwldo-auth-token.0=project-detail-fixture";

test("View Project opens the complete Project overview and its real stage actions", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await page.setViewportSize({ width: 1600, height: 1280 });
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  await page.goto(`${baseUrl}/projects?view=grid`);
  await page.getByRole("link", { name: "View Project" }).click();

  await expect(page).toHaveURL(/\/projects\/41/, { timeout: 15_000 });
  for (const heading of [
    "Project Details",
    "Local Sign Codes",
    "Site Survey",
    "Mockups",
    "Proposals",
  ]) {
    await expect(
      page.getByRole("heading", { name: heading, exact: true }),
    ).toBeVisible();
  }
  await expect(page.locator(".project-stage-item > button")).toHaveCount(4);
  await expect(page.locator(".project-overview")).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);

  const layout = await page.evaluate(() => {
    const box = (selector: string) => {
      const rect = document.querySelector(selector)?.getBoundingClientRect();
      if (!rect) throw new Error(`Missing ${selector}`);
      return {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
    };
    return {
      sidebar: box(".sidebar"),
      topbar: box(".topbar"),
      page: box(".project-workspace-page"),
      title: box(".workspace-project-header"),
      stages: box(".project-stage-nav"),
      details: box(".project-overview-details"),
      map: box(".project-overview-map-card"),
      codes: box(".project-code-card"),
    };
  });
  expect(layout.sidebar.width).toBe(320);
  expect(layout.topbar.height).toBe(70);
  expect(layout.page.x).toBe(320);
  expect(layout.title.x).toBe(360);
  expect(layout.stages).toMatchObject({ x: 360, width: 1200 });
  expect(layout.details).toMatchObject({ x: 360, width: 483 });
  expect(layout.map).toMatchObject({ x: 873, width: 688, height: 600 });
  expect(layout.codes).toMatchObject({ x: 360, width: 1200 });

  const typography = await page.evaluate(async () => {
    await document.fonts.ready;
    const style = (selector: string) => {
      const element = document.querySelector(selector);
      if (!element) throw new Error(`Missing ${selector}`);
      const value = getComputedStyle(element);
      return {
        family: value.fontFamily,
        size: value.fontSize,
        weight: value.fontWeight,
        color: value.color,
        lineHeight: value.lineHeight,
      };
    };
    return {
      interLoaded: document.fonts.check("400 16px Inter"),
      title: style(".workspace-project-header h1"),
      subtitle: style(".workspace-project-header p"),
      stageTitle: style(".project-stage-copy strong"),
      cardTitle: style(".project-overview-details h2"),
      cardCopy: style(
        ".project-overview-details .project-overview-card-header p",
      ),
      label: style(".overview-definition-list dt"),
      value: style(".overview-definition-list dd"),
    };
  });
  expect(typography.interLoaded).toBe(true);
  expect(typography.title).toMatchObject({
    size: "30px",
    weight: "700",
    color: "rgb(15, 23, 42)",
    lineHeight: "38px",
  });
  expect(typography.subtitle).toMatchObject({
    size: "15px",
    weight: "400",
    color: "rgb(100, 116, 139)",
  });
  expect(typography.stageTitle).toMatchObject({
    size: "17.5px",
    weight: "600",
    color: "rgb(15, 23, 42)",
  });
  expect(typography.cardTitle).toMatchObject({
    size: "20px",
    weight: "700",
    color: "rgb(15, 23, 42)",
  });
  expect(typography.cardCopy).toMatchObject({
    size: "15px",
    weight: "400",
    color: "rgb(100, 116, 139)",
  });
  expect(typography.label).toMatchObject({
    size: "15px",
    weight: "500",
    color: "rgb(148, 163, 184)",
  });
  expect(typography.value).toMatchObject({
    size: "15px",
    weight: "400",
    color: "rgb(30, 41, 59)",
  });

  await page.screenshot({
    path: ".scratch/project-detail-reference/implementation-1600x1280.png",
    fullPage: true,
  });

  await page.getByRole("button", { name: "Build Proposal" }).click();
  await expect(page).toHaveURL(/\/projects\/41\/proposal$/);
  await expect(
    page.getByRole("heading", { name: "Proposal Editor" }),
  ).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test("Project overview has no horizontal overflow at all required viewports", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 1280, height: 720 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 360, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto(`${baseUrl}/projects/41`);
    await expect(
      page.getByRole("heading", { name: "Project Details" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
      `${viewport.width}×${viewport.height}`,
    ).toBe(true);
  }
});

test("Project detail sidebar reproduces the supplied navigation and icons", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1280 });
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  await page.goto(`${baseUrl}/projects/41`);

  const sidebar = page.getByRole("complementary", {
    name: "Primary navigation",
  });
  await expect(sidebar.getByText("SignFlow", { exact: true })).toBeVisible();
  for (const label of [
    "Home",
    "Projects",
    "Work Library",
    "Proposal Templates",
    "Shortcuts",
    "Tutorials",
    "Videos",
    "Sign out",
  ]) {
    await expect(sidebar.getByText(label, { exact: true })).toBeVisible();
  }
  await expect(sidebar.locator(".reference-sidebar-icon")).toHaveCount(7);
  await expect(sidebar.getByRole("link", { name: "Projects" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("supplied Project status and action menus keep honest business behavior", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1280 });
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  await page.goto(`${baseUrl}/projects/41`);

  await page.getByRole("button", { name: "Project status" }).click();
  for (const status of [
    "Needs Survey",
    "Survey in Progress",
    "Survey Complete",
    "In Design",
    "Completed",
  ]) {
    await expect(page.getByRole("menuitem", { name: status })).toBeVisible();
  }
  await page.getByRole("menuitem", { name: "In Design" }).click();
  await expect(page.getByRole("status")).toContainText(
    "saved workflow actions",
  );

  await page.getByRole("button", { name: "Project actions" }).click();
  await expect(
    page.getByRole("menuitem", { name: "Open Project" }),
  ).toBeVisible();
  await expect(
    page.getByRole("menuitem", { name: "Edit Project" }),
  ).toBeVisible();
  await expect(
    page.getByRole("menuitem", { name: "Delete Project" }),
  ).toBeVisible();
  await page.getByRole("menuitem", { name: "Edit Project" }).click();
  await expect(page).toHaveURL(/#project-administration/);
  await expect(page.locator("#project-administration")).toHaveAttribute(
    "open",
    "",
  );
});

test("every Project workflow node opens the supplied hover menu", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1280 });
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  await page.goto(`${baseUrl}/projects/41`);

  const expectedMenus = [
    ["Edit project details", "Plan sign locations"],
    ["Continue Survey", "Review Draft", "Edit Survey Checklist"],
    ["New mockup", "View mockups"],
    ["Open Proposal"],
  ] as const;
  const stageNames = ["details", "survey", "mockups", "proposal"] as const;

  const stages = page.locator(".project-stage-item");
  await expect(stages).toHaveCount(4);

  for (let index = 0; index < expectedMenus.length; index += 1) {
    const stage = stages.nth(index);
    await stage.hover();
    const menu = stage.getByRole("menu");
    await expect(menu).toBeVisible();
    for (const label of expectedMenus[index]) {
      await expect(
        menu.getByRole("menuitem", { name: label }).first(),
      ).toBeVisible();
    }
    await page.screenshot({
      path: `.scratch/project-detail-reference/menu-${stageNames[index]}-1600x1280.png`,
    });
  }

  const proposalStage = stages.nth(3);
  await proposalStage.hover();
  await proposalStage.getByRole("menuitem", { name: "Open Proposal" }).click();
  await expect(page).toHaveURL(/stage=proposal/);
});

test("finishing the checklist with every Sign ready synchronizes all Survey completion surfaces", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1280 });
  await openSurveyStatusFixture(page, { readySigns: true, signs: 1 });

  await page.getByRole("button", { name: "Open", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Site survey status" });
  for (const name of ["Check facade type", "Power Source", "Width"]) {
    const checkbox = dialog.getByRole("checkbox", { name, exact: true });
    await checkbox.click();
    await expect(checkbox).toBeChecked();
  }
  await expect(dialog.getByText("3/3 complete", { exact: true })).toBeVisible();
  await dialog
    .getByRole("button", { name: "Close site survey status" })
    .click();
  await page.getByRole("button", { name: "Back to Project" }).click();

  const surveyStage = page.locator(".project-stage-item").nth(1);
  await expect(surveyStage.locator(".project-stage-copy small")).toHaveText(
    "Survey complete",
  );
  const surveyCard = page.locator("#site-survey");
  await expect(surveyCard.locator(".reference-status-line strong")).toHaveText(
    "Survey complete",
  );
  await expect(surveyCard.locator(".reference-complete-pill")).toHaveText(
    "Complete",
  );
  await expect(
    surveyCard.getByRole("button", { name: "View Survey Results" }),
  ).toBeVisible();

  await surveyStage.hover();
  const menu = surveyStage.getByRole("menu", { name: "Site Survey actions" });
  for (const label of [
    "View Survey Results",
    "Edit Survey",
    "Edit Survey Checklist",
  ]) {
    await expect(
      menu.getByRole("menuitem", { name: label, exact: true }),
    ).toBeVisible();
  }
  await expect(
    menu.getByRole("menuitem", { name: "Continue Survey" }),
  ).toHaveCount(0);
  await expect(
    menu.getByRole("menuitem", { name: "Review Draft" }),
  ).toHaveCount(0);
});

test("a saved Survey checkbox updates four open tabs and undo restores their stage", async ({
  context, page,
}) => {
  test.setTimeout(60_000);
  await context.routeWebSocket(/supabase\.co/, (socket) => socket.close());
  const { commands, getSnapshot } = await openSurveyStatusFixture(page, {
    readySigns: true, signs: 1, checked: ["facade_type", "power_source"],
  });
  const [dashboard, list, overview] = await Promise.all(
    Array.from({ length: 3 }, () => context.newPage()),
  );
  for (const tab of [dashboard, list]) {
    await routeProjectEntitlements(tab);
    await tab.route("**/api/dashboard/metrics?**", (route) =>
      route.fulfill({ json: { metrics: null } }),
    );
    await tab.route("**/api/projects?**", (route) => {
      const done = getSnapshot().items.every((item) => item.checked);
      return route.fulfill({ json: {
        projects: [{
          ...projectListFixture(),
          survey_status: done ? "SURVEY_COMPLETE" : "SURVEY_IN_PROGRESS",
          has_current_mockup: false,
        }],
        nextCursor: null,
      } });
    });
  }
  await openSurveyStatusFixture(overview, {
    readySigns: true, signs: 1, checked: ["facade_type", "power_source"],
  });
  await overview.route("**/api/projects/41/survey-checklist", (route) =>
    route.fulfill({ json: { snapshot: getSnapshot() } }),
  );
  await Promise.all([
    dashboard.goto(`${baseUrl}/dashboard`),
    list.goto(`${baseUrl}/projects?view=list`),
    overview.getByRole("button", { name: "Back to Project" }).click(),
  ]);
  const stage = async (completed: boolean) => {
    const label = completed ? "Survey Complete" : "Survey in Progress";
    const legend = dashboard.locator(".pipeline-legend li");
    await Promise.all([
      expect(legend.filter({ hasText: label }).locator("strong")).toHaveText("1"),
      expect(legend.filter({ hasText: "In Design" }).locator("strong")).toHaveText("0"),
      expect(list.locator(".replicated-project-row")).toContainText(label),
      expect(overview.getByRole("button", { name: "Project status", exact: true })).toContainText(label),
      expect(page.getByTestId("project-survey-drilldown")).toContainText("Project status: " + label),
    ]);
  };
  await stage(false);
  await page.bringToFront();
  await page.getByRole("button", { name: "Open", exact: true }).click();
  const width = page.getByRole("checkbox", { name: "Width", exact: true });
  await width.click();
  await expect(width).toBeChecked();
  await stage(true);
  await width.click();
  await expect(width).not.toBeChecked();
  await stage(false);
  expect(commands).toMatchObject([
    { itemKey: "width", checked: true, expectedVersion: 0 },
    { itemKey: "width", checked: false, expectedVersion: 1 },
  ]);
});

test("Project Details Survey card uses the current photo detail ahead of a stale mockup projection", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  const photo = await readFile(
    ".scratch/project-detail-reference/neutral-satellite-map.png",
  );
  await page.route("**/api/projects/41/assets/**", (route) =>
    route.fulfill({ contentType: "image/png", body: photo }),
  );
  await page.route("**/api/projects/41/mockup", (route) =>
    route.fulfill({
      json: {
        workspace: {
          projectId: "41",
          organizationId: "7",
          signs: [
            {
              id: "7",
              name: "Main storefront",
              photos: [
                {
                  id: "100",
                  originalPhotoVersionId: "100",
                  content_hash: "b".repeat(64),
                  mime_type: "image/png",
                  width_pixels: 1200,
                  height_pixels: 800,
                  created_at: "2026-10-06T00:00:00.000Z",
                },
              ],
              measurements: [],
              artworks: [],
              cleanups: [],
              concepts: [],
            },
          ],
        },
      },
    }),
  );
  await routeReadyProjectSurvey(page, "101");

  await page.goto(`${baseUrl}/projects/41`);
  const card = page.locator("#site-survey");
  await expect(card.locator(".reference-status-line strong")).toHaveText(
    "Survey complete",
  );
  await expect(card.getByText("Signs 1/1")).toBeVisible();
  await expect(card.getByText("1 photo", { exact: true })).toBeVisible();
  await expect(card.locator(".reference-completion-ring")).toHaveText("4/4");
  await expect(
    card.locator(".reference-survey-photo-image img"),
  ).toHaveAttribute("src", /\/assets\/c{64}$/);
  await expect(card.getByTestId("survey-saved-measurement-line")).toHaveCount(
    2,
  );
  await expect(card.getByText("Width · 120 in")).toBeVisible();
  await expect(card.getByText("Height · 72 in")).toBeVisible();
  expect(errors).toEqual([]);
});

test("workflow node clicks keep the long page and scroll to its matching section", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  await page.goto(`${baseUrl}/projects/41`);

  const surveySection = page.locator("#site-survey");
  await expect(surveySection).toBeAttached();
  await page
    .locator(".project-stage-item")
    .nth(1)
    .locator(":scope > button")
    .click();

  await expect(page).toHaveURL(/stage=details#site-survey/);
  await expect(page.locator(".project-overview")).toBeVisible();
  await expect
    .poll(
      () =>
        surveySection.evaluate((element) =>
          Math.round(element.getBoundingClientRect().top),
        ),
      { timeout: 2_000 },
    )
    .toBeLessThanOrEqual(100);
  expect(
    await surveySection.evaluate((element) =>
      Math.round(element.getBoundingClientRect().top),
    ),
  ).toBeGreaterThanOrEqual(70);
});

test("Dashboard matches current project stages and refreshes after a saved mockup", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const issues: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") issues.push(message.text());
  });
  page.on("pageerror", (error) => issues.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await addCookieHeader(page.context(), fakeSession);
  await routeProjectEntitlements(page);
  await page.route("**/api/dashboard/metrics?**", (route) => route.fulfill({ json: { metrics: null } }));
  let generated = false;
  await page.route("**/api/projects?**", (route) =>
    route.fulfill({
      json: {
        projects: [
          { ...projectListFixture(), survey_status: "SURVEY_COMPLETE", has_current_mockup: generated },
          { ...projectListFixture(), id: "42", deal_outcome: "LOST" },
        ],
        nextCursor: null,
      },
    }),
  );
  for (const [width, height] of [
    [1440, 900], [1280, 720], [768, 1024], [390, 844], [360, 800],
  ]) {
    generated = false;
    await page.setViewportSize({width, height});
    await page.goto(`${baseUrl}/dashboard`);
    const rows = page.locator(".pipeline-legend li");
    const count = (label: string) => rows.filter({ hasText: label }).locator("strong");
    await expect(count("Survey Complete")).toHaveText("1");
    await expect(count("In Design")).toHaveText("0");
    await expect(count("Deal Lost")).toHaveText("1");
    await expect(count("Deal Won")).toHaveText("0");
    generated = true;
    await page.evaluate(() =>
      window.dispatchEvent(new CustomEvent("signflow:project-artifacts-changed", {
        detail: { version: 1, projectId: "41" },
      })),
    );
    await expect(count("In Design")).toHaveText("1");
    await expect(count("Survey Complete")).toHaveText("0");
    const recent = page.locator('.recent-project-list a[href="/projects/41"]');
    await recent.focus();
    await expect(recent).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(recent).not.toBeFocused();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
      `Dashboard at ${width}×${height}`,
    ).toBe(true);
    await page.screenshot({path: test.info().outputPath(`dashboard-${width}.png`), fullPage: true});
  }
  expect(issues).toEqual([]);
});

test("Project Details counts a saved generated mockup in the Proposal draft", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  await routeReadyProjectSurvey(page, "100");
  let ready = false;
  const status = page.getByRole("button", { name: "Project status" });
  const stages = page.locator(".project-stage-copy small");
  await page.route("**/api/projects?**", (route) =>
    route.fulfill({
      json: {
        projects: [
          { ...projectListFixture(), survey_status: "SURVEY_COMPLETE", has_current_mockup: ready },
        ],
        nextCursor: null,
      },
    }),
  );
  const photo = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNQUFD4DwACJAFg+6BaigAAAABJErkJggg==",
    "base64",
  );
  const dayHash = "a".repeat(64);
  const nightHash = "c".repeat(64);
  await page.route("**/api/projects/41/mockup", (route) =>
    route.fulfill({
      json: {
        workspace: {
          projectId: "41",
          organizationId: "7",
          signs: [
            {
              id: "7",
              name: "Main storefront",
              photos: [
                {
                  id: "100",
                  originalPhotoVersionId: "100",
                  cleanupSessionId: "90",
                  activeCleanupVersionId: "91",
                  content_hash: "b".repeat(64),
                  mime_type: "image/png",
                  width_pixels: 1200,
                  height_pixels: 800,
                  created_at: "2026-11-01T00:00:00.000Z",
                },
              ],
              measurements: [],
              artworks: [],
              cleanups: [],
              concepts: [],
              generatedMockups: !ready ? [] : [
                {
                  photoVersionId: "100",
                  activeCleanupVersionId: "91",
                  latestJobId: "301",
                  latestStatus: "SUCCEEDED",
                  latestCreatedAt: "2026-11-01T00:01:00.000Z",
                  currentJobId: "301",
                  currentCleanupVersionId: "91",
                  currentAt: "2026-11-01T00:02:00.000Z",
                  dayAsset: {
                    contentHash: dayHash,
                    mimeType: "image/png",
                    widthPixels: 1200,
                    heightPixels: 800,
                    createdAt: "2026-11-01T00:02:00.000Z",
                  },
                  nightAsset: {
                    contentHash: nightHash,
                    mimeType: "image/png",
                    widthPixels: 1200,
                    heightPixels: 800,
                    createdAt: "2026-11-01T00:02:00.000Z",
                  },
                },
              ],
            },
          ],
        },
      },
    }),
  );
  await page.route("**/api/projects/41/assets/**", (route) =>
    route.fulfill({ contentType: "image/png", body: photo }),
  );

  await page.goto(`${baseUrl}/projects/41`);
  await expect(status).toContainText("Survey Complete");
  await expect(stages.nth(2)).toHaveText("No concepts yet");
  await expect(stages.nth(3)).toHaveText("Needs mockup");
  ready = true;
  await page.evaluate(() =>
    window.dispatchEvent(new CustomEvent("signflow:project-artifacts-changed", {
      detail: { version: 1, projectId: "41" },
    })),
  );
  await expect(status).toContainText("In Design");
  await expect(stages.nth(1)).toHaveText("Survey complete");
  await expect(stages.nth(2)).toHaveText("1 ready");
  await expect(stages.nth(3)).toHaveText("Ready to prepare");
  await page.goto(`${baseUrl}/projects?view=list`);
  await expect(page.locator(".replicated-project-row")).toContainText("In Design");
  await page.goto(`${baseUrl}/projects/41?stage=survey`);
  await expect(page.getByTestId("project-survey-drilldown")).toContainText("Project status: In Design");

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 1280, height: 720 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 360, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto(`${baseUrl}/projects/41`);
    await expect(status).toContainText("In Design");
    await expect(stages.nth(2)).toHaveText("1 ready");
    const mockups = page.locator("#mockups");
    await expect(mockups.locator(".reference-mockup-item")).toContainText(
      "Day + Night",
    );
    await expect(
      mockups.getByRole("img", { name: "Main storefront day mockup" }),
    ).toBeVisible();
    await expect(
      mockups
        .locator(".reference-mockup-mode")
        .getByText("Day + Night", { exact: true }),
    ).toBeVisible();
    await expect(
      page.locator("#site-survey .reference-survey-pills"),
    ).toContainText("1 mockup");
    await expect(page.locator("#proposals")).toContainText(
      "1 proposal-ready mockup",
    );
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
      `${viewport.width}×${viewport.height}`,
    ).toBe(true);
  }
  const mockupImageLink = page.getByRole("link", {
    name: "Open Main storefront mockup",
  });
  await expect(mockupImageLink).toHaveAttribute(
    "href",
    "/projects/41/mockups/new?signId=7&photoId=100",
  );
  await mockupImageLink.click();
  await expect(page).toHaveURL(
    /\/projects\/41\/mockups\/new\?signId=7&photoId=100$/,
  );
  await expect(
    page.getByRole("heading", { name: "Main storefront", exact: true }),
  ).toBeVisible();
});

test("Project Details reproduces the supplied icons and working copy action", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1280 });
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: (value: string) => {
          (window as typeof window & { copiedAddress?: string }).copiedAddress =
            value;
          return Promise.resolve();
        },
      },
    });
  });
  await page.goto(`${baseUrl}/projects/41`);

  await expect(
    page.locator(".overview-definition-list .project-detail-icon"),
  ).toHaveCount(5);
  await expect(
    page.locator(".overview-card-meta .project-detail-icon"),
  ).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Edit project details" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Copy address" }).click();
  await expect(
    page.getByRole("button", { name: "Address copied" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        (window as typeof window & { copiedAddress?: string }).copiedAddress,
    ),
  ).toBe("1840 Riverside Drive, Austin, TX, 78741");
});

test("Projects list displays the current Client Name when the stored Project title is older", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  await page.goto(`${baseUrl}/projects?view=list`);
  await expect(
    page
      .locator(".replicated-project-row")
      .getByRole("link", { name: "Northstar Dental Group" }),
  ).toBeVisible();
  await expect(
    page
      .locator(".replicated-project-row")
      .getByRole("link", { name: "Riverside monument & channel letters" }),
  ).toHaveCount(0);
});

test("editing Client Name updates the Project heading, breadcrumb, and reopened list", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  const { detailsUpdates } = await routeProject(page);
  await page.goto(`${baseUrl}/projects/41`);
  await page.getByRole("button", { name: "Edit project details" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit Project" });
  await dialog
    .getByLabel("Client Name", { exact: false })
    .fill("Clearwater Signs");
  await dialog.getByRole("button", { name: "Save Changes" }).click();
  await expect.poll(() => detailsUpdates.length).toBe(1);
  expect(detailsUpdates[0].clientName).toBe("Clearwater Signs");
  await expect(page.locator(".workspace-project-header h1")).toHaveText(
    "Clearwater Signs",
  );
  await expect(page.locator(".topbar .breadcrumb strong")).toHaveText(
    "Clearwater Signs",
  );

  await page.reload();
  await expect(page.locator(".workspace-project-header h1")).toHaveText(
    "Clearwater Signs",
  );
  await expect(page.locator(".topbar .breadcrumb strong")).toHaveText(
    "Clearwater Signs",
  );
  await page.goto(`${baseUrl}/projects?view=list`);
  await expect(
    page
      .locator(".replicated-project-row")
      .getByRole("link", { name: "Clearwater Signs" }),
  ).toBeVisible();
});

test("Project Details edit button opens the supplied long editor and persists through PATCH", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1280 });
  await addCookieHeader(page.context(), fakeSession);
  const { detailsUpdates } = await routeProject(page);
  await page.goto(`${baseUrl}/projects/41`);

  const editButton = page.getByRole("button", { name: "Edit project details" });
  await editButton.click();

  const dialog = page.getByRole("dialog", { name: "Edit Project" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Client Name", { exact: false })).toHaveValue(
    "Northstar Dental Group",
  );
  await expect(
    dialog.getByLabel("Project Address", { exact: false }),
  ).toHaveValue("1840 Riverside Drive, Austin, TX, 78741");
  await expect(dialog.getByLabel("Contact Name")).toHaveValue("Jordan Lee");
  await expect(dialog.getByLabel("Email")).toHaveValue("jordan@example.test");
  await expect(
    dialog.getByRole("heading", { name: "Surveyors (optional)" }),
  ).toBeVisible();
  await expect(
    dialog.getByLabel("Project Notes", { exact: false }),
  ).toHaveValue(
    "Replace the monument face and prepare channel-letter concepts.",
  );
  await page.screenshot({
    path: ".scratch/project-detail-reference/project-details-dialog-1600x1280.png",
  });

  await dialog
    .getByRole("combobox", { name: "Project Address", exact: true })
    .fill("2200 Congress Avenue, Austin, TX 78701");
  await dialog.getByLabel("Contact Name").fill("Morgan Chen");
  await dialog.getByLabel("Phone").fill("(512) 555-0148");
  await dialog.getByRole("button", { name: "Add Surveyor" }).click();
  await dialog.getByRole("option", { name: "field@example.test" }).click();
  await dialog
    .getByLabel("Project Notes", { exact: false })
    .fill("Confirm monument placement before the next survey.");
  await dialog.getByRole("button", { name: "Save Changes" }).click();

  await expect(dialog).toBeHidden();
  await expect.poll(() => detailsUpdates.length).toBe(1);
  expect(detailsUpdates[0]).toMatchObject({
    expectedVersion: 1,
    clientName: "Northstar Dental Group",
    site: {
      addressLine1: "2200 Congress Avenue",
      city: "Austin",
      region: "TX",
      postalCode: "78701",
      countryCode: "US",
    },
    contacts: [
      {
        name: "Morgan Chen",
        email: "jordan@example.test",
        phone: "(512) 555-0148",
        role: "PRIMARY",
      },
    ],
    surveyorRosterIds: ["31"],
    notes: "Confirm monument placement before the next survey.",
  });
  await expect(page.locator(".project-overview-details")).toContainText(
    "2200 Congress Avenue, Austin, TX, 78701",
  );
  await expect(page.locator(".project-overview-details")).toContainText(
    "Morgan Chen",
  );
  await expect(page.locator(".project-overview-details")).toContainText(
    "1 assigned",
  );
  await expect(page.locator(".project-overview-details")).toContainText(
    "Confirm monument placement before the next survey.",
  );
  await expect(editButton).toBeFocused();
});

test("New and Edit Project share the address candidate combobox and persist the selected coordinates", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  const { detailsUpdates } = await routeProject(page);
  await routeAddressAutocomplete(page);

  await page.goto(`${baseUrl}/projects/new`);
  const createAddress = page.getByRole("combobox", {
    name: "Project Address",
    exact: true,
  });
  await createAddress.fill("100 Cong");
  await expect(
    page.getByRole("listbox", { name: "Project address suggestions" }),
  ).toBeVisible();
  await page.getByRole("option", { name: /100 Congress Ave.*Austin/ }).click();
  await expect(createAddress).toHaveValue("100 Congress Ave, Austin, TX 78701");
  await page.waitForTimeout(350);
  await expect(
    page.getByRole("listbox", { name: "Project address suggestions" }),
  ).toBeHidden();

  await page.goto(`${baseUrl}/projects/41`);
  await page.getByRole("button", { name: "Edit project details" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit Project" });
  const editAddress = dialog.getByRole("combobox", {
    name: "Project Address",
    exact: true,
  });
  await editAddress.fill("200 Cong");
  await expect(
    dialog.getByRole("listbox", { name: "Project address suggestions" }),
  ).toBeVisible();
  await editAddress.press("ArrowDown");
  await editAddress.press("Enter");
  await expect(editAddress).toHaveValue("200 Congress Ave, Austin, TX 78701");
  await page.waitForTimeout(350);
  await expect(
    dialog.getByRole("listbox", { name: "Project address suggestions" }),
  ).toBeHidden();
  await dialog.getByRole("button", { name: "Save Changes" }).click();

  await expect.poll(() => detailsUpdates.length).toBe(1);
  expect(detailsUpdates[0]).toMatchObject({
    site: {
      addressLine1: "200 Congress Ave",
      city: "Austin",
      region: "TX",
      postalCode: "78701",
      countryCode: "US",
      latitude: 30.2655,
      longitude: -97.7461,
    },
  });
});

test("address lookup explains when Google Places API is not enabled", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  await page.route("**/api/project-addresses/autocomplete", async (route) => {
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        code: "ADDRESS_AUTOCOMPLETE_PROVIDER_NOT_CONFIGURED",
        traceId: "trace-places-disabled",
      }),
    });
  });

  await page.goto(`${baseUrl}/projects/new`);
  await page
    .getByRole("combobox", { name: "Project Address", exact: true })
    .fill("100 Congress Ave");
  await expect(page.getByRole("status")).toContainText(
    "Google Places API (New) is not enabled or allowed for this key",
  );
});

test("Project Details editor is scrollable, focused, and overflow-free at every required viewport", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);

  const viewports = [
    { width: 1440, height: 900 },
    { width: 1280, height: 720 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 360, height: 800 },
  ] as const;

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await page.goto(`${baseUrl}/projects/41`);
    const editButton = page.getByRole("button", {
      name: "Edit project details",
    });
    await editButton.click();

    const dialog = page.getByRole("dialog", { name: "Edit Project" });
    const scrollSurface = dialog.locator(".project-details-field-surface");
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Save Changes" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
      `${viewport.width}×${viewport.height} page overflow`,
    ).toBe(true);
    expect(
      await dialog.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
      `${viewport.width}×${viewport.height} dialog overflow`,
    ).toBe(true);
    expect(
      await scrollSurface.evaluate(
        (element) => element.scrollHeight > element.clientHeight,
      ),
      `${viewport.width}×${viewport.height} long form scroll surface`,
    ).toBe(true);

    await scrollSurface.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await expect(
      dialog.getByLabel("Project Notes", { exact: false }),
    ).toBeVisible();
    await page.screenshot({
      path: `.scratch/project-detail-reference/project-details-editor-${viewport.width}x${viewport.height}.png`,
    });

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(editButton).toBeFocused();
  }

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`${baseUrl}/projects/41`);
  await page.getByRole("button", { name: "Edit project details" }).click();
  const reducedMotionDurationMs = await page
    .getByRole("dialog", { name: "Edit Project" })
    .evaluate((element) => {
      const duration = getComputedStyle(element).animationDuration;
      const numericDuration = Number.parseFloat(duration);
      return duration.endsWith("ms")
        ? numericDuration
        : numericDuration * 1_000;
    });
  expect(reducedMotionDurationMs).toBeLessThanOrEqual(0.01);
  expect(consoleErrors).toEqual([]);
});

test("map controls focus and zoom while Add Sign creates through the real command boundary", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1280 });
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  const signCommands: Record<string, unknown>[] = [];
  await page.route("**/api/projects/41/signs", async (route) => {
    signCommands.push(
      route.request().postDataJSON() as Record<string, unknown>,
    );
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        result: {
          projectId: "41",
          signId: String(88 + signCommands.length),
          resultingVersion: 1 + signCommands.length,
          replayed: false,
        },
      }),
    });
  });
  await page.goto(`${baseUrl}/projects/41`);

  const viewport = page.locator(".overview-map-viewport");
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect
    .poll(() =>
      viewport.evaluate((element) => getComputedStyle(element).transform),
    )
    .not.toBe("none");

  await page.getByRole("button", { name: "Focus Main storefront" }).click();
  await expect(
    page.getByRole("button", { name: "Focus Main storefront" }),
  ).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Map add menu" }).click();
  await page.getByRole("button", { name: "Add Sign to map" }).click();
  const placementSurface = page.getByRole("button", {
    name: "Choose new Sign placement",
  });
  await expect(placementSurface).toBeVisible();
  await placementSurface.click({ position: { x: 360, y: 300 } });
  const planner = page.locator(".map-sign-planner");
  await expect(
    planner.getByRole("heading", { name: "New Sign" }),
  ).toBeVisible();
  await planner.getByLabel("Sign name").fill("South entrance pylon");
  await planner.getByLabel("Pin label").fill("S2");
  await planner.getByRole("button", { name: "Add Sign", exact: true }).click();

  await expect
    .poll(() => signCommands[0])
    .toMatchObject({
      expectedVersion: 1,
      name: "South entrance pylon",
      pinLabel: "S2",
      placement: {
        mapId: "1",
      },
    });
  await expect(
    page.getByRole("button", { name: "South entrance pylon draft map pin" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Map add menu" }).click();
  await page.getByRole("button", { name: "Add Sign to map" }).click();
  await page
    .getByRole("button", { name: "Choose new Sign placement" })
    .click({ position: { x: 660, y: 420 } });
  await planner.getByLabel("Sign name").fill("Parking lot monument");
  await planner.getByLabel("Pin label").fill("S3");
  await planner.getByRole("button", { name: "Add Sign", exact: true }).click();

  await expect.poll(() => signCommands).toHaveLength(2);
  expect(signCommands[1]).toMatchObject({
    expectedVersion: 2,
    name: "Parking lot monument",
    pinLabel: "S3",
  });
  await expect(
    page.getByRole("button", { name: "South entrance pylon draft map pin" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Parking lot monument draft map pin" }),
  ).toBeVisible();
  await expect(page.locator(".overview-map .draft-map-pin")).toHaveCount(2);
  await page.screenshot({
    path: ".scratch/project-detail-reference/map-multiple-signs-1600x1280.png",
  });
});

test("map surface reproduces the supplied dark aerial controls, pins, and attribution", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1280 });
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  await page.goto(`${baseUrl}/projects/41`);

  const map = page.locator(".overview-map");
  await expect(map.locator(".overview-map-zoom-control")).toBeVisible();
  await expect(map.getByRole("button", { name: "Zoom in" })).toBeVisible();
  await expect(map.getByRole("button", { name: "Zoom out" })).toBeVisible();
  await expect(map.locator(".overview-map-fullscreen svg")).toHaveCount(1);
  await expect(
    map.getByText("Project map · SignFlow", { exact: true }),
  ).toBeVisible();

  const pin = map.getByRole("button", { name: "Main storefront map pin" });
  const pinBeforeHover = await pin.boundingBox();
  await pin.hover();
  await expect(
    map.getByRole("tooltip", { name: "Main storefront" }),
  ).toBeVisible();
  const pinAfterHover = await pin.boundingBox();
  expect(pinAfterHover?.x).toBeCloseTo(pinBeforeHover?.x ?? 0, 3);
  expect(pinAfterHover?.y).toBeCloseTo(pinBeforeHover?.y ?? 0, 3);

  const visual = await map.evaluate((element) => {
    const image = element.querySelector<HTMLElement>(".workspace-map-image");
    const tone = element.querySelector<HTMLElement>(".overview-map-tone");
    return {
      imageFilter: image ? getComputedStyle(image).filter : "missing",
      toneBackground: tone ? getComputedStyle(tone).backgroundImage : "missing",
    };
  });
  expect(visual.imageFilter).toContain("brightness(0.62)");
  expect(visual.toneBackground).toContain("linear-gradient");
});

test("new draft Sign pins drag independently within the map bounds", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1280 });
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  await page.route("**/api/projects/41/signs", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        result: {
          projectId: "41",
          signId: "88",
          resultingVersion: 2,
          replayed: false,
        },
      }),
    });
  });
  const placementCommands: Record<string, unknown>[] = [];
  await page.route("**/api/projects/41/signs/88/placement", async (route) => {
    placementCommands.push(
      route.request().postDataJSON() as Record<string, unknown>,
    );
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        result: {
          projectId: "41",
          signId: "88",
          mapId: "1",
          resultingVersion: 3,
          replayed: false,
        },
      }),
    });
  });
  await page.goto(`${baseUrl}/projects/41`);

  await page.getByRole("button", { name: "Map add menu" }).click();
  await page.getByRole("button", { name: "Add Sign to map" }).click();
  await page
    .getByRole("button", { name: "Choose new Sign placement" })
    .click({ position: { x: 360, y: 300 } });
  const planner = page.locator(".map-sign-planner");
  await planner.getByLabel("Sign name").fill("South entrance pylon");
  await planner.getByLabel("Pin label").fill("S2");
  await planner.getByRole("button", { name: "Add Sign", exact: true }).click();

  const map = page.locator(".overview-map");
  const draftPin = page.getByRole("button", {
    name: "South entrance pylon draft map pin",
  });
  const persistedPin = page.getByRole("button", {
    name: "Main storefront map pin",
  });
  const mapBox = await map.boundingBox();
  const pinBox = await draftPin.boundingBox();
  expect(mapBox).not.toBeNull();
  expect(pinBox).not.toBeNull();
  if (!mapBox || !pinBox)
    throw new Error("Map or draft pin geometry unavailable");
  const persistedBefore = await persistedPin.evaluate((element) => ({
    left: Number.parseFloat((element as HTMLElement).style.left),
    top: Number.parseFloat((element as HTMLElement).style.top),
  }));
  const draftBefore = await draftPin.evaluate((element) => ({
    left: Number.parseFloat((element as HTMLElement).style.left),
    top: Number.parseFloat((element as HTMLElement).style.top),
  }));
  const pointerStartX = pinBox.x + pinBox.width / 2;
  const pointerStartY = pinBox.y + pinBox.height / 2;
  const pointerOffsetX =
    pointerStartX - (mapBox.x + (mapBox.width * draftBefore.left) / 100);
  const pointerOffsetY =
    pointerStartY - (mapBox.y + (mapBox.height * draftBefore.top) / 100);
  const pointerTargetX = mapBox.x + mapBox.width * 0.28;
  const pointerTargetY = mapBox.y + mapBox.height * 0.68;
  const expectedLeft =
    ((pointerTargetX - pointerOffsetX - mapBox.x) / mapBox.width) * 100;
  const expectedTop =
    ((pointerTargetY - pointerOffsetY - mapBox.y) / mapBox.height) * 100;

  await page.mouse.move(pointerStartX, pointerStartY);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(250);
  expect(placementCommands).toHaveLength(0);
  await expect
    .poll(() =>
      draftPin.evaluate((element) => ({
        left: Number.parseFloat((element as HTMLElement).style.left),
        top: Number.parseFloat((element as HTMLElement).style.top),
      })),
    )
    .toEqual(draftBefore);

  await page.mouse.move(pointerStartX, pointerStartY);
  await page.mouse.down();
  await page.mouse.move(pointerTargetX, pointerTargetY, { steps: 6 });
  await page.mouse.up();

  await expect
    .poll(() =>
      draftPin.evaluate((element) => ({
        left: Number.parseFloat((element as HTMLElement).style.left),
        top: Number.parseFloat((element as HTMLElement).style.top),
      })),
    )
    .not.toEqual(draftBefore);
  const draftAfter = await draftPin.evaluate((element) => ({
    left: Number.parseFloat((element as HTMLElement).style.left),
    top: Number.parseFloat((element as HTMLElement).style.top),
  }));
  expect(draftAfter.left).toBeCloseTo(expectedLeft, 3);
  expect(draftAfter.top).toBeCloseTo(expectedTop, 3);
  await expect.poll(() => placementCommands).toHaveLength(1);
  expect(placementCommands[0]).toMatchObject({
    expectedVersion: 2,
    mapId: "1",
  });
  expect(Number(placementCommands[0]?.x)).toBeCloseTo(expectedLeft / 100, 5);
  expect(Number(placementCommands[0]?.y)).toBeCloseTo(expectedTop / 100, 5);
  await expect(persistedPin).toHaveAttribute("style", /left: 58%; top: 42%/);
  expect(persistedBefore).toEqual({ left: 58, top: 42 });
  await expect(page.locator(".overview-map-viewport")).toHaveAttribute(
    "style",
    /scale\(1\)/,
  );
  await expect(
    page.getByRole("status", { name: "Map placement update" }),
  ).toContainText("South entrance pylon moved");
  await page.screenshot({
    path: ".scratch/project-detail-reference/map-dragged-sign-1600x1280.png",
  });
});

test("an unplaced historical Sign enters placement mode, saves, and reopens on the map", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1280 });
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  let workspace = {
    ...projectWorkspace(),
    signs: [
      ...projectWorkspace().signs,
      { id: "8", name: "Legacy unplaced monument", placements: [] },
    ],
  };
  const placementCommands: Record<string, unknown>[] = [];
  await page.route("**/api/projects/41", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ workspace }),
    });
  });
  await page.route("**/api/projects/41/signs/8/placement", async (route) => {
    const command = route.request().postDataJSON() as Record<string, unknown>;
    placementCommands.push(command);
    workspace = {
      ...workspace,
      project: { ...workspace.project, version: 2 },
      signs: workspace.signs.map((sign) =>
        sign.id === "8"
          ? {
              ...sign,
              placements: [
                {
                  map_id: String(command.mapId),
                  x: Number(command.x),
                  y: Number(command.y),
                },
              ],
            }
          : sign,
      ),
    };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        result: {
          projectId: "41",
          signId: "8",
          mapId: String(command.mapId),
          resultingVersion: 2,
          replayed: false,
        },
      }),
    });
  });

  await page.goto(`${baseUrl}/projects/41`);
  await page
    .getByRole("button", { name: "Position Legacy unplaced monument on map" })
    .click();
  const capture = page.getByRole("button", {
    name: "Choose new Sign placement",
  });
  await expect(capture).toBeVisible();
  await expect(capture).toContainText("Legacy unplaced monument");
  await capture.click({ position: { x: 520, y: 330 } });

  await expect.poll(() => placementCommands).toHaveLength(1);
  await expect(
    page.getByRole("button", { name: "Legacy unplaced monument map pin" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Position Legacy unplaced monument on map",
    }),
  ).toBeHidden();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Legacy unplaced monument map pin" }),
  ).toBeVisible();
});

test("map Signs survive refresh, keep every prior Sign visible, and persist moves", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1280 });
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  let workspace = {
    ...projectWorkspace(),
    signs: [
      ...projectWorkspace().signs,
      { id: "8", name: "Legacy unplaced monument", placements: [] },
    ],
  };
  const addCommands: Record<string, unknown>[] = [];
  const placementCommands: Record<string, unknown>[] = [];
  let staleWorkspaceAfterMove: typeof workspace | null = null;
  let staleRefreshesRemaining = 0;

  await page.route("**/api/projects/41", async (route) => {
    const responseWorkspace =
      staleRefreshesRemaining > 0 && staleWorkspaceAfterMove
        ? staleWorkspaceAfterMove
        : workspace;
    if (staleRefreshesRemaining > 0) staleRefreshesRemaining -= 1;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ workspace: responseWorkspace }),
    });
  });
  await page.route("**/api/projects/41/signs", async (route) => {
    const command = route.request().postDataJSON() as Record<string, unknown>;
    const placement = command.placement as Record<string, unknown>;
    addCommands.push(command);
    workspace = {
      ...workspace,
      project: { ...workspace.project, version: 2 },
      signs: [
        ...workspace.signs,
        {
          id: "88",
          name: String(command.name),
          placements: [
            {
              map_id: String(placement.mapId),
              x: Number(placement.x),
              y: Number(placement.y),
            },
          ],
        },
      ],
    };
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        result: {
          projectId: "41",
          signId: "88",
          resultingVersion: 2,
          replayed: false,
        },
      }),
    });
  });
  await page.route("**/api/projects/41/signs/88/placement", async (route) => {
    const command = route.request().postDataJSON() as Record<string, unknown>;
    placementCommands.push(command);
    staleWorkspaceAfterMove = workspace;
    staleRefreshesRemaining = 1;
    workspace = {
      ...workspace,
      project: { ...workspace.project, version: 3 },
      signs: workspace.signs.map((sign) =>
        sign.id === "88"
          ? {
              ...sign,
              placements: [
                {
                  map_id: String(command.mapId),
                  x: Number(command.x),
                  y: Number(command.y),
                },
              ],
            }
          : sign,
      ),
    };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        result: {
          projectId: "41",
          signId: "88",
          mapId: "1",
          resultingVersion: 3,
          replayed: false,
        },
      }),
    });
  });

  await page.goto(`${baseUrl}/projects/41`);
  await expect(
    page.getByRole("button", { name: "Main storefront map pin" }),
  ).toBeVisible();
  const legacyMarker = page.getByRole("button", {
    name: "Position Legacy unplaced monument on map",
  });
  await expect(legacyMarker).toBeVisible();
  await expect(page.locator(".overview-unplaced-signs")).toHaveCount(0);
  await expect(
    legacyMarker.locator(".overview-unplaced-marker-pin"),
  ).toBeVisible();

  await page.getByRole("button", { name: "Map add menu" }).click();
  await page.getByRole("button", { name: "Add Sign to map" }).click();
  await page
    .getByRole("button", { name: "Choose new Sign placement" })
    .click({ position: { x: 420, y: 320 } });
  const planner = page.locator(".map-sign-planner");
  await planner.getByLabel("Sign name").fill("Persistent west wall");
  await planner.getByLabel("Pin label").fill("W");
  await planner.getByRole("button", { name: "Add Sign", exact: true }).click();

  await expect.poll(() => addCommands).toHaveLength(1);
  await expect(
    page.getByRole("button", { name: "Persistent west wall map pin" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Main storefront map pin" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Persistent west wall map pin" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Position Legacy unplaced monument on map",
    }),
  ).toBeVisible();

  const persistentPin = page.getByRole("button", {
    name: "Persistent west wall map pin",
  });
  const map = page.locator(".overview-map");
  const mapBox = await map.boundingBox();
  const pinBox = await persistentPin.boundingBox();
  expect(mapBox).not.toBeNull();
  expect(pinBox).not.toBeNull();
  if (!mapBox || !pinBox)
    throw new Error("Historical Sign or map geometry unavailable");
  const pointerStartX = pinBox.x + pinBox.width / 2;
  const pointerStartY = pinBox.y + pinBox.height / 2;
  const pointerTargetX = Math.min(
    mapBox.x + mapBox.width - 50,
    pointerStartX + 90,
  );
  const pointerTargetY = Math.min(
    mapBox.y + mapBox.height - 50,
    pointerStartY + 55,
  );
  await page.mouse.move(pointerStartX, pointerStartY);
  await page.mouse.down();
  await page.mouse.move(pointerTargetX, pointerTargetY, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => placementCommands).toHaveLength(1);
  expect(placementCommands[0]).toMatchObject({
    expectedVersion: 2,
    mapId: "1",
  });
  const optimisticPinPosition = await page
    .getByRole("button", { name: "Persistent west wall map pin" })
    .evaluate((element) => ({
      left: Number.parseFloat((element as HTMLElement).style.left),
      top: Number.parseFloat((element as HTMLElement).style.top),
    }));
  expect(optimisticPinPosition.left).toBeCloseTo(
    Number(placementCommands[0]?.x) * 100,
    5,
  );
  expect(optimisticPinPosition.top).toBeCloseTo(
    Number(placementCommands[0]?.y) * 100,
    5,
  );

  await page.reload();
  const persistedPinPosition = await page
    .getByRole("button", { name: "Persistent west wall map pin" })
    .evaluate((element) => ({
      left: Number.parseFloat((element as HTMLElement).style.left),
      top: Number.parseFloat((element as HTMLElement).style.top),
    }));
  expect(persistedPinPosition.left).toBeCloseTo(
    Number(placementCommands[0]?.x) * 100,
    5,
  );
  expect(persistedPinPosition.top).toBeCloseTo(
    Number(placementCommands[0]?.y) * 100,
    5,
  );
});

test("new draft Sign pins support precise keyboard repositioning", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1280 });
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  await page.route("**/api/projects/41/signs", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        result: {
          projectId: "41",
          signId: "88",
          resultingVersion: 2,
          replayed: false,
        },
      }),
    });
  });
  const placementCommands: Record<string, unknown>[] = [];
  await page.route("**/api/projects/41/signs/88/placement", async (route) => {
    placementCommands.push(
      route.request().postDataJSON() as Record<string, unknown>,
    );
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        result: {
          projectId: "41",
          signId: "88",
          mapId: "1",
          resultingVersion: 3,
          replayed: false,
        },
      }),
    });
  });
  await page.goto(`${baseUrl}/projects/41`);

  await page.getByRole("button", { name: "Map add menu" }).click();
  await page.getByRole("button", { name: "Add Sign to map" }).click();
  await page
    .getByRole("button", { name: "Choose new Sign placement" })
    .click({ position: { x: 360, y: 300 } });
  const planner = page.locator(".map-sign-planner");
  await planner.getByLabel("Sign name").fill("South entrance pylon");
  await planner.getByLabel("Pin label").fill("S2");
  await planner.getByRole("button", { name: "Add Sign", exact: true }).click();

  const draftPin = page.getByRole("button", {
    name: "South entrance pylon draft map pin",
  });
  const before = await draftPin.evaluate((element) => ({
    left: Number.parseFloat((element as HTMLElement).style.left),
    top: Number.parseFloat((element as HTMLElement).style.top),
  }));
  await draftPin.focus();
  await draftPin.press("ArrowRight");
  await draftPin.press("Shift+ArrowDown");
  const after = await draftPin.evaluate((element) => ({
    left: Number.parseFloat((element as HTMLElement).style.left),
    top: Number.parseFloat((element as HTMLElement).style.top),
  }));

  expect(after.left).toBeCloseTo(before.left + 1, 4);
  expect(after.top).toBeCloseTo(before.top + 5, 4);
  await expect.poll(() => placementCommands).toHaveLength(1);
  expect(Number(placementCommands[0]?.x)).toBeCloseTo(after.left / 100, 6);
  expect(Number(placementCommands[0]?.y)).toBeCloseTo(after.top / 100, 6);
  await expect(
    page.getByRole("status", { name: "Map placement update" }),
  ).toContainText("South entrance pylon moved");
});

test("New Mockup uses the supplied per-Sign dropdown", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1280 });
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  await page.goto(`${baseUrl}/projects/41#mockups`);

  await page.getByText("New Mockup", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Main storefront Mockup" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Main storefront Mockup" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Main storefront Mockup" }).click();
  await expect(page).toHaveURL(/\/projects\/41\/mockups\/new\?signId=7$/);
  await expect(
    page.getByRole("heading", { name: "Main storefront", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Mockup 1", { exact: true })).toBeVisible();
});

test("New Mockup routes a different Sign to its own editor", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1280 });
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  const secondSign = {
    id: "8",
    name: "East wall",
    pin_label: "E2",
    placements: [],
  };
  await page.route("**/api/projects/41", async (route) => {
    const workspace = projectWorkspace();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: { ...workspace, signs: [...workspace.signs, secondSign] },
      }),
    });
  });
  await page.route("**/api/projects/41/mockup", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: {
          projectId: "41",
          organizationId: "7",
          signs: [
            {
              id: "7",
              name: "Main storefront",
              photos: [],
              measurements: [],
              artworks: [],
              cleanups: [],
              concepts: [],
            },
            {
              id: "8",
              name: "East wall",
              photos: [],
              measurements: [],
              artworks: [],
              cleanups: [],
              concepts: [],
            },
          ],
        },
      }),
    });
  });
  await page.goto(`${baseUrl}/projects/41#mockups`);
  await page.getByText("New Mockup", { exact: true }).click();
  await page.getByRole("button", { name: "East wall Mockup" }).click();
  await expect(page).toHaveURL(/\/projects\/41\/mockups\/new\?signId=8$/);
  await expect(
    page.getByRole("heading", { name: "East wall", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("status")).toContainText(
    "No site photo for East wall",
  );
});

test("Create mockup opens the same per-Sign editor", async ({ page }) => {
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  await page.goto(`${baseUrl}/projects/41#mockups`);

  await page
    .locator(".reference-mockup-item")
    .filter({ hasText: "Main storefront" })
    .getByRole("button", { name: "Create mockup", exact: true })
    .click();

  await expect(page).toHaveURL(/\/projects\/41\/mockups\/new\?signId=7$/);
  await expect(
    page.getByRole("heading", { name: "Main storefront", exact: true }),
  ).toBeVisible();
});

test("Sign Mockups stage menu opens the selected Sign editor", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1280 });
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  await page.goto(`${baseUrl}/projects/41`);
  await page.locator(".project-stage-item").nth(2).hover();
  const newMockupItem = page.getByRole("menuitem", {
    name: "New mockup for Main storefront",
  });
  await expect(newMockupItem).toBeVisible();
  const bounds = await newMockupItem.boundingBox();
  if (!bounds) throw new Error("Mockup menu item was not laid out");
  await page.mouse.click(
    bounds.x + bounds.width / 2,
    bounds.y + bounds.height / 2,
  );
  await expect(page).toHaveURL(/\/projects\/41\/mockups\/new\?signId=7$/);
  await expect(
    page.getByRole("heading", { name: "Main storefront", exact: true }),
  ).toBeVisible();
});

test("Restored Cleanup editor renders saved photo comparison in five viewports", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  const unauthorizedRequests: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error")
      consoleErrors.push(`${message.text()} ${message.location().url}`);
  });
  page.on("response", (response) => {
    if (response.status() === 401) unauthorizedRequests.push(response.url());
  });
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  await page.route("**/api/projects/41", async (route) => {
    const workspace = projectWorkspace();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: {
          ...workspace,
          signs: workspace.signs.map((sign) => ({
            ...sign,
            pin_label: "Y1",
            color: "#22C55E",
            pin_shape: "MONUMENT",
            border: false,
          })),
        },
      }),
    });
  });
  await page.route("**/api/projects/41/mockup/generation?*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ job: null }),
    });
  });
  const hash = "a".repeat(64);
  const cleanupHash = "b".repeat(64);
  const photoBytes = await readFile(
    "apps/web/public/landing/assets/storefront-before.png",
  );
  await page.route("**/api/projects/41/mockup", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: {
          projectId: "41",
          organizationId: "7",
          signs: [
            {
              id: "7",
              name: "Main storefront",
              photos: [
                {
                  id: "70",
                  cleanupSessionId: "90",
                  activeCleanupVersionId: "91",
                  content_hash: hash,
                  mime_type: "image/png",
                  width_pixels: 1536,
                  height_pixels: 1024,
                  created_at: "2026-10-09T00:00:00.000Z",
                },
              ],
              measurements: [],
              artworks: [],
              cleanupSessionId: "90",
              activeCleanupVersionId: "91",
              cleanups: [
                {
                  id: "91",
                  status: "SUCCEEDED",
                  clean_plate_hash: cleanupHash,
                  sessionOwned: true,
                  created_at: "2026-10-10T00:00:00.000Z",
                },
              ],
              concepts: [],
            },
          ],
        },
      }),
    });
  });
  await page.route(`**/api/projects/41/assets/${hash}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "image/png",
      body: photoBytes,
    });
  });
  await page.route(
    `**/api/projects/41/assets/${cleanupHash}`,
    async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "image/png",
        body: photoBytes,
      });
    },
  );
  await page.route("**/api/projects/41/assets/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "image/png",
      body: photoBytes,
    });
  });
  await page.route(
    "**/api/projects/41/mockup/cleanup-session?**",
    async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          workspace: {
            projectId: "41",
            organizationId: "7",
            signId: "7",
            photoVersionId: "70",
            sourceCurrent: true,
            session: {
              id: "90",
              revision: 1,
              status: "SUCCEEDED",
              baselinePhotoVersionId: "70",
              baselineContentHash: hash,
              baselineAssetUrl: `/api/projects/41/assets/${hash}`,
              activeCleanupVersionId: "91",
              sourceCurrent: true,
            },
            jobs: [],
            candidates: [],
            versions: [
              {
                id: "91",
                jobId: "92",
                sessionId: "90",
                photoVersionId: "70",
                contentHash: cleanupHash,
                assetUrl: `/api/projects/41/assets/${cleanupHash}`,
                mimeType: "image/png",
                widthPixels: 1536,
                heightPixels: 1024,
                removeMask: [],
                keepMask: [],
                createdAt: "2026-10-10T00:00:00.000Z",
              },
            ],
            capability: { available: true, code: "AVAILABLE" },
            operationCapabilities: {
              detect: { available: true, code: "AVAILABLE" },
              refine: { available: true, code: "AVAILABLE" },
            },
            writesApproved: true,
          },
        }),
      });
    },
  );
  await mkdir(".scratch/mockup-editor", { recursive: true });
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(`${baseUrl}/projects/41/mockups/new?signId=7`);
    await expect(
      page.getByRole("img", { name: "After cleanup" }),
    ).toBeVisible();
    await expect(
      page.getByRole("img", { name: "Before cleanup" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Cleanup", exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Group" })).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "Main storefront",
        exact: true,
      }),
    ).toBeVisible();
    if (width > 1100)
      await expect(
        page.getByText("Main storefront", { exact: true }),
      ).toBeVisible();
    await expect(
      page.getByRole("slider", { name: "Before and after comparison" }),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Composition" }),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Night View" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Generate Mockup" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollHeight > window.innerHeight,
      ),
    ).toBe(true);
    const headingPin = page.locator(".sign-pin-icon").first();
    await expect(headingPin).toHaveAttribute("data-shape", "monument");
    await expect(headingPin).toHaveAttribute("data-border", "false");
    await expect(headingPin).toHaveCSS("color", "rgb(34, 197, 94)");
    await expect(page.locator("main img[alt='After cleanup']")).toHaveAttribute(
      "src",
      new RegExp(cleanupHash),
    );
    await expect(page.locator("main img[alt='After cleanup']")).toHaveCSS(
      "object-fit",
      "contain",
    );
    await expect(
      page.locator("main img[alt='After cleanup']"),
    ).toHaveJSProperty("naturalWidth", 1536);
    await expect(
      page.locator("main img[alt='After cleanup']"),
    ).toHaveJSProperty("naturalHeight", 1024);
    if (width === 1440) {
      const frame = page.locator('[class*="photoFrame"]');
      const frameBounds = await frame.boundingBox();
      expect(frameBounds?.width ?? 0).toBeGreaterThan(0);
      expect(frameBounds?.height ?? 0).toBeGreaterThan(0);
    }
    await expect(page.locator(".reference-recent-projects a")).toHaveText(
      "Northstar Dental Group",
    );
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `.scratch/cleanup-sign-removal/cleanup-route-${width}x${height}.png`,
    });
  }
  const comparison = page.getByRole("slider", {
    name: "Before and after comparison",
  });
  await comparison.focus();
  await expect(comparison).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(comparison).toHaveAttribute("aria-valuenow", "5");
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(
    await page.evaluate(
      () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
  ).toBe(true);
  expect(unauthorizedRequests).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("Cleanup mockup Composition uploads an SVG artwork through the project asset API", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  const imageBytes = await readFile(
    "apps/web/public/landing/assets/storefront-before.png",
  );
  const photoHash = "a".repeat(64);
  const artworkHash = "c".repeat(64);
  let artworkSaved = false;
  let uploadedFilename = "";
  let uploadCount = 0;

  await page.route("**/api/projects/41/mockup", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: {
          projectId: "41",
          organizationId: "7",
          signs: [
            {
              id: "7",
              name: "Main storefront",
              photos: [
                {
                  id: "70",
                  content_hash: photoHash,
                  mime_type: "image/png",
                  width_pixels: 1536,
                  height_pixels: 1024,
                  created_at: "2026-10-09T00:00:00.000Z",
                },
              ],
              measurements: [],
              artworks: artworkSaved
                ? [
                    {
                      id: "81",
                      content_hash: artworkHash,
                      mime_type: "image/svg+xml",
                      width_pixels: 200,
                      height_pixels: 80,
                      created_at: "2026-10-29T00:00:00.000Z",
                    },
                  ]
                : [],
              cleanups: [],
              concepts: [],
            },
          ],
        },
      }),
    });
  });
  await page.route("**/api/projects/41/assets/**", async (route) => {
    const hash = new URL(route.request().url()).pathname.split("/").at(-1);
    await route.fulfill({
      status: 200,
      contentType: hash === artworkHash ? "image/svg+xml" : "image/png",
      body:
        hash === artworkHash
          ? '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="80"><rect width="200" height="80" fill="#123456"/></svg>'
          : imageBytes,
    });
  });
  await page.route("**/api/projects/project-assets", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    uploadCount += 1;
    uploadedFilename = route.request().postDataBuffer()?.toString() ?? "";
    artworkSaved = true;
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        assetVersionId: "81",
        assetHash: artworkHash,
        traceId: "fixture-artwork-upload",
      }),
    });
  });

  await page.goto(`${baseUrl}/projects/41/mockups/new?signId=7`);
  await expect(page.getByRole("region", { name: "Composition" })).toBeVisible();
  const artworkInput = page.locator(
    'input[type="file"][accept="image/png,image/jpeg,image/svg+xml"]',
  );
  await expect(artworkInput).toBeEnabled();
  await artworkInput.setInputFiles({
    name: "brand-artwork.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="80"><circle cx="40" cy="40" r="30"/></svg>',
    ),
  });

  await expect(page.getByText("200 × 80 px")).toBeVisible();
  const signType = page.getByRole("button", { name: "Channel Letters" });
  await expect(signType).toBeEnabled();
  await signType.click();
  await expect(
    page.getByRole("option", { name: "Cabinet/Lightbox Sign" }),
  ).toBeVisible();
  await page.getByRole("option", { name: "Cabinet/Lightbox Sign" }).click();
  await expect(
    page.getByRole("button", { name: "Cabinet/Lightbox Sign" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Halo" }).click();
  await expect(page.getByRole("option", { name: "Front-lit" })).toBeVisible();
  await page.getByRole("option", { name: "Front-lit" }).click();
  await expect(page.getByRole("button", { name: "Front-lit" })).toBeVisible();
  for (const label of [
    "Face fabrication",
    "Return fabrication",
    "LED fabrication",
  ]) {
    const toggle = page.getByRole("switch", { name: label });
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
  }
  for (const label of ["Face color", "Return color", "LED color"]) {
    const colorPicker = page.locator(
      `input[type="color"][aria-label="${label}"]`,
    );
    await expect(colorPicker).toBeEnabled();
    await colorPicker.evaluate((input: HTMLInputElement) => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set?.call(input, "#4A7B91");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await expect(colorPicker).toHaveValue("#4a7b91");
  }
  for (const name of ["Crop artwork", "Remove artwork", "Generate Mockup"]) {
    await expect(page.getByRole("button", { name })).toBeEnabled();
  }
  await expect(
    page.getByRole("switch", { name: "Generate night view" }),
  ).toBeEnabled();
  expect(uploadCount).toBe(1);
  expect(uploadedFilename).toContain("brand-artwork.svg");
  expect(uploadedFilename).toContain("image/svg+xml");

  await page.reload();
  await expect(page.getByRole("region", { name: "Composition" })).toBeVisible();
  await expect(page.getByText("200 × 80 px")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Cabinet/Lightbox Sign" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Front-lit" })).toBeVisible();
  for (const label of [
    "Face fabrication",
    "Return fabrication",
    "LED fabrication",
  ]) {
    await expect(page.getByRole("switch", { name: label })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  }
  for (const label of ["Face color", "Return color", "LED color"]) {
    await expect(
      page.locator(`input[type="color"][aria-label="${label}"]`),
    ).toHaveValue("#4a7b91");
  }
});

test("Projects New Project entry has no plus or underline and creates from the shared light form", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  await routeAddressAutocomplete(page);
  let createCommand: Record<string, unknown> | null = null;
  await page.route("**/api/projects", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    createCommand = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      headers: { "x-trace-id": "trace-new-project" },
      body: JSON.stringify({
        projectId: "77",
        replayed: false,
        traceId: "trace-new-project",
      }),
    });
  });
  await page.route("**/api/projects/77", async (route) => {
    const fixture = projectWorkspace();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: {
          ...fixture,
          project: {
            ...fixture.project,
            id: "77",
            client_name: "Newco",
            name: "Newco's Project",
          },
        },
      }),
    });
  });

  await page.goto(`${baseUrl}/projects?view=grid`);
  const newProjectEntry = page
    .locator(".project-list-header")
    .getByRole("link", { name: "New Project" });
  await expect(newProjectEntry).toBeVisible();
  await expect(newProjectEntry).not.toContainText("+");
  expect(
    await newProjectEntry.evaluate(
      (element) => getComputedStyle(element).textDecorationLine,
    ),
  ).toBe("none");
  await newProjectEntry.click();

  await expect(page).toHaveURL(/\/projects\/new$/);
  await expect(
    page.getByRole("heading", { name: "New Project", level: 1 }),
  ).toBeVisible();
  await expect(page.locator(".app-shell")).toHaveClass(/force-light-theme/);
  expect(
    await page
      .locator(".new-project-details-card")
      .evaluate((element) => getComputedStyle(element).backgroundColor),
  ).toBe("rgb(255, 255, 255)");

  await page.getByLabel("Client Name", { exact: false }).fill("Newco");
  const projectAddress = page.getByRole("combobox", {
    name: "Project Address",
    exact: true,
  });
  await projectAddress.fill("100 Cong");
  await page.getByRole("option", { name: /100 Congress Ave.*Austin/ }).click();

  const signLocations = page.locator(".new-project-sign-locations");
  await expect(
    signLocations.getByRole("heading", { name: "Sign locations", exact: true }),
  ).toBeVisible();
  await expect(
    signLocations.getByText("Starting with 1 sign", { exact: true }),
  ).toBeVisible();
  await expect(
    signLocations.getByRole("button", { name: "Sign 1 pin" }),
  ).toBeVisible();
  await signLocations.getByRole("button", { name: "Hide placement" }).click();
  await expect(
    signLocations.getByRole("application", { name: /Satellite map/ }),
  ).toBeHidden();
  await signLocations.getByRole("button", { name: "Show placement" }).click();
  const signMap = signLocations.getByRole("application", {
    name: /Satellite map/,
  });
  await expect(signMap).toBeVisible();
  const mapBounds = await signMap.boundingBox();
  if (!mapBounds) throw new Error("Sign location map bounds were unavailable");
  await signMap.click({
    position: { x: mapBounds.width * 0.72, y: mapBounds.height * 0.58 },
  });
  await page.getByLabel("Contact Name").fill("Avery Stone");
  const contactCard = page
    .locator(".new-project-details-card .project-contact-card")
    .first();
  await contactCard
    .getByLabel("Email", { exact: true })
    .fill("avery@example.test");
  await contactCard.getByLabel("Phone", { exact: true }).fill("(512) 555-0198");
  await page.getByRole("button", { name: "Add Surveyor" }).click();
  await page.getByRole("option", { name: "field@example.test" }).click();
  await page
    .getByLabel("Project Notes", { exact: false })
    .fill("Survey the south elevation first.");
  await page.getByRole("button", { name: "Create Project" }).click();

  await expect(page).toHaveURL(/\/projects\/77$/);
  expect(createCommand).toMatchObject({
    origin: "MANUAL",
    client: { name: "Newco" },
    project: {
      name: "Newco's Project",
      notes: "Survey the south elevation first.",
    },
    site: {
      addressLine1: "100 Congress Ave",
      city: "Austin",
      region: "TX",
      postalCode: "78701",
      countryCode: "US",
      latitude: 30.2649,
      longitude: -97.7466,
    },
    contacts: [
      {
        name: "Avery Stone",
        email: "avery@example.test",
        phone: "(512) 555-0198",
        role: "PRIMARY",
      },
    ],
    verticalPayload: {
      surveyorUserIds: [],
      surveyorRosterIds: ["31"],
      signs: [
        {
          name: "Sign 1",
          color: "#DC2626",
          pinShape: "WALL",
          border: true,
          pinLabel: "S1",
          placements: [{ clientMapId: "satellite" }],
        },
      ],
    },
  });
  const signPlacement = (
    createCommand as {
      verticalPayload?: {
        signs?: Array<{ placements?: Array<{ x?: number; y?: number }> }>;
      };
    }
  ).verticalPayload?.signs?.[0]?.placements?.[0];
  expect(signPlacement?.x).toBeGreaterThan(0.68);
  expect(signPlacement?.x).toBeLessThan(0.76);
  expect(signPlacement?.y).toBeGreaterThan(0.54);
  expect(signPlacement?.y).toBeLessThan(0.62);
});

async function routeReadyProjectSurvey(page: Page, currentPhotoId: "100" | "101" | null) {
  await page.route("**/api/projects/41/survey-checklist", (route) =>
    route.fulfill({
      json: {
        snapshot: {
          projectId: "41",
          organizationId: "7",
          templateKey: "signage.pm.default",
          templateVersion: 1,
          canEdit: true,
          items: ["facade_type", "power_source", "width"].map((key) => ({
            key,
            label: key,
            answerType: "CHECK",
            checked: currentPhotoId !== null,
            answered: currentPhotoId !== null,
            version: 1,
            savedAt: "2026-10-06T00:00:00.000Z",
          })),
        },
      },
    }),
  );
  if (!currentPhotoId) return;
  await page.route("**/api/projects/41/survey-photos/100", (route) =>
    route.fulfill({
      json: {
        workspace: {
          projectId: "41",
          signs: [
            {
              photos: [
                {
                  id: currentPhotoId,
                  originalPhotoVersionId: "100",
                  stateVersion: 2,
                  signId: "7",
                  original: { contentHash: "b".repeat(64) },
                  current: { contentHash: (currentPhotoId === "100" ? "b" : "c").repeat(64) },
                  enhancementComparison: null,
                  facadeDirection: null,
                  note: "",
                  measurements: [
                    {
                      key: "11111111-1111-4111-8111-111111111111",
                      dimensionKind: "WIDTH",
                      startX: 0.1,
                      startY: 0.2,
                      endX: 0.8,
                      endY: 0.2,
                      realLengthInches: 120,
                      coreMeasurement: true,
                      note: "",
                    },
                    {
                      key: "22222222-2222-4222-8222-222222222222",
                      dimensionKind: "HEIGHT",
                      startX: 0.3,
                      startY: 0.1,
                      endX: 0.3,
                      endY: 0.9,
                      realLengthInches: 72,
                      coreMeasurement: false,
                      note: "",
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
    }),
  );
}

async function routeProjectEntitlements(page: Page) {
  await page.route("**/api/billing/entitlements", (route) =>
    route.fulfill({
      json: {
        plan: null,
        subscribed: false,
        quotas: null,
        features: [],
        balances: {},
        usage: { seats: 1, shop_locations: 0 },
      },
    }),
  );
}

async function routeProject(page: Page) {
  await routeProjectEntitlements(page);
  await routeReadyProjectSurvey(page, null);
  await page.route("**/api/projects/41/local-sign-codes?**", (route) =>
    route.fulfill({ json: { codes: null, availability: "SIGN_LOCATION_REQUIRED" } }),
  );
  const satelliteMap = await readFile(
    ".scratch/project-detail-reference/neutral-satellite-map.png",
  );
  const detailsUpdates: ProjectDetailsPatchFixture[] = [];
  let workspace: unknown = projectWorkspace();
  await page.route("**/api/projects?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        projects: [
          {
            ...projectListFixture(),
            client_name:
              detailsUpdates.at(-1)?.clientName ??
              projectListFixture().client_name,
          },
        ],
        nextCursor: null,
      }),
    });
  });
  await page.route("**/api/projects/41", async (route) => {
    if (route.request().method() === "PATCH") {
      const command = route
        .request()
        .postDataJSON() as ProjectDetailsPatchFixture;
      detailsUpdates.push(command);
      workspace = projectWorkspaceAfterUpdate(command);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "x-trace-id": "trace-project-details" },
        body: JSON.stringify({
          result: {
            projectId: "41",
            resultingVersion: command.expectedVersion + 1,
            replayed: false,
          },
          traceId: "trace-project-details",
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ workspace }),
    });
  });
  await page.route("**/api/organization/surveyors", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        surveyors: [
          {
            id: "31",
            email: "field@example.test",
            status: "active",
            version: 1,
          },
          {
            id: "32",
            email: "disabled@example.test",
            status: "disabled",
            version: 2,
          },
        ],
        traceId: "trace-surveyor-roster",
      }),
    });
  });
  await page.route("**/api/projects/41/mockup", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: {
          projectId: "41",
          organizationId: "7",
          signs: [
            {
              id: "7",
              name: "Main storefront",
              photos: [],
              measurements: [],
              artworks: [],
              cleanups: [],
              concepts: [],
            },
          ],
        },
      }),
    });
  });
  await page.route("**/api/projects/41/maps/1/asset", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "image/png",
      body: satelliteMap,
    });
  });
  return { detailsUpdates };
}

async function routeAddressAutocomplete(page: Page) {
  await page.route("**/api/project-addresses/autocomplete", async (route) => {
    const body = route.request().postDataJSON() as { input?: string };
    const street = body.input?.startsWith("200")
      ? "200 Congress Ave"
      : "100 Congress Ave";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        suggestions: [
          {
            placeId: `place-${street.slice(0, 3)}`,
            label: `${street}, Austin, TX, USA`,
            primaryText: street,
            secondaryText: "Austin, TX, USA",
          },
        ],
        traceId: "trace-address-autocomplete",
      }),
    });
  });
  await page.route("**/api/project-addresses/resolve", async (route) => {
    const body = route.request().postDataJSON() as { placeId?: string };
    const isTwoHundred = body.placeId === "place-200";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        address: {
          placeId: body.placeId,
          formattedAddress: `${isTwoHundred ? "200" : "100"} Congress Ave, Austin, TX 78701`,
          addressLine1: `${isTwoHundred ? "200" : "100"} Congress Ave`,
          city: "Austin",
          region: "TX",
          postalCode: "78701",
          countryCode: "US",
          latitude: isTwoHundred ? 30.2655 : 30.2649,
          longitude: isTwoHundred ? -97.7461 : -97.7466,
        },
        traceId: "trace-address-resolve",
      }),
    });
  });
}

type ProjectDetailsPatchFixture = {
  expectedVersion: number;
  clientName: string;
  site: {
    addressLine1: string;
    city: string;
    region: string;
    postalCode: string;
    countryCode: "US";
    latitude: number | null;
    longitude: number | null;
  };
  contacts: Array<{
    id: string | null;
    name: string;
    email: string | null;
    phone: string | null;
    role: "PRIMARY" | "ADDITIONAL";
  }>;
  surveyorRosterIds: string[];
  notes: string;
};

function projectListFixture() {
  return {
    id: "41",
    client_name: "Northstar Dental Group",
    name: "Riverside monument & channel letters",
    current_milestone: "details_complete",
    address_line_1: "1840 Riverside Drive",
    city: "Austin",
    region: "TX",
    postal_code: "78741",
    sign_count: 1,
    map_count: 1,
    updated_at: "2026-09-28T00:00:00.000Z",
  };
}

function projectWorkspace() {
  return {
    project: {
      id: "41",
      organization_id: "7",
      client_name: "Northstar Dental Group",
      name: "Riverside monument & channel letters",
      notes: "Replace the monument face and prepare channel-letter concepts.",
      origin: "MANUAL",
      current_milestone: "details_complete",
      version: 1,
      created_at: "2026-09-18T08:00:00.000Z",
      updated_at: "2026-09-28T14:30:00.000Z",
    },
    sites: [
      {
        id: "1",
        address_line_1: "1840 Riverside Drive",
        city: "Austin",
        region: "TX",
        postal_code: "78741",
        country_code: "US",
        latitude: 30.2412,
        longitude: -97.7255,
      },
    ],
    contacts: [
      {
        id: "21",
        name: "Jordan Lee",
        role: "PRIMARY",
        email: "jordan@example.test",
        phone: null,
      },
    ],
    surveyors: [
      {
        id: "12",
        kind: "MEMBER",
        roster_id: null,
        user_id: "14",
        email: "legacy@example.test",
        status: null,
        assigned_at: "2026-09-20T00:00:00.000Z",
      },
    ],
    maps: [
      {
        id: "1",
        label: "Satellite",
        map_type: "IMAGE",
        asset_hash: "a".repeat(64),
      },
    ],
    signs: [
      {
        id: "7",
        name: "Main storefront",
        placements: [{ map_id: "1", x: 0.58, y: 0.42 }],
      },
    ],
    opportunityLinks: [],
    stageEvents: [],
  };
}

function projectWorkspaceAfterUpdate(command: ProjectDetailsPatchFixture) {
  const original = projectWorkspace();
  return {
    ...original,
    project: {
      ...original.project,
      client_name: command.clientName,
      notes: command.notes,
      version: command.expectedVersion + 1,
      updated_at: "2026-09-30T12:00:00.000Z",
    },
    sites: [
      {
        id: "1",
        address_line_1: command.site.addressLine1,
        city: command.site.city,
        region: command.site.region,
        postal_code: command.site.postalCode,
        country_code: command.site.countryCode,
        latitude: command.site.latitude,
        longitude: command.site.longitude,
      },
    ],
    contacts: command.contacts.map((contact, index) => ({
      id: contact.id ?? String(50 + index),
      name: contact.name,
      role: contact.role,
      email: contact.email,
      phone: contact.phone,
    })),
    surveyors: command.surveyorRosterIds.map((rosterId, index) => ({
      id: String(70 + index),
      kind: "ROSTER",
      roster_id: rosterId,
      user_id: null,
      email: rosterId === "31" ? "field@example.test" : "other@example.test",
      status: "active",
      assigned_at: "2026-09-30T12:00:00.000Z",
    })),
  };
}
