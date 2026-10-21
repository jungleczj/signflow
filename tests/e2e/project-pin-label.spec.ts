import { expect, test, type Page } from "playwright/test";
import { addCookieHeader, baseUrl } from "./helpers";

async function openProject(page: Page, includeSecondSign = false, color = "#22C55E") {
  await page.setViewportSize({ width: 1440, height: 900 });
  await addCookieHeader(page.context(), "sb-cqgahycxekkmjgowwldo-auth-token.0=pin-label-local-fixture");
  let version = 1;
  let saveCount = 0;
  const sign = {
    id: "8",
    organization_id: "7",
    name: "North",
    color,
    pin_shape: "WALL",
    pin_label: "N1",
    border: true,
    placements: [{ id: "20", map_id: "1", x: 0.3, y: 0.65 }],
  };
  const signs = includeSecondSign ? [sign, { ...sign, id: "9", name: "South", pin_label: "S2", placements: [{ id: "21", map_id: "1", x: 0.7, y: 0.65 }] }] : [sign];
  await page.route("**/api/**", (route) => route.fulfill({ json: { items: [] } }));
  await page.route("https://www.google.com/maps/**", (route) => route.fulfill({ contentType: "text/html", body: "<html><body>Local map test surface</body></html>" }));
  await page.route("**/api/projects/41", (route) => route.fulfill({ json: { workspace: {
    project: { id: "41", organization_id: "7", client_name: "Pin label test", name: "Pin label test", origin: "MANUAL", current_milestone: "details_complete", version },
    sites: [{ id: "1", address_line_1: "100 Congress Avenue", city: "Austin", region: "TX", postal_code: "78701" }],
    maps: [{ id: "1", label: "Satellite map", map_type: "SATELLITE" }],
    signs, contacts: [], surveyors: [], opportunityLinks: [], stageEvents: [],
  } } }));
  await page.route("**/api/projects/41/mockup", (route) => route.fulfill({ json: { workspace: {
    projectId: "41", organizationId: "7",
    signs: [{ id: sign.id, name: sign.name, photos: [], measurements: [], artworks: [], cleanups: [], concepts: [] }],
  } } }));
  await page.route("**/api/projects/41/signs/8", (route) => {
    const input = route.request().postDataJSON();
    saveCount += 1;
    Object.assign(sign, { name: input.name, color: input.color, pin_shape: input.pinShape, border: input.border, pin_label: input.pinLabel });
    return route.fulfill({ json: { result: { signId: sign.id, resultingVersion: ++version } } });
  });
  await page.goto(`${baseUrl}/projects/41`);
  await expect(page.getByRole("button", { name: "Focus North" })).toBeVisible();
  return { sign, saveCount: () => saveCount };
}

test("double clicking a Sign's leading pin label saves it for the map and downstream views", async ({ page }) => {
  const fixture = await openProject(page);
  const row = page.getByRole("button", { name: "Focus North" });
  await row.locator(".sign-map-palette-pin").dblclick();
  const editor = page.getByRole("textbox", { name: "Pin label for North" });
  await expect(editor).toBeFocused();
  const iconBounds = await page.locator(".sign-map-palette-item.editing .sign-map-palette-row").boundingBox();
  const editorBounds = await editor.boundingBox();
  if (!iconBounds || !editorBounds) throw new Error("Inline pin label bounds were unavailable");
  // The blue-box-sized leading cell becomes the field, not a new right-hand field.
  expect(editorBounds.width).toBeCloseTo(44, 0);
  expect(editorBounds.height).toBeCloseTo(44, 0);
  expect(editorBounds.x).toBeGreaterThanOrEqual(iconBounds.x - 1);
  expect(editorBounds.y).toBeGreaterThanOrEqual(iconBounds.y - 1);
  expect(editorBounds.x + editorBounds.width).toBeLessThanOrEqual(iconBounds.x + iconBounds.width + 1);
  expect(editorBounds.y + editorBounds.height).toBeLessThanOrEqual(iconBounds.y + iconBounds.height + 1);
  expect(await editor.evaluate((input) => Boolean(input.closest('button, [aria-hidden="true"]')))).toBe(false);
  await editor.fill("W7");
  const palette = page.locator(".sign-map-palette");
  const paletteBounds = await palette.boundingBox();
  if (!paletteBounds) throw new Error("Sign palette bounds were unavailable");
  await page.mouse.move(paletteBounds.x + 15, paletteBounds.y + 15);
  await editor.press("Enter");

  await expect(editor).toHaveCount(0);
  await expect(palette).toHaveAttribute("data-open", "false");
  await expect.poll(() => palette.evaluate((element) => Math.round(element.getBoundingClientRect().width))).toBe(38);
  expect(await palette.evaluate((element) => element.matches(":hover"))).toBe(true);
  await page.mouse.move(paletteBounds.x + 420, paletteBounds.y + 120);
  await expect.poll(() => palette.evaluate((element) => Math.round(element.getBoundingClientRect().width))).toBe(38);
  expect(await palette.evaluate((element) => element.matches(":hover"))).toBe(false);
  await expect(row.locator(".sign-map-palette-pin")).toHaveText("W7");
  await expect(page.getByRole("button", { name: "North pin" }).locator(".sign-pin-icon")).toHaveText("W7");
  await expect(page.locator(".reference-mockup-item header .sign-pin-icon")).toHaveText("W7");
  await expect(page.locator('#project-stage-menu-mockups [data-sign-id="8"] .sign-pin-icon')).toHaveText("W7");
  await expect.poll(fixture.saveCount).toBe(1);
  expect(fixture.sign.pin_label).toBe("W7");

  await page.reload();
  await expect(page.getByRole("button", { name: "Focus North" }).locator(".sign-map-palette-pin")).toHaveText("W7");
});

