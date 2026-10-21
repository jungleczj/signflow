import { expect, test, type Browser, type Page } from "playwright/test";

import { addCookieHeader, baseUrl } from "./helpers";

const targetViewports = [
  { name: "desktop-wide", width: 1440, height: 900 },
  { name: "desktop-compact", width: 1280, height: 720 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile-large", width: 390, height: 844 },
  { name: "mobile-small", width: 360, height: 800 },
] as const;

const fakeSession = "sb-cqgahycxekkmjgowwldo-auth-token.0=g2-quality-fixture";

test("G2-05: every target viewport keeps navigation fixed and Project pages error-free", async ({
  browser,
}) => {
  test.setTimeout(60_000);
  for (const viewport of targetViewports) {
    const context = await browser.newContext({ viewport });
    await addCookieHeader(context, fakeSession);
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));
    await routeProjectList(page, [projectListFixture()]);
    await routeWorkspace(page, "preview-riverside", "details_complete");
    await routeProjectSupportReads(page);

    for (const path of [
      "/projects",
      "/projects/new",
      "/projects/preview-riverside",
    ]) {
      await page.goto(`${baseUrl}${path}`);
      await expect(page.locator("main h1")).toHaveCount(1);
      await expectNoHorizontalOverflow(page, viewport.width, path);
    }

    await page.goto(`${baseUrl}/projects/new`);
    await expect(
      page.getByRole("heading", { name: "New project" }),
    ).toBeVisible();
    await revealMapEditor(page);
    const fixedNavigation =
      viewport.width >= 768
        ? page.locator(".sidebar")
        : page.locator(".mobile-nav");
    const edgeBefore = await fixedNavigation.evaluate((element) => {
      const box = element.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom };
    });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(0);
    const edgeAfter = await fixedNavigation.evaluate((element) => {
      const box = element.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom };
    });
    if (viewport.width >= 768) {
      expect(edgeBefore.top).toBe(0);
      expect(edgeAfter.top).toBe(0);
    } else {
      expect(edgeBefore.bottom).toBe(viewport.height);
      expect(edgeAfter.bottom).toBe(viewport.height);
    }

    const editor = page.locator(".sign-editor-overlay");
    const canvas = page.locator(".project-map-canvas");
    const [editorBox, canvasBox] = await Promise.all([
      editor.boundingBox(),
      canvas.boundingBox(),
    ]);
    expect(editorBox).not.toBeNull();
    expect(canvasBox).not.toBeNull();
    expect(editorBox?.x ?? Infinity).toBeLessThan(
      (canvasBox?.x ?? 0) + (canvasBox?.width ?? 0) / 2,
    );
    expect(
      await page
        .locator(".project-form-actions")
        .evaluate((element) => getComputedStyle(element).position),
    ).toBe("static");

    await page.screenshot({
      path: `.scratch/phase-2-project-dual-entry/visuals/production-ui/new-project-${viewport.width}x${viewport.height}.png`,
      fullPage: true,
    });
    expect(errors, `${viewport.name}: console/page errors`).toEqual([]);
    await context.close();
  }
});

