import { expect, test, type Page } from "playwright/test";
import { addCookieHeader, baseUrl } from "./helpers";

const styles = [
  { name: "North", color: "#22C55E", shape: "WALL", label: "N1" },
  { name: "South", color: "#3B82F6", shape: "MONUMENT", label: "S2" },
  { name: "East", color: "#F97316", shape: "PYLON", label: "E3" },
  { name: "West", color: "#FACC15", shape: "DIAMOND", label: "W4" },
];

async function setup(page: Page, surveyComplete = false, staleAppearanceRead = false) {
  await page.setViewportSize({ width: 1600, height: 1280 });
  await addCookieHeader(page.context(), "sb-cqgahycxekkmjgowwldo-auth-token.0=appearance-local-fixture");
  let version = 1;
  const signs = styles.map((sign, index) => ({
    id: String(index + 8), organization_id: "7", name: sign.name,
    color: sign.color, pin_shape: sign.shape, pin_label: sign.label, border: true,
    placements: [{ id: String(index + 20), map_id: "1", x: 0.3 + index * 0.15, y: 0.65 }],
  }));
  const originalSigns = structuredClone(signs);
  let staleReads = 0;
  await page.route("**/api/**", (route) => route.fulfill({ json: { items: [] } }));
  await page.route("https://www.google.com/maps/**", (route) => route.fulfill({ contentType: "text/html", body: "<html><body>Local map test surface</body></html>" }));
  await page.route("**/api/projects/41", (route) => route.fulfill({ json: { workspace: {
    project: { id: "41", organization_id: "7", client_name: "Appearance test", name: "Appearance test", origin: "MANUAL", current_milestone: "details_complete", version },
    sites: [{ id: "1", address_line_1: "100 Congress Avenue", city: "Austin", region: "TX", postal_code: "78701" }],
    maps: [{ id: "1", label: "Satellite map", map_type: "SATELLITE" }],
    signs: staleReads-- > 0 ? originalSigns : signs, contacts: [], surveyors: [], opportunityLinks: [], stageEvents: surveyComplete ? [{ milestone: "survey_complete", metadata: { measurementReference: "Measured reference", conditions: "Survey reviewed" } }] : [],
  } } }));
  const createdAt = "2026-10-06T00:00:00.000Z";
  await page.route("**/api/projects/41/survey-checklist", (route) =>
    route.fulfill({ json: { snapshot: {
      projectId: "41", organizationId: "7", templateKey: "signage.pm.default",
      templateVersion: 1, canEdit: true,
      items: ["facade_type", "power_source", "width"].map((key) => ({
        key, label: key, answerType: "CHECK", checked: surveyComplete,
        answered: surveyComplete, version: surveyComplete ? 1 : 0,
        savedAt: surveyComplete ? createdAt : null,
      })),
    } } }),
  );
  const photo = (signId: string) => ({
    id: String(100 + Number(signId)),
    content_hash: Number(signId).toString(16).repeat(64),
    mime_type: "image/png", width_pixels: 1200, height_pixels: 800, created_at: createdAt,
  });
  let missingLine = false;
  if (surveyComplete) {
    await page.route("**/api/projects/41/assets/**", (route) =>
      route.fulfill({ contentType: "image/png", path: ".scratch/project-detail-reference/neutral-satellite-map.png" }),
    );
    await page.route("**/api/projects/41/survey-photos/*", (route) => {
      const snapshot = signs.map(({ id: signId }) => {
        const { id, content_hash: contentHash } = photo(signId);
        return { id: signId, photos: [{
          id, originalPhotoVersionId: id, signId, stateVersion: 1,
          original: { contentHash }, current: { contentHash }, note: "",
          measurements: missingLine && signId === "8" ? [] : [{
            key: "11111111-1111-4111-8111-111111111111", dimensionKind: "WIDTH",
            startX: 0.1, startY: 0.2, endX: 0.8, endY: 0.2,
            realLengthInches: 120, coreMeasurement: true, note: "",
          }],
        }] };
      });
      return route.fulfill({ json: { workspace: { projectId: "41", signs: snapshot } } });
    });
  }
  // A different response order must not assign one Sign's appearance to another.
  await page.route("**/api/projects/41/mockup", (route) => route.fulfill({ json: { workspace: {
    projectId: "41", organizationId: "7",
    signs: [...signs].reverse().map((sign) => ({
      id: sign.id, name: sign.name, photos: surveyComplete ? [photo(sign.id)] : [],
      measurements: [], artworks: [], cleanups: [], concepts: [],
    })),
  } } }));
  let releaseSave: (() => void) | undefined;
  let holdSave = true;
  const barrier = new Promise<void>((resolve) => { releaseSave = resolve; });
  await page.route("**/api/projects/41/signs/*", async (route) => {
    if (holdSave) await barrier;
    const sign = signs.find((item) => item.id === route.request().url().split("/").at(-1));
    const input = route.request().postDataJSON();
    if (sign) Object.assign(sign, { name: input.name, color: input.color, pin_shape: input.pinShape, border: input.border, pin_label: input.pinLabel });
    if (staleAppearanceRead) staleReads = 1;
    await route.fulfill({ json: { result: { signId: sign?.id, resultingVersion: ++version } } });
  });
  await page.goto(`${baseUrl}/projects/41`);
  await expect(page.getByRole("heading", { name: "Mockups", exact: true })).toBeVisible();
  return Object.assign(
    () => { holdSave = false; releaseSave?.(); },
    { removeCoreLine: () => { missingLine = true; } },
  );
}

