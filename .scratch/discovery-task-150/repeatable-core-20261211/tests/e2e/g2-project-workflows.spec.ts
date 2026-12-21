import { expect, test, type Page } from "playwright/test";
import { readFile } from "node:fs/promises";

import { opportunityTestRecord } from "../../apps/web/app/opportunities/opportunity.test-fixture";
import { addCookieHeader, baseUrl } from "./helpers";

const fakeSession =
  "sb-cqgahycxekkmjgowwldo-auth-token.0=g2-local-ui-fixture";

async function expectCompactMapControls(page: Page): Promise<void> {
  const [paletteBox, addMapBox, mapTabBox, fullscreenBox, zoomBox] =
    await Promise.all([
      page.locator(".sign-map-palette").boundingBox(),
      page.getByRole("button", { name: "Add map or Sign" }).boundingBox(),
      page
        .locator(".sign-map-toolbar .map-tabs, .overview-map-toolbar .overview-map-tabs")
        .boundingBox(),
      page.getByRole("button", { name: "View map fullscreen" }).boundingBox(),
      page
        .locator(".overview-map-navigation .overview-map-zoom-control")
        .boundingBox(),
    ]);
  expect(paletteBox).not.toBeNull();
  expect(addMapBox).not.toBeNull();
  expect(mapTabBox).not.toBeNull();
  expect(fullscreenBox).not.toBeNull();
  expect(zoomBox).not.toBeNull();
  const compactSize = zoomBox?.width ?? 0;
  expect(Math.abs((paletteBox?.width ?? 0) - compactSize)).toBeLessThanOrEqual(1);
  expect(Math.abs((addMapBox?.height ?? 0) - compactSize)).toBeLessThanOrEqual(1);
  expect(Math.abs((mapTabBox?.height ?? 0) - compactSize)).toBeLessThanOrEqual(1);
  expect(Math.abs((fullscreenBox?.height ?? 0) - compactSize)).toBeLessThanOrEqual(1);
  expect(
    Math.abs((fullscreenBox?.width ?? 0) - (fullscreenBox?.height ?? 0)),
  ).toBeLessThanOrEqual(1);
}

test("G2-01: manual Project creation enters and reopens the same workspace", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  await routeProjectWorkspace(page, "41");
  let createCount = 0;
  await page.route("**/api/projects", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    createCount += 1;
    const input = route.request().postDataJSON() as {
      origin?: string;
      project?: { name?: string };
    };
    expect(input.origin).toBe("MANUAL");
    expect(input.project?.name).toBe("Northstar Dental Group's Project");
    expect(route.request().headers()["idempotency-key"]).toMatch(
      /^project-manual:v1:/,
    );
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      headers: { "x-trace-id": "g2-manual-create" },
      body: JSON.stringify({
        projectId: "41",
        replayed: false,
        traceId: "g2-manual-create",
      }),
    });
  });

  await page.goto(`${baseUrl}/projects/new`);
  await page.getByLabel("Client Name", { exact: false }).fill("Northstar Dental Group");
  await page.getByLabel("Project Address", { exact: false }).fill("1840 Riverside Drive, Austin, TX 78741");
  await page.getByRole("button", { name: "Create Project" }).click();
  await expect(page).toHaveURL(/\/projects\/41$/);
  await expect(
    page.getByRole("heading", {
      name: "Riverside monument & channel letters",
    }),
  ).toBeVisible();
  expect(createCount).toBe(1);

  await page.reload();
  await expect(
    page.getByRole("heading", {
      name: "Riverside monument & channel letters",
    }),
  ).toBeVisible();
  expect(createCount).toBe(1);
});

test("G2-01A: Add Map uploads the selected image and reopens its Sign placements", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  const assetHash = "a".repeat(64);
  const tinyPng = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64",
  );
  let uploaded = false;
  let createdInput: Record<string, unknown> | null = null;
  await page.route("**/api/projects/map-assets", async (route) => {
    uploaded = true;
    expect(route.request().method()).toBe("POST");
    expect(route.request().headers()["content-type"]).toContain(
      "multipart/form-data",
    );
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      headers: { "x-trace-id": "g2-map-upload" },
      body: JSON.stringify({
        assetHash,
        replayed: false,
        traceId: "g2-map-upload",
      }),
    });
  });
  await page.route("**/api/projects/44/maps/4/asset", async (route) => {
    await route.fulfill({ status: 200, contentType: "image/png", body: tinyPng });
  });
  await page.route("**/api/projects/44", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ workspace: mapWorkspaceFixture("44", assetHash) }),
    });
  });
  await page.route("**/api/projects", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    createdInput = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ projectId: "44", replayed: false }),
    });
  });

  await page.goto(`${baseUrl}/projects/new`);
  await page.getByLabel("Client Name", { exact: false }).fill("Real client input");
  await page.getByLabel("Project Address", { exact: false }).fill("100 Congress Avenue, Austin, TX 78701");
  await page.getByLabel("Import floor plan or interior map").setInputFiles({
    name: "lobby-floor-plan.png",
    mimeType: "image/png",
    buffer: tinyPng,
  });
  await expect(page.getByRole("tab", { name: "lobby-floor-plan" })).toBeVisible();
  const addMapButton = page.getByRole("button", { name: "Add map or Sign" });
  await addMapButton.hover();
  const addSignMenuItem = page.getByRole("menuitem", { name: "Add Sign" });
  await expect(addSignMenuItem).toBeVisible();
  await expect(addSignMenuItem.locator("svg")).toHaveCount(1);
  await addMapButton.focus();
  await addSignMenuItem.click();
  const canvas = page.locator(".project-map-canvas");
  const canvasBox = await canvas.boundingBox();
  expect(canvasBox).not.toBeNull();
  await canvas.click({
    position: {
      x: Math.floor((canvasBox?.width ?? 1) * 0.8),
      y: Math.floor((canvasBox?.height ?? 1) * 0.75),
    },
  });
  await expect(page.getByRole("button", { name: "Sign 2 pin" })).toBeVisible();
  await page.getByRole("button", { name: "Create Project" }).click();

  await expect(page).toHaveURL(/\/projects\/44$/);
  expect(uploaded).toBe(true);
  expect(createdInput).toMatchObject({
    maps: expect.arrayContaining([
      expect.objectContaining({
        type: "FLOOR_PLAN",
        label: "lobby-floor-plan",
        assetHash,
      }),
    ]),
    verticalPayload: {
      signs: expect.arrayContaining([
        expect.objectContaining({
          placements: [expect.objectContaining({ x: expect.any(Number), y: expect.any(Number) })],
        }),
      ]),
    },
  });
  await page.getByRole("tab", { name: "Lobby floor plan" }).click();
  await expect(page.locator(".project-map-canvas.uploaded-map")).toBeVisible();
  await expect(page.locator(".overview-map-viewport")).toHaveAttribute(
    "style",
    /\/api\/projects\/44\/maps\/4\/asset/,
  );
  const reopenedPin = page.locator('.map-pin.sign-map-pin[aria-label="Lobby sign pin"]');
  await expect(reopenedPin).toHaveCount(1);
  await expect(reopenedPin).toHaveAttribute("style", /left: 80%; top: 75%/);
});