test("F2 opens the label editor and Escape discards the edit", async ({ page }) => {
  const fixture = await openProject(page);
  const row = page.getByRole("button", { name: "Focus North" });
  await row.focus();
  await row.press("F2");
  const editor = page.getByRole("textbox", { name: "Pin label for North" });
  await expect(editor).toBeFocused();
  await editor.fill("X9");
  await editor.press("Escape");

  await expect(editor).toHaveCount(0);
  await expect(row.locator(".sign-map-palette-pin")).toHaveText("N1");
  expect(fixture.saveCount()).toBe(0);
});

test("blank pin labels stay in the editor without saving", async ({ page }) => {
  const fixture = await openProject(page);
  await page.getByRole("button", { name: "Focus North" }).focus();
  await page.getByRole("button", { name: "Focus North" }).press("F2");
  const editor = page.getByRole("textbox", { name: "Pin label for North" });
  await editor.fill("   ");
  await editor.press("Enter");

  await expect(editor).toBeVisible();
  await expect(editor).toBeFocused();
  expect(await editor.evaluate((input: HTMLInputElement) => input.validity.patternMismatch)).toBe(true);
  await expect(page.getByRole("button", { name: "North pin" }).locator(".sign-pin-icon")).toHaveText("N1");
  expect(fixture.saveCount()).toBe(0);
});

test("an unselected Sign can be double clicked to edit its pin label", async ({ page }) => {
  await openProject(page, true);
  await page.getByRole("button", { name: "Focus South", exact: true }).click();
  const north = page.getByRole("button", { name: "Focus North", exact: true });
  await expect(north).toHaveAttribute("aria-pressed", "false");
  await north.locator(".sign-map-palette-pin").dblclick();
  await expect(page.getByRole("textbox", { name: "Pin label for North" })).toBeFocused();
});

test("white pin labels remain readable with a visible in-place editing focus", async ({ page }) => {
  await openProject(page, false, "#FFFFFF");
  const row = page.getByRole("button", { name: "Focus North", exact: true });
  await row.locator(".sign-map-palette-pin").dblclick();
  const editor = page.getByRole("textbox", { name: "Pin label for North" });
  await expect(editor).toBeFocused();
  await expect(editor).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(editor).toHaveCSS("border-top-style", "solid");
  expect(await editor.evaluate((element) => parseFloat(getComputedStyle(element).borderTopWidth))).toBeGreaterThan(0);
  await editor.press("Escape");
  await expect(row.locator(".sign-pin-icon > span")).toHaveCSS("color", "rgb(23, 23, 23)");
});