test("Project header controls align to the right edge of the stage card", async ({ page }) => {
  await setup(page);
  const stage = await page.locator(".project-stage-nav").boundingBox();
  const actions = await page.getByRole("button", { name: "Project actions", exact: true }).boundingBox();
  expect(Math.abs((stage!.x + stage!.width) - (actions!.x + actions!.width))).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "Project status", exact: true }).click();
  await expect(page.getByRole("menu", { name: "Project status options" })).toBeVisible();
});

test("Project Details alone shows the three downstream prerequisites", async ({ page }) => {
  await setup(page);
  await expect(page.locator(".project-stage-copy small")).toHaveText([
    "4 active locations", "Ready for survey", "Complete survey first", "Needs mockup",
  ]);
});

test("Map markers use the same label size for all four shapes", async ({ page }) => {
  await setup(page);
  const labels = page.locator(".sign-map-pin-marker > span");
  await expect(labels).toHaveCount(4);
  const fonts = await labels.evaluateAll((elements) => elements.map((element) => getComputedStyle(element).fontSize));
  expect(new Set(fonts).size).toBe(1);
});

test("Active Sign count updates immediately on adding and removing a draft Sign", async ({ page }) => {
  await setup(page);
  const details = page.locator(".project-stage-copy small").first();
  await expect(details).toHaveText("4 active locations");
  await page.getByRole("button", { name: "Add Sign", exact: true }).click();
  await expect(details).toHaveText("5 active locations");
  await page.getByLabel("Sign name for Sign 5").press("Enter");
  await page.getByRole("button", { name: "Focus Sign 5", exact: true }).hover();
  await page.getByRole("button", { name: "Delete Sign 5", exact: true }).click();
  await page.getByRole("dialog", { name: "Delete Sign 5?" }).getByRole("button", { name: "Delete Sign", exact: true }).click();
  await expect(details).toHaveText("4 active locations");
});

for (const complete of [false, true]) {
  test(`Survey ${complete ? "complete" : "in progress"} menu and primary action use the actual saved state`, async ({ page }) => {
    await setup(page, complete);
    await expect(page.getByRole("button", { name: "Project status", exact: true }))
      .toContainText(complete ? "Survey Complete" : "Needs Survey");
    const stage = page.locator(".project-stage-item").filter({ has: page.locator(".stage-menu-survey") });
    await stage.locator(":scope > button").focus();
    const menu = page.getByRole("menu", { name: "Site Survey actions" });
    await expect(menu.getByRole("menuitem")).toHaveText(complete
      ? ["View Survey Results", "Edit Survey", "Edit Survey Checklist"]
      : ["Continue Survey", "Review Draft", "Edit Survey Checklist"]);
    const primary = page.locator("#site-survey .reference-section-actions .button.primary");
    await expect(primary).toHaveText(complete ? "View Survey Results" : "Continue Survey");
    await page.locator(".workspace-project-header").screenshot({ path: `.scratch/phase-2-project-dual-entry/visuals/project-header-${complete ? "complete" : "draft"}.png` });
    await menu.screenshot({ path: `.scratch/phase-2-project-dual-entry/visuals/survey-menu-${complete ? "complete" : "draft"}.png` });
    await page.locator("#site-survey").screenshot({ path: `.scratch/phase-2-project-dual-entry/visuals/survey-card-${complete ? "complete" : "draft"}.png` });
    await primary.click();
    await expect(page).toHaveURL(/stage=survey/);
  });
}