test("G2-01B: dragging a persisted Sign saves and survives Project refresh", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  let version = 1;
  let placement = { x: 0.34, y: 0.41 };
  let savedPlacement: { x: number; y: number } | null = null;
  const projectId = "45";

  await page.route(`**/api/projects/${projectId}`, async (route) => {
    const workspace = workspaceFixture(projectId);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: {
          ...workspace,
          project: { ...workspace.project, version },
          signs: [
            {
              id: "8",
              organization_id: "7",
              name: "Main sign",
              color: "#DC2626",
              pin_shape: "WALL",
              pin_label: "S1",
              show_border: true,
              placements: [
                {
                  id: "9",
                  organization_id: "7",
                  map_id: "1",
                  x: placement.x,
                  y: placement.y,
                },
              ],
            },
          ],
        },
      }),
    });
  });
  await page.route(
    `**/api/projects/${projectId}/signs/8/placement`,
    async (route) => {
      expect(route.request().method()).toBe("PATCH");
      const input = route.request().postDataJSON() as {
        expectedVersion: number;
        mapId: string;
        x: number;
        y: number;
      };
      expect(input.expectedVersion).toBe(version);
      expect(input.mapId).toBe("1");
      expect(route.request().headers()["idempotency-key"]).toMatch(
        /^project-sign-placement:v1:/,
      );
      version += 1;
      placement = { x: input.x, y: input.y };
      savedPlacement = placement;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          result: {
            projectId,
            signId: "8",
            mapId: "1",
            resultingVersion: version,
            replayed: false,
          },
        }),
      });
    },
  );

  await page.goto(`${baseUrl}/projects/${projectId}`);
  const map = page.locator(".project-map-canvas");
  const pin = page.getByRole("button", { name: "Main sign pin" });
  await expect(pin).toBeVisible();
  await expectCompactMapControls(page);
  const mapBox = await map.boundingBox();
  const pinBox = await pin.boundingBox();
  expect(mapBox).not.toBeNull();
  expect(pinBox).not.toBeNull();
  await page.mouse.move(
    (pinBox?.x ?? 0) + (pinBox?.width ?? 0) / 2,
    (pinBox?.y ?? 0) + (pinBox?.height ?? 0) / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    (mapBox?.x ?? 0) + (mapBox?.width ?? 1) * 0.72,
    (mapBox?.y ?? 0) + (mapBox?.height ?? 1) * 0.64,
    { steps: 8 },
  );
  await page.mouse.up();

  await expect.poll(() => savedPlacement).not.toBeNull();
  expect(savedPlacement?.x).toBeGreaterThan(0.65);
  expect(savedPlacement?.y).toBeGreaterThan(0.55);
  await expect(page.getByRole("status")).toContainText(
    "Main sign moved to",
  );

  await page.reload();
  await expect(pin).toBeVisible();
  const reopenedPosition = await pin.evaluate((element: HTMLElement) => ({
    x: Number.parseFloat(element.style.left) / 100,
    y: Number.parseFloat(element.style.top) / 100,
  }));
  // CSSOM serializes percentages to fewer digits than JavaScript multiplication.
  // Compare the coordinates, not the representation of a binary float.
  expect(reopenedPosition.x).toBeCloseTo(savedPlacement?.x ?? 0, 6);
  expect(reopenedPosition.y).toBeCloseTo(savedPlacement?.y ?? 0, 6);
});

test("G2-01B1: a failed placement keeps the dragged coordinate for an explicit retry", async ({ page }) => {
  await addCookieHeader(page.context(), fakeSession);
  const projectId = "453";
  let version = 1;
  let placement = { x: 0.34, y: 0.41 };
  let failedInput: { x: number; y: number } | null = null;
  let attempts = 0;
  await page.route(`**/api/projects/${projectId}`, async (route) => {
    const workspace = workspaceFixture(projectId);
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      workspace: { ...workspace, project: { ...workspace.project, version }, signs: [{
        id: "8", organization_id: "7", name: "Main sign", color: "#DC2626",
        pin_shape: "WALL", pin_label: "S1", show_border: true,
        placements: [{ id: "9", organization_id: "7", map_id: "1", ...placement }],
      }] },
    }) });
  });
  await page.route(`**/api/projects/${projectId}/signs/8/placement`, async (route) => {
    attempts += 1;
    const input = route.request().postDataJSON() as { expectedVersion: number; mapId: string; x: number; y: number };
    expect(route.request().method()).toBe("PATCH");
    expect(input.expectedVersion).toBe(1);
    expect(input.mapId).toBe("1");
    if (attempts === 1) {
      failedInput = { x: input.x, y: input.y };
      await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ code: "PROJECT_SIGN_PLACEMENT_UNAVAILABLE", traceId: "placement-503" }) });
      return;
    }
    expect({ x: input.x, y: input.y }).toEqual(failedInput);
    placement = { x: input.x, y: input.y };
    version = 2;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      result: { projectId, signId: "8", mapId: "1", resultingVersion: version, replayed: false },
    }) });
  });

  await page.goto(`${baseUrl}/projects/${projectId}`);
  const pin = page.getByRole("button", { name: "Main sign pin" });
  const pinBox = await pin.boundingBox();
  const mapBox = await page.locator(".project-map-canvas").boundingBox();
  expect(pinBox).not.toBeNull();
  expect(mapBox).not.toBeNull();
  await page.mouse.move((pinBox?.x ?? 0) + (pinBox?.width ?? 0) / 2, (pinBox?.y ?? 0) + (pinBox?.height ?? 0) / 2);
  await page.mouse.down();
  await page.mouse.move((mapBox?.x ?? 0) + (mapBox?.width ?? 1) * 0.72, (mapBox?.y ?? 0) + (mapBox?.height ?? 1) * 0.64, { steps: 8 });
  await page.mouse.up();

  await expect(page.getByRole("status")).toContainText("Could not save Main sign");
  await expect(page.getByRole("status")).not.toContainText("moved to");
  const unsavedStyle = await pin.getAttribute("style");
  expect(Number(unsavedStyle?.match(/left: ([\d.]+)%/)?.[1])).toBeCloseTo((failedInput?.x ?? 0) * 100, 3);
  expect(Number(unsavedStyle?.match(/top: ([\d.]+)%/)?.[1])).toBeCloseTo((failedInput?.y ?? 0) * 100, 3);
  await expect(page.getByRole("button", { name: "Retry saving Main sign position" })).toBeVisible();
  await page.getByRole("button", { name: "Retry saving Main sign position" }).click();
  await expect.poll(() => attempts).toBe(2);
  await expect(page.getByRole("status")).toContainText("Main sign moved to");
  await page.reload();
  const reopenedStyle = await pin.getAttribute("style");
  expect(Number(reopenedStyle?.match(/left: ([\d.]+)%/)?.[1])).toBeCloseTo(placement.x * 100, 3);
  expect(Number(reopenedStyle?.match(/top: ([\d.]+)%/)?.[1])).toBeCloseTo(placement.y * 100, 3);
});

test("G2-01B2: a stale read after creating a Sign does not turn its next move into another create", async ({ page }) => {
  await addCookieHeader(page.context(), fakeSession);
  const projectId = "451";
  let version = 1;
  let postCount = 0;
  let patchCount = 0;
  let staleReads = 1;
  let placement = { x: 0.58, y: 0.45 };
  await page.route(`**/api/projects/${projectId}`, async (route) => {
    const stale = postCount > 0 && staleReads-- > 0;
    const workspace = workspaceFixture(projectId);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ workspace: {
        ...workspace,
        project: { ...workspace.project, version: stale ? 1 : version },
        signs: postCount === 0 || stale ? [] : [{
          id: "8", organization_id: "7", name: "Sign 1", color: "#DC2626",
          pin_shape: "WALL", pin_label: "S1", border: true,
          placements: [{ id: "9", map_id: "1", x: placement.x, y: placement.y }],
        }],
      } }),
    });
  });
  await page.route(`**/api/projects/${projectId}/signs`, async (route) => {
    postCount += 1;
    const body = route.request().postDataJSON() as { placement: { x: number; y: number } };
    placement = { x: body.placement.x, y: body.placement.y };
    version = 2;
    await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({
      result: { projectId, signId: "8", resultingVersion: version, replayed: false },
    }) });
  });
  await page.route(`**/api/projects/${projectId}/signs/8/placement`, async (route) => {
    patchCount += 1;
    const body = route.request().postDataJSON() as { expectedVersion: number; x: number; y: number };
    expect(body.expectedVersion).toBe(2);
    placement = { x: body.x, y: body.y };
    version = 3;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      result: { projectId, signId: "8", mapId: "1", resultingVersion: version, replayed: false },
    }) });
  });

  await page.goto(`${baseUrl}/projects/${projectId}`);
  await page.getByRole("button", { name: "Add Sign", exact: true }).click();
  await page.getByLabel("Sign name for Sign 1").press("Enter");
  const map = page.locator(".project-map-canvas");
  const initialMapBox = await map.boundingBox();
  await map.click({ position: {
    x: Math.floor((initialMapBox?.width ?? 1) * 0.7),
    y: Math.floor((initialMapBox?.height ?? 1) * 0.55),
  } });
  await expect.poll(() => postCount).toBe(1);
  const pin = page.getByRole("button", { name: "Sign 1 pin" });
  await expect(pin).toBeVisible();
  const pinBox = await pin.boundingBox();
  const mapBox = await map.boundingBox();
  expect(pinBox).not.toBeNull();
  expect(mapBox).not.toBeNull();
  await page.mouse.move((pinBox?.x ?? 0) + (pinBox?.width ?? 0) / 2, (pinBox?.y ?? 0) + (pinBox?.height ?? 0) / 2);
  await page.mouse.down();
  await page.mouse.move((mapBox?.x ?? 0) + (mapBox?.width ?? 1) * 0.73, (mapBox?.y ?? 0) + (mapBox?.height ?? 1) * 0.63, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => patchCount).toBe(1);
  expect(postCount).toBe(1);
  await page.reload();
  await expect(pin).toHaveAttribute("style", new RegExp(`left: ${placement.x * 100}%`));
});