test("G2-06: Sign editing, validation, focus, semantics and reduced motion remain usable", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await addCookieHeader(page.context(), fakeSession);
  await routeProjectSupportReads(page);
  await page.goto(`${baseUrl}/projects/new`);
  await revealMapEditor(page);
  await page.getByRole("button", { name: "Add Sign" }).click();

  const sign = page.locator(".sign-editor-summary", {
    hasText: "Sign 1",
  });
  await expect(sign).toHaveAttribute("aria-expanded", "true");
  const signEditor = page.locator(".sign-editor-overlay");
  for (const control of [
    signEditor.getByRole("textbox", { name: "Name", exact: true }),
    signEditor.getByLabel("Color"),
    signEditor.getByRole("combobox", { name: "Shape" }),
    signEditor.getByRole("checkbox", { name: "Show pin border" }),
    signEditor.getByRole("textbox", { name: "Pin label" }),
  ]) {
    await expect(control).toBeVisible();
    await control.focus();
    await expect(control).toBeFocused();
  }

  await page.getByLabel("Client Name", { exact: false }).fill("");
  await page.getByRole("button", { name: "Create Project" }).click();
  await expect(page.locator(".form-message.error")).toContainText(
    "Complete the required Project fields",
  );
  await expect(
    page.getByLabel("Client Name", { exact: false }),
  ).toBeFocused();

  const semanticFailures = await page.evaluate(() => {
    const failures: string[] = [];
    const headings = document.querySelectorAll("main h1");
    if (headings.length !== 1) failures.push(`H1_COUNT:${headings.length}`);
    const ids = [...document.querySelectorAll<HTMLElement>("[id]")].map(
      (element) => element.id,
    );
    for (const id of new Set(ids)) {
      if (ids.filter((candidate) => candidate === id).length > 1) {
        failures.push(`DUPLICATE_ID:${id}`);
      }
    }
    for (const control of document.querySelectorAll<HTMLElement>(
      "input, select, textarea, button, a[href]",
    )) {
      if (control.getAttribute("aria-hidden") === "true") continue;
      const name =
        control.getAttribute("aria-label") ||
        control.getAttribute("title") ||
        control.closest("label")?.textContent?.trim() ||
        control.textContent?.trim() ||
        "";
      if (!name) failures.push(`UNNAMED:${control.tagName}`);
    }
    return failures;
  });
  expect(semanticFailures).toEqual([]);

  const motion = await page
    .locator(".workspace-skeleton, .project-card")
    .first()
    .evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        animationDuration: style.animationDuration,
        transitionDuration: style.transitionDuration,
      };
    });
  expect(durationMs(motion.animationDuration)).toBeLessThanOrEqual(0.01);
  expect(durationMs(motion.transitionDuration)).toBeLessThanOrEqual(0.01);
});

test("G2-07: Project list exposes loading, empty, filter-empty, error, view and sort states", async ({
  browser,
}) => {
  await verifyProjectListState(browser, "loading");
  await verifyProjectListState(browser, "empty");
  await verifyProjectListState(browser, "error");

  const context = await browser.newContext();
  await addCookieHeader(context, fakeSession);
  const page = await context.newPage();
  await routeProjectList(page, [projectListFixture()]);
  await page.goto(`${baseUrl}/projects`);
  await expect(page.getByRole("listitem")).toHaveCount(1);
  await page
    .getByRole("searchbox", { name: "Search projects" })
    .fill("no match");
  await expect(
    page.getByRole("heading", { name: "No projects match these filters" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(1);
  await page.getByRole("button", { name: "Grid" }).click();
  await expect(page.locator(".project-card-grid")).toBeVisible();
  await page
    .getByRole("combobox", { name: "Sort projects" })
    .selectOption("oldest");
  await expect(page).toHaveURL(/sort=oldest/);
  await context.close();
});

test("G2-08: navigation is four stages before execution and reveals Handoff after agreement", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  await routeWorkspace(page, "preview-riverside", "details_complete");
  await routeProjectSupportReads(page);
  await page.goto(`${baseUrl}/projects/preview-riverside`);
  await expect(page.locator(".project-stage-item > button")).toHaveCount(4);
  await expect(page.locator(".project-stage-mobile button")).toHaveCount(4);
  await expect(page.getByText("Activity", { exact: true })).toHaveCount(0);
  await expect(page.locator("aside:not(.sidebar)")).toHaveCount(0);

  await routeWorkspace(page, "executed", "agreement_executed");
  await page.goto(`${baseUrl}/projects/executed`);
  await expect(page.locator(".project-stage-item > button")).toHaveCount(5);
  await expect(page.locator(".project-stage-mobile button")).toHaveCount(5);
  await page
    .locator(".project-stage-item > button")
    .filter({ hasText: "Handoff" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Production handoff" }),
  ).toBeVisible();
});

async function expectNoHorizontalOverflow(
  page: Page,
  width: number,
  path: string,
) {
  await expect
    .poll(() =>
      page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      })),
    )
    .toEqual({ scrollWidth: width, clientWidth: width });
  expect(
    await page.locator("body").evaluate((body) => body.scrollWidth),
    path,
  ).toBe(width);
}