test("an unplaced map draft keeps saved status; removing core evidence revokes Survey across views", async ({ page }) => {
  const fixture = await setup(page, true);
  const status = page.getByRole("button", { name: "Project status", exact: true });
  await expect(status).toContainText("Survey Complete");
  await page.getByRole("button", { name: "Add Sign", exact: true }).click();
  await expect(page.locator(".project-stage-copy small").first()).toHaveText("5 active locations");
  await expect(status).toContainText("Survey Complete");
  await page.locator("#site-survey .reference-section-actions .button.primary").click();
  const survey = page.getByTestId("project-survey-drilldown");
  await expect(survey).toContainText("Project status: Survey Complete");
  fixture.removeCoreLine();
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("signflow:project-artifacts-changed", {
    detail: { version: 1, projectId: "41" },
  })));
  await expect(survey).toContainText("Project status: Survey in Progress");
  await expect(survey.locator('[data-sign-id="8"]')).toContainText("Needs calibration");
  await page.getByRole("button", { name: "Back to Project", exact: true }).click();
  await expect(status).toContainText("Survey in Progress");
  await expect(page.locator(".project-stage-copy small").nth(2)).toHaveText("Complete survey first");
  await expect(page.locator("#site-survey .reference-survey-pills")).toContainText("Signs 3/4");
});

async function expectAppearance(page: Page, name: string, shape: string, color: string, label: string, border = "true") {
  const item = page.locator(".reference-mockup-item").filter({ has: page.locator(".reference-mockup-empty-label strong", { hasText: name }) });
  const icons = [
    item.locator(".reference-mockup-empty-label .sign-pin-icon"),
    page.locator(`#project-stage-menu-mockups [data-sign-id="${styles.findIndex((sign) => sign.name === name) + 8}"] .sign-pin-icon`),
  ];
  for (const icon of icons) {
    await expect(icon).toHaveAttribute("data-shape", shape.toLowerCase());
    await expect(icon).toHaveAttribute("data-border", border);
    await expect(icon).toHaveCSS("color", color);
    await expect(icon).toHaveText(label);
  }
}

test("Sign appearance follows identity in Mockups list and stage menu", async ({ page }) => {
  await setup(page);
  const colors = ["rgb(34, 197, 94)", "rgb(59, 130, 246)", "rgb(249, 115, 22)", "rgb(250, 204, 21)"];
  for (const [index, sign] of styles.entries()) {
    await expectAppearance(page, sign.name, sign.shape, colors[index]!, sign.label);
  }
});

test("Sign appearance updates before save response and survives reload", async ({ page }) => {
  const release = await setup(page);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.getByRole("button", { name: "Focus North", exact: true }).hover();
  await page.getByRole("button", { name: "Edit North", exact: true }).click();
  await page.getByRole("button", { name: "Use #3B82F6 for North", exact: true }).click();
  await page.getByRole("button", { name: "Diamond shape for North", exact: true }).click();
  await page.getByRole("switch", { name: "Hide outline for North" }).click();
  await expectAppearance(page, "North", "DIAMOND", "rgb(59, 130, 246)", "N1", "false");
  release();
  await expect(page.locator(".sign-location-save-status")).toContainText("North saved.");
  await page.reload();
  await expectAppearance(page, "North", "DIAMOND", "rgb(59, 130, 246)", "N1", "false");
  expect(errors).toEqual([]);
});

test("A stale workspace response cannot revert saved Sign appearance or remove an unplaced draft", async ({ page }) => {
  const release = await setup(page, false, true);
  release();
  await page.getByRole("button", { name: "Add Sign", exact: true }).click();
  await page.getByLabel("Sign name for Sign 5").press("Enter");
  await page.getByRole("button", { name: "Focus North", exact: true }).hover();
  await page.getByRole("button", { name: "Edit North", exact: true }).click();
  const refreshed = page.waitForResponse((response) => response.url().endsWith("/api/projects/41") && response.request().method() === "GET");
  await page.getByRole("button", { name: "Use #3B82F6 for North", exact: true }).click();
  await refreshed;
  await expect(page.locator(".sign-location-save-status")).toContainText("North saved.");
  await expectAppearance(page, "North", "WALL", "rgb(59, 130, 246)", "N1");
  await expect(page.locator(".project-stage-copy small").first()).toHaveText("5 active locations");
  await expect(page.getByRole("button", { name: "Focus Sign 5", exact: true })).toBeVisible();
  // Unplaced drafts are visible for planning but cannot start work for a nonexistent persisted Sign.
  await expect(page.getByRole("menuitem", { name: "New mockup for Sign 5", exact: true })).toHaveCount(0);
  const draft = page.locator(".reference-mockup-item").filter({ hasText: "Sign 5" });
  await expect(draft).toContainText("Sign not saved yet");
  await expect(draft.locator("a, button:enabled")).toHaveCount(0);
});