test("G2-01B3: a concurrent Project version change retries the same Sign placement update", async ({ page }) => {
  await addCookieHeader(page.context(), fakeSession);
  const projectId = "452";
  let version = 1;
  let patchCount = 0;
  let placement = { x: 0.34, y: 0.41 };
  await page.route(`**/api/projects/${projectId}`, async (route) => {
    const workspace = workspaceFixture(projectId);
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ workspace: {
      ...workspace,
      project: { ...workspace.project, version },
      signs: [{ id: "8", organization_id: "7", name: "Main sign", color: "#DC2626", pin_shape: "WALL", pin_label: "S1", border: true,
        placements: [{ id: "9", map_id: "1", x: placement.x, y: placement.y }],
      }],
    } }) });
  });
  await page.route(`**/api/projects/${projectId}/signs/8/placement`, async (route) => {
    patchCount += 1;
    const body = route.request().postDataJSON() as { expectedVersion: number; x: number; y: number };
    if (patchCount === 1) {
      expect(body.expectedVersion).toBe(1);
      version = 2;
      await route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ code: "PROJECT_SIGN_PLACEMENT_CONFLICT" }) });
      return;
    }
    expect(body.expectedVersion).toBe(2);
    placement = { x: body.x, y: body.y };
    version = 3;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      result: { projectId, signId: "8", mapId: "1", resultingVersion: version, replayed: false },
    }) });
  });
  await page.goto(`${baseUrl}/projects/${projectId}`);
  const pin = page.getByRole("button", { name: "Main sign pin" });
  const map = page.locator(".project-map-canvas");
  const pinBox = await pin.boundingBox();
  const mapBox = await map.boundingBox();
  expect(pinBox).not.toBeNull();
  expect(mapBox).not.toBeNull();
  await page.mouse.move((pinBox?.x ?? 0) + (pinBox?.width ?? 0) / 2, (pinBox?.y ?? 0) + (pinBox?.height ?? 0) / 2);
  await page.mouse.down();
  await page.mouse.move((mapBox?.x ?? 0) + (mapBox?.width ?? 1) * 0.72, (mapBox?.y ?? 0) + (mapBox?.height ?? 1) * 0.64, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => patchCount).toBe(2);
  await expect(page.getByRole("status")).toContainText("Main sign moved to");
  await page.reload();
  await expect(pin).toHaveAttribute("style", new RegExp(`left: ${placement.x * 100}%`));
});

test("G2-01B4: an older failed drag does not replace the newer save status", async ({ page }) => {
  await addCookieHeader(page.context(), fakeSession);
  const projectId = "454";
  let version = 1;
  let placement = { x: 0.34, y: 0.41 };
  let attempts = 0;
  let firstStarted = () => {};
  const firstRequest = new Promise<void>((resolve) => { firstStarted = resolve; });
  let releaseFirst = () => {};
  const firstResponse = new Promise<void>((resolve) => { releaseFirst = resolve; });
  let releaseSecond = () => {};
  const secondResponse = new Promise<void>((resolve) => { releaseSecond = resolve; });
  await page.route(`**/api/projects/${projectId}`, async (route) => {
    const workspace = workspaceFixture(projectId);
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      workspace: { ...workspace, project: { ...workspace.project, version }, signs: [{
        id: "8", organization_id: "7", name: "Main sign", color: "#DC2626",
        pin_shape: "WALL", pin_label: "S1", show_border: true,
        placements: [{ id: "9", organization_id: "7", map_id: "1", ...placement }],
      }] },
    }) });
  });
  await page.route(`**/api/projects/${projectId}/signs/8/placement`, async (route) => {
    attempts += 1;
    const input = route.request().postDataJSON() as { x: number; y: number };
    if (attempts === 1) {
      firstStarted();
      await firstResponse;
      await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ code: "PROJECT_SIGN_PLACEMENT_UNAVAILABLE" }) });
      return;
    }
    await secondResponse;
    placement = { x: input.x, y: input.y };
    version = 2;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      result: { projectId, signId: "8", mapId: "1", resultingVersion: version, replayed: false },
    }) });
  });
  await page.goto(`${baseUrl}/projects/${projectId}`);
  const pin = page.getByRole("button", { name: "Main sign pin" });
  const map = page.locator(".project-map-canvas");
  async function dragTo(x: number, y: number) {
    const pinBox = await pin.boundingBox();
    const mapBox = await map.boundingBox();
    expect(pinBox).not.toBeNull();
    expect(mapBox).not.toBeNull();
    await page.mouse.move((pinBox?.x ?? 0) + (pinBox?.width ?? 0) / 2, (pinBox?.y ?? 0) + (pinBox?.height ?? 0) / 2);
    await page.mouse.down();
    await page.mouse.move((mapBox?.x ?? 0) + (mapBox?.width ?? 1) * x, (mapBox?.y ?? 0) + (mapBox?.height ?? 1) * y, { steps: 8 });
    await page.mouse.up();
  }
  await dragTo(0.62, 0.55);
  await firstRequest;
  const mapBox = await map.boundingBox();
  expect(mapBox).not.toBeNull();
  await map.click({ position: { x: (mapBox?.width ?? 1) * 0.72, y: (mapBox?.height ?? 1) * 0.66 } });
  releaseFirst();
  await expect.poll(() => attempts).toBe(2);
  await expect(page.getByRole("status")).toContainText("Saving Main sign");
  await expect(page.getByRole("button", { name: "Retry saving Main sign position" })).toHaveCount(0);
  releaseSecond();
  await expect(page.getByRole("status")).toContainText("Main sign moved to");
  await page.reload();
  const reopenedStyle = await pin.getAttribute("style");
  expect(Number(reopenedStyle?.match(/left: ([\d.]+)%/)?.[1])).toBeCloseTo(placement.x * 100, 3);
  expect(Number(reopenedStyle?.match(/top: ([\d.]+)%/)?.[1])).toBeCloseTo(placement.y * 100, 3);
});