async function revealMapEditor(page: Page) {
  await page
    .getByLabel("Project Address", { exact: false })
    .fill("1840 Riverside Drive, Austin, TX 78741");
  await expect(page.locator(".sign-editor-overlay")).toBeVisible();
}

async function routeProjectList(
  page: Page,
  projects: readonly Record<string, unknown>[],
) {
  await page.route("**/api/projects?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ projects, nextCursor: null }),
    });
  });
}

async function routeWorkspace(
  page: Page,
  projectId: string,
  milestone: string,
) {
  await page.route(`**/api/projects/${projectId}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: workspaceFixture(projectId, milestone),
      }),
    });
  });
}

async function routeProjectSupportReads(page: Page) {
  await page.route("**/api/organization/surveyors", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ surveyors: [], traceId: "g2-surveyor-roster" }),
    });
  });
  await page.route("**/api/projects/*/mockup", async (route) => {
    const projectId = new URL(route.request().url()).pathname.split("/").at(-2) ?? "1";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: { projectId, organizationId: "7", signs: [] },
      }),
    });
  });
}

function projectListFixture() {
  return {
    id: "preview-riverside",
    client_name: "Northstar Dental Group",
    name: "Riverside monument & channel letters",
    current_milestone: "details_complete",
    address_line_1: "1840 Riverside Drive",
    city: "Austin",
    region: "TX",
    postal_code: "78741",
    sign_count: 1,
    map_count: 1,
    updated_at: "2026-09-18T00:00:00.000Z",
  };
}

async function verifyProjectListState(
  browser: Browser,
  state: "loading" | "empty" | "error",
) {
  const context = await browser.newContext();
  await addCookieHeader(context, fakeSession);
  const page = await context.newPage();
  let release: (() => void) | undefined;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/projects?**", async (route) => {
    if (state === "loading") await blocked;
    await route.fulfill({
      status: state === "error" ? 503 : 200,
      contentType: "application/json",
      headers: { "x-trace-id": `g2-list-${state}` },
      body: JSON.stringify(
        state === "error"
          ? { code: "PROJECT_LIST_UNAVAILABLE" }
          : { projects: [] },
      ),
    });
  });
  const navigation = page.goto(`${baseUrl}/projects`);
  if (state === "loading") {
    await expect(page.getByLabel("Loading project list")).toBeVisible();
    release?.();
    await navigation;
  } else if (state === "empty") {
    await navigation;
    await expect(
      page.getByRole("heading", { name: "No projects yet" }),
    ).toBeVisible();
  } else {
    await navigation;
    await expect(page.locator(".operational-state.error")).toContainText(
      "Projects could not be loaded",
    );
  }
  await context.close();
}

function workspaceFixture(projectId: string, milestone: string) {
  return {
    project: {
      id: projectId,
      organization_id: "7",
      client_name: "Northstar Dental Group",
      name: "Riverside monument & channel letters",
      notes: "Fixture Project",
      origin: "MANUAL",
      current_milestone: milestone,
      version: 1,
    },
    sites: [
      {
        id: "1",
        address_line_1: "1840 Riverside Drive",
        city: "Austin",
        region: "TX",
        postal_code: "78741",
      },
    ],
    contacts: [],
    surveyors: [],
    maps: [{ id: "1", label: "Satellite map", map_type: "SATELLITE" }],
    signs: [],
    opportunityLinks: [],
    stageEvents: [],
  };
}

function durationMs(value: string): number {
  const first = value.split(",")[0]?.trim() ?? "0s";
  return first.endsWith("ms")
    ? Number.parseFloat(first)
    : Number.parseFloat(first) * 1000;
}