test("Sign appearance and drafts survive a stage switch while a save is pending", async ({ page }) => {
  const release = await setup(page, false, true);
  const writes: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "PATCH" && request.url().endsWith("/api/projects/41/signs/8")) writes.push(request.postData() ?? "");
  });
  await page.getByRole("button", { name: "Add Sign", exact: true }).click();
  await page.getByLabel("Sign name for Sign 5").press("Enter");
  await page.getByRole("button", { name: "Focus North", exact: true }).hover();
  await page.getByRole("button", { name: "Edit North", exact: true }).click();
  await page.getByRole("button", { name: "Use #3B82F6 for North", exact: true }).click();
  await expectAppearance(page, "North", "WALL", "rgb(59, 130, 246)", "N1");

  await page.locator("#site-survey .reference-section-actions .button.primary").click();
  await expect(page).toHaveURL(/stage=survey/);
  const menuIcon = page.locator('#project-stage-menu-mockups [data-sign-id="8"] .sign-pin-icon');
  await expect(menuIcon).toHaveCSS("color", "rgb(59, 130, 246)");
  await expect(page.locator(".project-stage-copy small").first()).toHaveText("5 active locations");
  await expect(page.getByRole("menuitem", { name: "New mockup for Sign 5", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Focus North", exact: true })).toBeHidden();
  await expect(page.locator(".sign-map-palette")).toHaveAttribute("data-editing", "false");

  const refreshed = page.waitForResponse((response) => response.url().endsWith("/api/projects/41") && response.request().method() === "GET");
  release();
  await refreshed;
  await expect(menuIcon).toHaveCSS("color", "rgb(59, 130, 246)");
  await page.getByRole("button", { name: "Back to Project", exact: true }).click();
  await expect(page.getByRole("button", { name: "Focus North", exact: true })).toBeVisible();
  await expectAppearance(page, "North", "WALL", "rgb(59, 130, 246)", "N1");
  await expect(page.getByRole("button", { name: "Focus Sign 5", exact: true })).toBeVisible();
  expect(writes).toHaveLength(1);
});

test("Four Sign shapes keep comparable size, centered labels and responsive layout", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await setup(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [width, height] of [[1440, 900], [1280, 720], [768, 1024], [390, 844], [360, 800]]) {
    await page.setViewportSize({ width: width!, height: height! });
    const icons = page.locator(".reference-mockup-item .reference-mockup-empty-label .sign-pin-icon");
    await expect(icons).toHaveCount(4);
    const geometry = await icons.evaluateAll((elements) => elements.map((element) => {
      const box = element.getBoundingClientRect();
      const text = element.querySelector("span")!.getBoundingClientRect();
      const graphic = element.querySelector("svg > *")?.getBoundingClientRect();
      return {
        width: box.width, height: box.height,
        dx: text.x + text.width / 2 - (box.x + box.width / 2),
        dy: text.y + text.height / 2 - (box.y + box.height * (element.getAttribute("data-shape") === "wall" ? 0.38 : 0.5)),
        graphicSize: graphic ? Math.max(graphic.width, graphic.height) : box.height * 112 / 100 * 160 / 192,
      };
    }));
    for (const icon of geometry) {
      expect(Math.abs(icon.width - icon.height)).toBeLessThan(1);
      expect(Math.abs(icon.dx)).toBeLessThan(1);
      expect(Math.abs(icon.dy)).toBeLessThan(1);
    }
    const extents = geometry.map((icon) => icon.graphicSize);
    expect(Math.max(...extents) / Math.min(...extents)).toBeLessThan(1.15);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await page.locator("#mockups").screenshot({ path: `.scratch/phase-2-project-dual-entry/visuals/sign-appearance-${width}x${height}.png` });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator(".project-stage-item").filter({ has: page.locator(".stage-menu-mockups") }).locator(":scope > button").focus();
  const stageMenu = page.getByRole("menu", { name: "Sign Mockups actions" });
  await expect(stageMenu).toBeVisible();
  await stageMenu.screenshot({ path: ".scratch/phase-2-project-dual-entry/visuals/sign-appearance-stage-menu.png" });
  expect(errors).toEqual([]);
});