for (const failureTiming of ["before B moves", "after B starts moving"] as const) {
  test(`G2-01B5: Sign A failure ${failureTiming} remains retryable after Sign B saves`, async ({ page }) => {
    await addCookieHeader(page.context(), fakeSession);
    const projectId = failureTiming === "before B moves" ? "455" : "456";
    let version = 1;
    const placements = new Map([
      ["8", { x: 0.2, y: 0.3 }],
      ["9", { x: 0.8, y: 0.3 }],
    ]);
    let aAttempts = 0;
    let bAttempts = 0;
    let releaseAFailure = () => {};
    const aFailure = new Promise<void>((resolve) => { releaseAFailure = resolve; });
    let signalAStarted = () => {};
    const aStarted = new Promise<void>((resolve) => { signalAStarted = resolve; });
    await page.route(`**/api/projects/${projectId}`, async (route) => {
      const workspace = workspaceFixture(projectId);
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
        workspace: { ...workspace, project: { ...workspace.project, version }, signs: [
          { id: "8", organization_id: "7", name: "Sign A", color: "#DC2626", pin_shape: "WALL", pin_label: "A", show_border: true,
            placements: [{ id: "18", organization_id: "7", map_id: "1", ...placements.get("8") }] },
          { id: "9", organization_id: "7", name: "Sign B", color: "#3B82F6", pin_shape: "WALL", pin_label: "B", show_border: true,
            placements: [{ id: "19", organization_id: "7", map_id: "1", ...placements.get("9") }] },
        ] },
      }) });
    });
    await page.route(`**/api/projects/${projectId}/signs/*/placement`, async (route) => {
      const signId = new URL(route.request().url()).pathname.split("/").at(-2);
      const input = route.request().postDataJSON() as { expectedVersion: number; mapId: string; x: number; y: number };
      expect(input.mapId).toBe("1");
      if (signId === "8" && ++aAttempts === 1) {
        signalAStarted();
        if (failureTiming === "after B starts moving") await aFailure;
        await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ code: "PROJECT_SIGN_PLACEMENT_UNAVAILABLE" }) });
        return;
      }
      if (signId === "9") bAttempts += 1;
      expect(input.expectedVersion).toBe(version);
      placements.set(signId ?? "", { x: input.x, y: input.y });
      version += 1;
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
        result: { projectId, signId, mapId: "1", resultingVersion: version, replayed: false },
      }) });
    });
    await page.goto(`${baseUrl}/projects/${projectId}`);
    const map = page.locator(".project-map-canvas");
    async function moveSign(name: string, x: number, y: number) {
      await page.getByRole("button", { name: `${name} pin` }).click();
      const bounds = await map.boundingBox();
      expect(bounds).not.toBeNull();
      await map.click({ position: { x: (bounds?.width ?? 1) * x, y: (bounds?.height ?? 1) * y } });
    }
    await moveSign("Sign A", 0.3, 0.6);
    await aStarted;
    if (failureTiming === "before B moves") {
      await expect(page.getByRole("status").filter({ hasText: "Could not save Sign A" })).toBeVisible();
    }
    await moveSign("Sign B", 0.7, 0.7);
    releaseAFailure();
    await expect.poll(() => bAttempts).toBe(1);
    await expect(page.getByRole("status").filter({ hasText: "Sign B moved to" })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Could not save Sign A" })).toContainText("unsaved");
    await page.getByRole("button", { name: "Retry saving Sign A position" }).click();
    await expect.poll(() => aAttempts).toBe(2);
    await expect(page.getByRole("status").filter({ hasText: "Sign A moved to" })).toBeVisible();
    await page.reload();
    for (const [signId, name] of [["8", "Sign A"], ["9", "Sign B"]] as const) {
      const style = await page.getByRole("button", { name: `${name} pin` }).getAttribute("style");
      const saved = placements.get(signId);
      expect(Number(style?.match(/left: ([\d.]+)%/)?.[1])).toBeCloseTo((saved?.x ?? 0) * 100, 3);
      expect(Number(style?.match(/top: ([\d.]+)%/)?.[1])).toBeCloseTo((saved?.y ?? 0) * 100, 3);
    }
  });
}

test("G2-01C: double click and edit icon open the inline Sign editor", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  await page.goto(`${baseUrl}/projects/new`);
  await page
    .getByLabel("Project Address", { exact: false })
    .fill("100 Congress Avenue, Austin, TX 78701");

  await expectCompactMapControls(page);

  await page.getByRole("button", { name: "Add Sign", exact: true }).click();
  await page.getByLabel("Sign name for Sign 2").press("Enter");
  const secondSignRow = page.getByRole("button", { name: "Focus Sign 2" });
  await secondSignRow.hover();
  await page.getByRole("button", { name: "Delete Sign 2" }).click();
  await page.getByRole("dialog", { name: "Delete Sign 2?" })
    .getByRole("button", { name: "Delete Sign" }).click();
  await expect(secondSignRow).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sign 2 pin" })).toHaveCount(0);

  const signRow = page.getByRole("button", { name: "Focus Sign 1" });
  await signRow.hover();
  const [palettePinBox, paletteNameBox] = await Promise.all([
    signRow.locator(".sign-map-palette-pin").boundingBox(),
    signRow.locator(".sign-map-palette-name").boundingBox(),
  ]);
  expect(palettePinBox).not.toBeNull();
  expect(paletteNameBox).not.toBeNull();
  const pinCenter = (palettePinBox?.y ?? 0) + (palettePinBox?.height ?? 0) / 2;
  const nameCenter = (paletteNameBox?.y ?? 0) + (paletteNameBox?.height ?? 0) / 2;
  expect(Math.abs(pinCenter - nameCenter)).toBeLessThanOrEqual(1);
  await signRow.dblclick();
  await expect(page.getByRole("group", { name: "Edit Sign 1" })).toBeVisible();

  await page.getByLabel("Sign name for Sign 1").fill("Front entrance");
  await expect(
    page.getByRole("button", { name: "Diamond shape for Front entrance" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Use #3B82F6 for Front entrance" })
    .click();
  await page
    .getByRole("button", { name: "Diamond shape for Front entrance" })
    .click();
  await expect(page.locator(".sign-map-pin-marker")).toHaveAttribute(
    "data-shape",
    "diamond",
  );
  await expect(page.locator(".sign-map-pin-marker")).toHaveAttribute(
    "data-border",
    "true",
  );
  const outlineSwitch = page.getByRole("switch", {
    name: "Hide outline for Front entrance",
  });
  await expect(outlineSwitch).toHaveAttribute("aria-checked", "true");
  await outlineSwitch.click();
  await expect(
    page.getByRole("switch", { name: "Show outline for Front entrance" }),
  ).toHaveAttribute("aria-checked", "false");
  await expect(page.locator(".sign-map-pin-marker")).toHaveAttribute(
    "data-border",
    "false",
  );

  for (const shape of ["Wall", "Monument", "Pylon", "Diamond"]) {
    await page.getByRole("button", {
      name: `${shape} shape for Front entrance`,
    }).click();
    const marker = page.locator(".map-pin.sign-map-pin .sign-map-pin-marker");
    const geometry = await marker.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const label = element.querySelector("span")!.getBoundingClientRect();
      return {
        width: element.clientWidth,
        height: element.clientHeight,
        labelCenter: label.y + label.height / 2,
        shapeCenter: box.y + box.height * (element.getAttribute("data-shape") === "wall" ? 0.38 : 0.5),
      };
    });
    expect(geometry.width).toBeCloseTo(34, 0);
    expect(geometry.height).toBeCloseTo(34, 0);
    expect(Math.abs(geometry.labelCenter - geometry.shapeCenter)).toBeLessThanOrEqual(1.5);
  }

  await page.getByLabel("Sign name for Front entrance").press("Enter");
  await expect(
    page.getByRole("group", { name: "Edit Front entrance" }),
  ).toHaveCount(0);
  const editButton = page.getByRole("button", {
    name: "Edit Front entrance",
  });
  await editButton.click();
  await expect(
    page.getByRole("group", { name: "Edit Front entrance" }),
  ).toBeVisible();
  await page.getByRole("heading", { name: "New Project" }).hover();
  await expect(
    page.getByRole("group", { name: "Edit Front entrance" }),
  ).toHaveCount(0);

});