test("inline pin label stays centered inside every shape at five viewport sizes", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await openProject(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [width, height, shape] of [
    [1440, 900, "Wall"], [1280, 720, "Pylon"], [768, 1024, "Monument"],
    [390, 844, "Diamond"], [360, 800, "Wall"],
  ] as const) {
    await page.setViewportSize({ width, height });
    const row = page.getByRole("button", { name: "Focus North", exact: true });
    await row.hover();
    await page.getByRole("button", { name: "Edit North", exact: true }).click();
    await page.getByRole("button", { name: `${shape} shape for North`, exact: true }).click();
    await row.locator(".sign-map-palette-pin").dblclick();
    const editor = page.getByRole("textbox", { name: "Pin label for North" });
    await expect(editor).toBeFocused();
    const icon = page.locator(".sign-map-palette-item.editing .sign-map-palette-row");
    const iconBox = await icon.boundingBox();
    const inputBox = await editor.boundingBox();
    if (!iconBox || !inputBox) throw new Error("Inline marker geometry unavailable");
    expect(Math.abs(inputBox.x + inputBox.width / 2 - iconBox.x - iconBox.width / 2)).toBeLessThan(1);
    expect(Math.abs(inputBox.y + inputBox.height / 2 - iconBox.y - iconBox.height / 2)).toBeLessThan(1);
    expect(inputBox.width).toBeCloseTo(44, 0);
    expect(inputBox.height).toBeCloseTo(44, 0);
    await expect(editor).toHaveCSS("text-align", "center");
    await expect(page.locator(".sign-map-inline-editor").getByRole("textbox")).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await page.locator(".sign-map-palette").screenshot({ path: `.scratch/phase-2-project-dual-entry/visuals/inline-pin-label-${width}x${height}.png` });
    await editor.press("Escape");
    await expect(row).toBeFocused();
  }
  expect(errors).toEqual([]);
});

test("New Project sends the edited pin label in its create command", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await addCookieHeader(page.context(), "sb-cqgahycxekkmjgowwldo-auth-token.0=pin-label-local-fixture");
  await page.route("**/api/**", (route) => route.fulfill({ json: { items: [] } }));
  await page.route("https://www.google.com/maps/**", (route) => route.fulfill({ contentType: "text/html", body: "<html><body>Local map test surface</body></html>" }));
  await page.route("**/api/organization/surveyors", (route) => route.fulfill({ json: { surveyors: [] } }));
  await page.route("**/api/project-addresses/autocomplete", (route) => route.fulfill({ json: { suggestions: [{ placeId: "place-100", label: "100 Congress Ave, Austin, TX, USA", primaryText: "100 Congress Ave", secondaryText: "Austin, TX, USA" }] } }));
  await page.route("**/api/project-addresses/resolve", (route) => route.fulfill({ json: { address: { placeId: "place-100", formattedAddress: "100 Congress Ave, Austin, TX 78701", addressLine1: "100 Congress Ave", city: "Austin", region: "TX", postalCode: "78701", countryCode: "US", latitude: 30.2649, longitude: -97.7466 } } }));
  let createCommand: Record<string, unknown> | null = null;
  await page.route("**/api/projects", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    createCommand = route.request().postDataJSON() as Record<string, unknown>;
    return route.fulfill({ status: 201, json: { projectId: "77", replayed: false, traceId: "trace-pin-label" } });
  });
  await page.route("**/api/projects/77", (route) => route.fulfill({ json: { workspace: { project: { id: "77", organization_id: "7", client_name: "Newco", name: "Newco's Project", origin: "MANUAL", current_milestone: "details_complete", version: 1 }, sites: [], maps: [], signs: [], contacts: [], surveyors: [], opportunityLinks: [], stageEvents: [] } } }));

  await page.goto(`${baseUrl}/projects/new`);
  await page.getByLabel("Client Name", { exact: false }).fill("Newco");
  await page.getByRole("combobox", { name: "Project Address", exact: true }).fill("100 Cong");
  await page.getByRole("option", { name: /100 Congress Ave.*Austin/ }).click();
  const row = page.getByRole("button", { name: "Focus Sign 1" });
  await expect(row).toBeVisible();
  await row.locator(".sign-map-palette-pin").dblclick();
  const editor = page.getByRole("textbox", { name: "Pin label for Sign 1" });
  await editor.fill("A2");
  await editor.press("Enter");
  await expect(row.locator(".sign-map-palette-pin")).toHaveText("A2");
  await page.getByRole("button", { name: "Create Project" }).click();

  await expect.poll(() => createCommand).not.toBeNull();
  expect(createCommand).toMatchObject({ verticalPayload: { signs: [{ pinLabel: "A2" }] } });
});