test("G2-01D: persisted Signs expose the shared edit and delete controls", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  const projectId = "46";
  let version = 1;
  const persistedSigns = [
    {
      id: "8",
      organization_id: "7",
      name: "Main sign",
      color: "#DC2626",
      pin_shape: "WALL",
      border: true,
      pin_label: "S1",
      placements: [
        {
          id: "9",
          organization_id: "7",
          map_id: "1",
          x: 0.34,
          y: 0.41,
        },
      ],
    },
  ];
  let signs = persistedSigns;
  let deletionAccepted = false;
  let staleReadsRemaining = 1;
  await page.route(`**/api/projects/${projectId}`, async (route) => {
    const workspace = workspaceFixture(projectId);
    const responseSigns =
      deletionAccepted && staleReadsRemaining > 0
        ? (staleReadsRemaining -= 1, persistedSigns)
        : signs;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: {
          ...workspace,
          project: { ...workspace.project, version },
          stageEvents: [{ milestone: "survey_complete", metadata: {
            measurementReference: "Storefront width", conditions: "Power available",
          } }],
          signs: responseSigns,
        },
      }),
    });
  });
  let deleteBody: Record<string, unknown> | null = null;
  await page.route(`**/api/projects/${projectId}/signs/8`, async (route) => {
    if (route.request().method() !== "DELETE") return route.fallback();
    deleteBody = route.request().postDataJSON() as Record<string, unknown>;
    version += 1;
    deletionAccepted = true;
    signs = [];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        result: {
          projectId,
          signId: "8",
          resultingVersion: version,
          replayed: false,
        },
      }),
    });
  });

  await page.goto(`${baseUrl}/projects/${projectId}`);
  await page.getByRole("button", { name: "Focus Main sign" }).hover();
  await expect(page.getByRole("button", { name: "Edit Main sign" })).toBeVisible();
  const deleteButton = page.getByRole("button", { name: "Delete Main sign" });
  await expect(deleteButton).toBeVisible();
  await deleteButton.focus();
  await deleteButton.press("Enter");
  await expect(page.locator("dialog.sign-delete-dialog")).toHaveAttribute("open", "");
  const deleteDialog = page.getByRole("dialog", { name: "Delete Main sign?" });
  await expect(deleteDialog).toBeVisible();
  await expect(deleteDialog).toContainText("This Sign is already in use.");
  await expect(deleteDialog).toContainText("Edit Survey");
  await expect(deleteDialog).toContainText("This action cannot be undone.");
  await deleteDialog.getByRole("button", { name: "Cancel" }).click();
  await expect(deleteDialog).toHaveCount(0);
  expect(deleteBody).toBeNull();
  await deleteButton.focus();
  await deleteButton.press("Enter");
  await deleteDialog.getByRole("button", { name: "Delete Sign" }).click();
  await expect.poll(() => deleteBody).toEqual({ expectedVersion: 1 });
  await expect(page.getByRole("button", { name: "Main sign pin" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Main sign pin" })).toHaveCount(0);
});

test("G2-02: confirmed Opportunity creates and opens the shared Project workspace", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  const confirmed = {
    ...opportunityTestRecord("91", "CONFIRMED"),
    id: "91",
    organizationId: "7",
    businessName: "Riverside Dental Group",
    address: "1840 Riverside Drive, Austin, TX 78741",
    stage: "CONFIRMED" as const,
  };
  await page.route("**/api/opportunities?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        state: "READY",
        organization: { name: "Northstar Signs", role: "owner" },
        items: [confirmed],
        sourceHealth: [],
        nextCursor: null,
        traceId: "g2-opportunity-list",
      }),
    });
  });
  await routeProjectWorkspace(page, "42");
  let conversionBody: Record<string, unknown> | null = null;
  await page.route("**/api/projects", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    conversionBody = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      headers: { "x-trace-id": "g2-conversion" },
      body: JSON.stringify({
        projectId: "42",
        replayed: false,
        traceId: "g2-conversion",
      }),
    });
  });

  await page.goto(`${baseUrl}/opportunities`);
  await page
    .getByRole("button", { name: `${confirmed.businessName} opportunity` })
    .click();
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(
    page.getByRole("button", { name: "Open project" }),
  ).toBeVisible();
  expect(conversionBody).toMatchObject({
    origin: "OPPORTUNITY_CONVERSION",
    originOpportunityId: "91",
  });
  await page.getByRole("button", { name: "Open project" }).click();
  await expect(page).toHaveURL(/\/projects\/42\?originOpportunityId=91$/);
  await expect(
    page.getByRole("heading", {
      name: "Riverside monument & channel letters",
    }),
  ).toBeVisible();
});

test("G2-02A: one explicit click confirms a new Opportunity and creates its Project", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  const newOpportunity = {
    ...opportunityTestRecord("92", "NEW"),
    id: "92",
    organizationId: "7",
    businessName: "Verified Riverside tenant improvement",
    address: "2159 S Lamar Blvd, Austin, TX 78704",
    stage: "NEW" as const,
    version: 3,
  };
  await page.route("**/api/opportunities?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        state: "READY",
        organization: { name: "Northstar Signs", role: "owner" },
        items: [newOpportunity],
        sourceHealth: [],
        nextCursor: null,
        traceId: "g2-opportunity-list-new",
      }),
    });
  });
  const reviewCommands: Array<{
    action: string;
    expectedVersion: number;
    idempotencyKey: string | undefined;
  }> = [];
  await page.route("**/api/opportunities/92/review", async (route) => {
    const body = route.request().postDataJSON() as {
      action: "START_REVIEW" | "CONFIRM";
      expectedVersion: number;
    };
    reviewCommands.push({
      action: body.action,
      expectedVersion: body.expectedVersion,
      idempotencyKey: route.request().headers()["idempotency-key"],
    });
    const confirming = body.action === "CONFIRM";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "x-trace-id": `g2-review-${body.action.toLowerCase()}` },
      body: JSON.stringify({
        result: {
          resultingStage: confirming ? "CONFIRMED" : "REVIEW",
          resultingVersion: confirming ? 5 : 4,
          replayed: false,
        },
      }),
    });
  });
  let conversionBody: Record<string, unknown> | null = null;
  await page.route("**/api/projects", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    conversionBody = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      headers: { "x-trace-id": "g2-new-opportunity-conversion" },
      body: JSON.stringify({
        projectId: "44",
        replayed: false,
        traceId: "g2-new-opportunity-conversion",
      }),
    });
  });

  await page.goto(`${baseUrl}/opportunities`);
  await page
    .getByRole("button", {
      name: `${newOpportunity.businessName} opportunity`,
    })
    .click();
  const convert = page.getByRole("button", {
    name: "Confirm & create project",
  });
  await expect(convert).toBeEnabled();
  await convert.click();

  await expect(page.getByRole("button", { name: "Open project" })).toBeVisible();
  expect(reviewCommands).toEqual([
    {
      action: "START_REVIEW",
      expectedVersion: 3,
      idempotencyKey: "opportunity-review:v1:92:3:START_REVIEW",
    },
    {
      action: "CONFIRM",
      expectedVersion: 4,
      idempotencyKey: "opportunity-review:v1:92:4:CONFIRM",
    },
  ]);
  expect(conversionBody).toMatchObject({
    origin: "OPPORTUNITY_CONVERSION",
    originOpportunityId: "92",
  });
});

test("G2-03: CRM import uses the same Project HTTP boundary and capabilities", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  let captured: Record<string, unknown> | null = null;
  await page.route("**/api/projects", async (route) => {
    captured = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ projectId: "43", replayed: false }),
    });
  });
  await page.goto(`${baseUrl}/projects`);
  const response = await page.evaluate(async (endpoint) => {
    const request = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": "project-crm:v1:salesforce:account-7",
      },
      body: JSON.stringify({
        origin: "CRM_IMPORT",
        originOpportunityId: null,
        externalImportRef: "salesforce:account-7",
        client: { name: "Imported Client" },
        project: { name: "Imported signs", notes: "" },
        site: {
          addressLine1: "100 Congress Avenue",
          city: "Austin",
          region: "TX",
          postalCode: "78701",
          countryCode: "US",
          latitude: null,
          longitude: null,
        },
        contacts: [],
        maps: [],
        verticalPayload: { surveyorUserIds: [], signs: [] },
      }),
    });
    return { status: request.status, body: await request.json() };
  }, `${baseUrl}/api/projects`);

  expect(response).toMatchObject({ status: 201, body: { projectId: "43" } });
  expect(captured).toMatchObject({
    origin: "CRM_IMPORT",
    externalImportRef: "salesforce:account-7",
    client: { name: "Imported Client" },
  });
});

test("G2-04: unauthenticated Project writes fail closed with a trace id", async ({
  request,
}) => {
  const response = await request.post(`${baseUrl}/api/projects`, {
    headers: { "idempotency-key": "g2-unauthenticated" },
    data: {},
  });
  expect(response.status()).toBe(401);
  expect(response.headers()["x-trace-id"]).toBeTruthy();
  expect(await response.json()).toMatchObject({
    code: "AUTHENTICATION_REQUIRED",
  });
});

test("G2-05: persisted artifacts connect Survey to Mockups and Proposal without exposing Handoff early", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  const projectId = "45";
  let version = 1;
  let currentMilestone = "details_complete";
  let conceptAccepted = false;
  const stageEvents: Array<{
    milestone: string;
    metadata: Record<string, unknown>;
  }> = [];
  const workspace = () => ({
    ...workspaceFixture(projectId),
    project: {
      ...workspaceFixture(projectId).project,
      version,
      current_milestone: currentMilestone,
    },
    stageEvents,
  });

  await page.route(`**/api/projects/${projectId}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ workspace: workspace() }),
    });
  });
  await page.route(`**/api/projects/${projectId}/workflow`, async (route) => {
    const input = route.request().postDataJSON() as {
      action: "SAVE_SURVEY" | "SELECT_CONCEPT" | "PUBLISH_PROPOSAL";
      expectedVersion: number;
      payload: Record<string, unknown>;
    };
    expect(input.expectedVersion).toBe(version);
    version += 1;
    if (input.action === "SAVE_SURVEY") {
      currentMilestone = "survey_complete";
      stageEvents.push({
        milestone: "survey_complete",
        metadata: input.payload,
      });
    } else if (input.action === "SELECT_CONCEPT") {
      currentMilestone = "concept_selected";
      stageEvents.push({
        milestone: "concept_selected",
        metadata: input.payload,
      });
    } else {
      currentMilestone = "proposal_published";
      stageEvents.push(
        { milestone: "pricing_frozen", metadata: input.payload },
        { milestone: "proposal_published", metadata: input.payload },
      );
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        result: {
          projectId,
          resultingVersion: version,
          milestone: currentMilestone,
          eventId: `event-${version}`,
          replayed: false,
        },
      }),
    });
  });
  await page.route(`**/api/projects/${projectId}/mockup`, async (route) => {
    if (route.request().method() === "POST") {
      const input = route.request().postDataJSON() as {
        command: string;
        payload: { conceptVersionId?: string };
      };
      expect(input).toMatchObject({
        command: "ACCEPT_CONCEPT",
        payload: { conceptVersionId: "14" },
      });
      conceptAccepted = true;
      version += 1;
      currentMilestone = "concept_selected";
      stageEvents.push({
        milestone: "concept_selected",
        metadata: {
          conceptVersionId: "14",
          conceptName: "Concept v14",
          signId: "7",
          accuracy: "FIELD_CALIBRATED",
          pricingReady: true,
        },
      });
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ result: { artifactId: "17", replayed: false } }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: persistedMockupWorkspaceFixture(projectId, conceptAccepted),
      }),
    });
  });
  await page.route(`**/api/projects/${projectId}/assets/*`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "base64",
      ),
    });
  });

  await page.goto(`${baseUrl}/projects/${projectId}`);
  const stageNavigation = page
    .getByRole("navigation", { name: "Project stages" })
    .first();
  await expect(stageNavigation.getByRole("button")).toHaveCount(4);
  for (const label of ["Details", "Survey", "Mockups", "Proposal"]) {
    await expect(
      stageNavigation.getByRole("button", { name: new RegExp(label) }),
    ).toBeVisible();
  }
  await expect(page.getByRole("button", { name: /Handoff/ })).toHaveCount(0);

  await page.locator("#site-survey").getByRole("button", { name: "Edit Survey" }).click();
  await page.getByLabel("Measurement reference").fill("Storefront width 24 ft");
  await page.getByLabel("Mounting, access, power and obstructions").fill("Masonry fascia, lift access, dedicated power");
  await page.getByRole("button", { name: "Save site conditions" }).click();
  await expect.poll(() => stageEvents.some((event) => event.milestone === "survey_complete")).toBe(true);
  await page.getByRole("button", { name: "Use in Mockups" }).click();

  await page.getByRole("button", { name: "Accept concept" }).click();
  await expect(page.getByRole("button", { name: "Calculate price" })).toBeEnabled();
  await page.getByRole("button", { name: "Calculate price" }).click();

  await page.getByLabel("Frozen price (USD)").fill("12850");
  await page.getByRole("button", { name: "Freeze price & publish" }).click();
  await expect(page.getByText("$12850.00 frozen price")).toBeVisible();
  await expect(page.getByText("Awaiting verified seller and client signatures")).toBeVisible();
  await expect(page.getByRole("button", { name: /Handoff/ })).toHaveCount(0);

  await page.reload();
  await page.locator(".project-stage-item").filter({ hasText: "Proposal" }).locator(":scope > button").click();
  await expect(page).toHaveURL(/#proposals$/);
  await page.locator("#proposals").getByRole("button", { name: "Open Proposal" }).click();
  await expect(page.getByText("$12850.00 frozen price")).toBeVisible();
  await expect(page.getByText("Awaiting verified seller and client signatures")).toBeVisible();
});

test("G2-CLOUD-01 REQUIRED: duplicate conversion, cross-tenant denial, and link identity", async ({
  request,
}) => {
  expect(
    process.env.RUN_G2_REAL,
    "RUN_G2_REAL=I_AM_THE_PRODUCT_OWNER is required after the reviewed migration is applied.",
  ).toBe("I_AM_THE_PRODUCT_OWNER");
  const alphaSession = requiredEnvironment("G2_ALPHA_SESSION_COOKIE");
  const betaSession = requiredEnvironment("G2_BETA_SESSION_COOKIE");
  const conversionPayload = JSON.parse(
    requiredEnvironment("G2_CONFIRMED_CONVERSION_PAYLOAD"),
  ) as Record<string, unknown>;
  const idempotencyKey = requiredEnvironment("G2_CONVERSION_IDEMPOTENCY_KEY");

  const conversions = await Promise.all(
    Array.from({ length: 20 }, () =>
      request.post(`${baseUrl}/api/projects`, {
        headers: { cookie: alphaSession, "idempotency-key": idempotencyKey },
        data: conversionPayload,
      }),
    ),
  );
  expect(conversions.every((response) => response.ok())).toBe(true);
  const conversionBodies = await Promise.all(
    conversions.map(async (response) =>
      (await response.json()) as { projectId: string },
    ),
  );
  expect(new Set(conversionBodies.map(({ projectId }) => projectId)).size).toBe(1);
  const projectId = conversionBodies[0]?.projectId;
  expect(projectId).toBeTruthy();

  const betaRead = await request.get(`${baseUrl}/api/projects/${projectId}`, {
    headers: { cookie: betaSession },
  });
  expect([403, 404]).toContain(betaRead.status());
  expect(betaRead.headers()["x-trace-id"]).toBeTruthy();

  const opportunityId = requiredEnvironment("G2_RELATED_OPPORTUNITY_ID");
  const expectedVersion = Number(requiredEnvironment("G2_PROJECT_VERSION"));
  const link = await request.post(
    `${baseUrl}/api/projects/${projectId}/opportunities`,
    {
      headers: {
        cookie: alphaSession,
        "idempotency-key": `g2-link:${projectId}:${opportunityId}:${expectedVersion}`,
      },
      data: { opportunityId, expectedVersion },
    },
  );
  expect(link.ok()).toBe(true);
  const linkBody = (await link.json()) as {
    result: { projectId: string; resultingVersion: number; audit: unknown };
  };
  expect(linkBody.result).toMatchObject({ projectId });
  expect(linkBody.result.audit).toBeTruthy();

  const unlink = await request.delete(
    `${baseUrl}/api/projects/${projectId}/opportunities`,
    {
      headers: {
        cookie: alphaSession,
        "idempotency-key": `g2-unlink:${projectId}:${opportunityId}:${linkBody.result.resultingVersion}`,
      },
      data: {
        opportunityId,
        expectedVersion: linkBody.result.resultingVersion,
      },
    },
  );
  expect(unlink.ok()).toBe(true);
  expect(await unlink.json()).toMatchObject({ result: { projectId } });
});

test("G2-CLOUD-02 REQUIRED: 100 warm create replays converge to one real Project below the p95 gate", async ({
  request,
}, testInfo) => {
  requireRealG2Authorization();
  const alphaSession = requiredEnvironment("G2_ALPHA_SESSION_COOKIE");
  const createPayload = JSON.parse(
    requiredEnvironment("G2_MANUAL_CREATE_PAYLOAD"),
  ) as Record<string, unknown>;
  const idempotencyKey = requiredEnvironment("G2_MANUAL_IDEMPOTENCY_KEY");
  const create = () =>
    request.post(`${baseUrl}/api/projects`, {
      headers: { cookie: alphaSession, "idempotency-key": idempotencyKey },
      data: createPayload,
    });

  for (let index = 0; index < 5; index += 1) {
    const warmup = await create();
    expect(warmup.ok()).toBe(true);
  }

  const durations: number[] = [];
  const projectIds = new Set<string>();
  let traceCount = 0;
  for (let index = 0; index < 100; index += 1) {
    const startedAt = performance.now();
    const response = await create();
    durations.push(performance.now() - startedAt);
    expect(response.ok()).toBe(true);
    if (response.headers()["x-trace-id"]) traceCount += 1;
    const body = (await response.json()) as { projectId?: string };
    expect(body.projectId).toBeTruthy();
    projectIds.add(body.projectId ?? "");
  }

  const p95Ms = percentile(durations, 0.95);
  const evidence = {
    iterations: durations.length,
    projectIds: projectIds.size,
    p50Ms: percentile(durations, 0.5),
    p95Ms,
    successRate: 1,
    traceCoverage: traceCount / durations.length,
    failures: 0,
  };
  await testInfo.attach("g2-create-performance.json", {
    body: Buffer.from(JSON.stringify(evidence, null, 2)),
    contentType: "application/json",
  });

  expect(projectIds.size).toBe(1);
  expect(traceCount).toBe(100);
  expect(p95Ms).toBeLessThan(500);
});

test("G2-CLOUD-03 REQUIRED: workflow artifacts persist across reopen and premature Handoff is rejected", async ({
  request,
}, testInfo) => {
  requireRealG2Authorization();
  const alphaSession = requiredEnvironment("G2_ALPHA_SESSION_COOKIE");
  const projectId = requiredEnvironment("G2_WORKFLOW_PROJECT_ID");
  const keyPrefix = requiredEnvironment("G2_WORKFLOW_IDEMPOTENCY_PREFIX");
  let version = requiredPositiveInteger("G2_WORKFLOW_PROJECT_VERSION");
  const workflowEndpoint = `${baseUrl}/api/projects/${encodeURIComponent(projectId)}/workflow`;

  const actions = [
    {
      action: "SAVE_SURVEY",
      payload: {
        measurementReference: requiredEnvironment("G2_SURVEY_MEASUREMENT_REFERENCE"),
        conditions: requiredEnvironment("G2_SURVEY_CONDITIONS"),
      },
      milestone: "survey_complete",
    },
    {
      action: "SELECT_CONCEPT",
      payload: { conceptName: requiredEnvironment("G2_CONCEPT_NAME") },
      milestone: "concept_selected",
    },
    {
      action: "PUBLISH_PROPOSAL",
      payload: {
        priceCents: requiredPositiveInteger("G2_PROPOSAL_PRICE_CENTS"),
        published: true,
      },
      milestone: "proposal_published",
    },
  ] as const;

  for (const [index, action] of actions.entries()) {
    const response = await request.post(workflowEndpoint, {
      headers: {
        cookie: alphaSession,
        "idempotency-key": `${keyPrefix}:${index + 1}:${action.action}`,
      },
      data: {
        expectedVersion: version,
        action: action.action,
        payload: action.payload,
      },
    });
    expect(response.ok()).toBe(true);
    expect(response.headers()["x-trace-id"]).toBeTruthy();
    const body = (await response.json()) as {
      result?: { projectId: string; resultingVersion: number; milestone: string };
    };
    expect(body.result).toMatchObject({ projectId, milestone: action.milestone });
    version = body.result?.resultingVersion ?? version;
  }

  const reopened = await request.get(
    `${baseUrl}/api/projects/${encodeURIComponent(projectId)}`,
    { headers: { cookie: alphaSession } },
  );
  expect(reopened.ok()).toBe(true);
  const reopenedBody = (await reopened.json()) as {
    workspace?: { stageEvents?: readonly { milestone?: string }[] };
  };
  const milestones = new Set(
    (reopenedBody.workspace?.stageEvents ?? []).map((event) => event.milestone),
  );
  for (const milestone of [
    "survey_complete",
    "concept_selected",
    "pricing_frozen",
    "proposal_published",
  ]) {
    expect(milestones.has(milestone), `${milestone} must survive reopen`).toBe(
      true,
    );
  }

  const prematureHandoff = await request.post(workflowEndpoint, {
    headers: {
      cookie: alphaSession,
      "idempotency-key": `${keyPrefix}:4:RELEASE_HANDOFF`,
    },
    data: { expectedVersion: version, action: "RELEASE_HANDOFF", payload: {} },
  });
  expect(prematureHandoff.status()).toBe(409);
  expect(prematureHandoff.headers()["x-trace-id"]).toBeTruthy();

  await testInfo.attach("g2-workflow-persistence.json", {
    body: Buffer.from(
      JSON.stringify(
        {
          surveyEvents: Number(milestones.has("survey_complete")),
          conceptEvents: Number(milestones.has("concept_selected")),
          pricingFrozenEvents: Number(milestones.has("pricing_frozen")),
          proposalPublishedEvents: Number(milestones.has("proposal_published")),
          reopenArtifactsRecovered: 3,
          prematureHandoffSuccesses: 0,
        },
        null,
        2,
      ),
    ),
    contentType: "application/json",
  });
});

test("G2-CLOUD-04 REQUIRED: a real private map asset survives Project reopen and rejects another tenant", async ({
  request,
}, testInfo) => {
  requireRealG2Authorization();
  const alphaSession = requiredEnvironment("G2_ALPHA_SESSION_COOKIE");
  const betaSession = requiredEnvironment("G2_BETA_SESSION_COOKIE");
  const mimeType = requiredEnvironment("G2_MAP_ASSET_MIME");
  expect(["image/png", "image/jpeg", "image/webp"]).toContain(mimeType);
  const file = await readFile(requiredEnvironment("G2_MAP_ASSET_FILE"));
  expect(file.byteLength).toBeGreaterThan(0);
  expect(file.byteLength).toBeLessThanOrEqual(6 * 1024 * 1024);
  const extension =
    mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";

  const upload = await request.post(`${baseUrl}/api/projects/map-assets`, {
    headers: { cookie: alphaSession },
    multipart: {
      file: { name: `project-map.${extension}`, mimeType, buffer: file },
    },
  });
  expect(upload.ok()).toBe(true);
  expect(upload.headers()["x-trace-id"]).toBeTruthy();
  const uploadBody = (await upload.json()) as { assetHash?: string };
  expect(uploadBody.assetHash).toMatch(/^[0-9a-f]{64}$/);

  const createPayload = JSON.parse(
    requiredEnvironment("G2_MAP_ASSET_CREATE_PAYLOAD"),
  ) as Record<string, unknown>;
  const maps = Array.isArray(createPayload.maps)
    ? (createPayload.maps as Record<string, unknown>[])
    : [];
  const importedMap = maps.find((map) => map.type !== "SATELLITE");
  expect(importedMap, "G2_MAP_ASSET_CREATE_PAYLOAD needs one imported map").toBeTruthy();
  const payload = {
    ...createPayload,
    maps: maps.map((map) =>
      map === importedMap ? { ...map, assetHash: uploadBody.assetHash } : map,
    ),
  };
  const create = await request.post(`${baseUrl}/api/projects`, {
    headers: {
      cookie: alphaSession,
      "idempotency-key": requiredEnvironment("G2_MAP_ASSET_IDEMPOTENCY_KEY"),
    },
    data: payload,
  });
  expect(create.ok()).toBe(true);
  const projectId = ((await create.json()) as { projectId?: string }).projectId;
  expect(projectId).toBeTruthy();

  const reopen = await request.get(
    `${baseUrl}/api/projects/${encodeURIComponent(projectId ?? "")}`,
    { headers: { cookie: alphaSession } },
  );
  expect(reopen.ok()).toBe(true);
  const workspace = ((await reopen.json()) as {
    workspace?: { maps?: readonly Record<string, unknown>[] };
  }).workspace;
  const reopenedMap = (workspace?.maps ?? []).find(
    (map) => map.asset_hash === uploadBody.assetHash,
  );
  expect(reopenedMap).toBeTruthy();
  const mapId = String(reopenedMap?.id ?? "");
  const assetEndpoint = `${baseUrl}/api/projects/${encodeURIComponent(projectId ?? "")}/maps/${encodeURIComponent(mapId)}/asset`;
  const alphaRead = await request.get(assetEndpoint, {
    headers: { cookie: alphaSession },
    maxRedirects: 0,
  });
  expect(alphaRead.status()).toBe(307);
  expect(alphaRead.headers().location).toBeTruthy();

  const betaRead = await request.get(assetEndpoint, {
    headers: { cookie: betaSession },
    maxRedirects: 0,
  });
  expect([403, 404]).toContain(betaRead.status());

  await testInfo.attach("g2-map-asset-persistence.json", {
    body: Buffer.from(
      JSON.stringify(
        {
          mapAssetUploads: 1,
          mapAssetReopenRecovered: 1,
          crossTenantAssetReadSuccesses: 0,
          hashLength: uploadBody.assetHash?.length ?? 0,
          traceCoverage: Number(Boolean(upload.headers()["x-trace-id"])),
        },
        null,
        2,
      ),
    ),
    contentType: "application/json",
  });
});

async function routeProjectWorkspace(
  page: Page,
  projectId: string,
) {
  await page.route(`**/api/projects/${projectId}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "x-trace-id": `g2-workspace-${projectId}` },
      body: JSON.stringify({ workspace: workspaceFixture(projectId) }),
    });
  });
}

function workspaceFixture(projectId: string) {
  return {
    project: {
      id: projectId,
      organization_id: "7",
      client_name: "Northstar Dental Group",
      name: "Riverside monument & channel letters",
      notes: "Fixture Project",
      origin: "MANUAL",
      current_milestone: "details_complete",
      version: 1,
    },
    sites: [
      {
        id: "1",
        organization_id: "7",
        address_line_1: "1840 Riverside Drive",
        city: "Austin",
        region: "TX",
        postal_code: "78741",
      },
    ],
    contacts: [],
    surveyors: [],
    maps: [
      {
        id: "1",
        organization_id: "7",
        label: "Satellite map",
        map_type: "SATELLITE",
      },
    ],
    signs: [],
    opportunityLinks: [],
    stageEvents: [],
  };
}

function mapWorkspaceFixture(projectId: string, assetHash: string) {
  return {
    ...workspaceFixture(projectId),
    project: {
      ...workspaceFixture(projectId).project,
      name: "Imported map project",
      client_name: "Real client input",
    },
    maps: [
      ...workspaceFixture(projectId).maps,
      {
        id: "4",
        organization_id: "7",
        label: "Lobby floor plan",
        map_type: "FLOOR_PLAN",
        asset_hash: assetHash,
      },
    ],
    signs: [
      {
        id: "8",
        organization_id: "7",
        name: "Lobby sign",
        placements: [
          {
            id: "9",
            organization_id: "7",
            map_id: "4",
            x: 0.8,
            y: 0.75,
          },
        ],
      },
    ],
  };
}

function persistedMockupWorkspaceFixture(projectId: string, conceptAccepted: boolean) {
  const photoHash = "a".repeat(64);
  const artworkHash = "b".repeat(64);
  const renderHash = "c".repeat(64);
  const createdAt = "2026-09-18T00:00:00.000Z";
  const asset = (id: string, hash: string) => ({
    id,
    content_hash: hash,
    mime_type: "image/png",
    width_pixels: 1200,
    height_pixels: 800,
    created_at: createdAt,
  });
  return {
    projectId,
    organizationId: "7",
    signs: [{
      id: "7",
      name: "Main storefront",
      photos: [asset("11", photoHash)],
      measurements: [{
        id: "12",
        photo_version_id: "11",
        accuracy: "FIELD_CALIBRATED",
        pixels_per_inch: 50,
        real_length_inches: 288,
        verification_error_percent: 0,
        created_at: createdAt,
      }],
      artworks: [asset("13", artworkHash)],
      cleanups: [],
      concepts: [{
        id: "14",
        photo_version_id: "11",
        artwork_version_id: "13",
        measurement_version_id: "12",
        cleanup_version_id: null,
        artwork_hash: artworkHash,
        accuracy: "FIELD_CALIBRATED",
        visual_adjustments: { brightness: 1, shadow: 0.45, bloom: 0.6 },
        signSpec: { sign_type: "CHANNEL_LETTERS", raceway: false, face_color: "#F4F0E6" },
        placement: {
          anchor_x: 0.5,
          anchor_y: 0.42,
          width_ratio: 0.36,
          width_inches: 96,
          rotation_degrees: 0,
        },
        decision: conceptAccepted ? { decision: "ACCEPTED" } : null,
        renderJobs: [{
          id: "15",
          status: "SUCCEEDED",
          assets: [{ ...asset("16", renderHash), asset_kind: "DAY" }],
        }],
        created_at: createdAt,
      }],
    }],
  };
}

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  expect(value, `${name} is required for the Product Owner cloud gate.`).toBeTruthy();
  return value ?? "";
}

function requiredPositiveInteger(name: string): number {
  const value = Number(requiredEnvironment(name));
  expect(
    Number.isSafeInteger(value) && value > 0,
    `${name} must be a positive integer.`,
  ).toBe(true);
  return value;
}

function requireRealG2Authorization(): void {
  expect(
    process.env.RUN_G2_REAL,
    "RUN_G2_REAL=I_AM_THE_PRODUCT_OWNER is required after all three reviewed migrations and the private map bucket are applied.",
  ).toBe("I_AM_THE_PRODUCT_OWNER");
}

function percentile(values: readonly number[], quantile: number): number {
  const sorted = [...values].sort((left, right) => left - right);
  const index = Math.ceil(sorted.length * quantile) - 1;
  return Number((sorted[Math.max(0, index)] ?? Number.POSITIVE_INFINITY).toFixed(3));
}
