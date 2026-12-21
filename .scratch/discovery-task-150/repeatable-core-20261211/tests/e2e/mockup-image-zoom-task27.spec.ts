import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from "playwright/test";

import { addCookieHeader, baseUrl } from "./helpers";

const projectId = "42";
const signId = "8";
const photoVersionId = "72";
const cleanupVersionId = "22";
const originalHash = "a".repeat(64);
const cleanHash = "c".repeat(64);
const dayHash = "d".repeat(64);
const nightHash = "e".repeat(64);

function image(color: string) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"><rect width="400" height="600" fill="${color}"/></svg>`,
  );
}

async function installTask27Fixture(page: Page) {
  await addCookieHeader(
    page.context(),
    "sb-cqgahycxekkmjgowwldo-auth-token.0=task27-image-zoom-fixture",
  );
  await page.addInitScript(() => {
    window.localStorage.setItem(
      "signflow:mockup-composition:42",
      JSON.stringify({ nightView: true }),
    );
  });

  const writes: string[] = [];
  await page.route(
    new RegExp(`/api/projects/${projectId}(?:/|$)`),
    async (route: Route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.method() !== "GET") {
        writes.push(`${request.method()} ${url.pathname}`);
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ code: "TASK_27_FIXTURE_BLOCKED_WRITE" }),
        });
        return;
      }

      if (url.pathname === `/api/projects/${projectId}`) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            workspace: {
              project: {
                id: projectId,
                organization_id: "7",
                client_name: "Task 27 image zoom fixture",
                name: "Image zoom",
                notes: "",
                origin: "MANUAL",
                current_milestone: "details_complete",
                version: 1,
              },
              signs: [
                {
                  id: signId,
                  name: "Portrait storefront",
                  color: "#0284c7",
                  pin_shape: "WALL",
                  pin_label: "S8",
                  show_border: true,
                },
              ],
              sites: [],
              contacts: [],
              surveyors: [],
              maps: [],
              opportunityLinks: [],
              stageEvents: [],
            },
          }),
        });
        return;
      }

      if (url.pathname === `/api/projects/${projectId}/mockup`) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            workspace: {
              projectId,
              organizationId: "7",
              signs: [
                {
                  id: signId,
                  name: "Portrait storefront",
                  photos: [
                    {
                      id: photoVersionId,
                      cleanupSessionId: "12",
                      activeCleanupVersionId: cleanupVersionId,
                      content_hash: originalHash,
                      mime_type: "image/svg+xml",
                      width_pixels: 400,
                      height_pixels: 600,
                      created_at: "2026-11-01T00:00:00Z",
                    },
                  ],
                  measurements: [],
                  artworks: [],
                  cleanups: [
                    {
                      id: cleanupVersionId,
                      status: "SUCCEEDED",
                      clean_plate_hash: cleanHash,
                      created_at: "2026-11-01T00:01:00Z",
                      sessionOwned: true,
                    },
                  ],
                  concepts: [],
                },
              ],
            },
            capabilities: {
              imageCleanup: { available: true, code: "AVAILABLE" },
            },
          }),
        });
        return;
      }

      if (url.pathname.endsWith("/mockup/cleanup-session")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            workspace: {
              projectId,
              organizationId: "7",
              signId,
              photoVersionId,
              sourceCurrent: true,
              session: {
                id: "12",
                revision: 2,
                status: "APPLIED",
                baselinePhotoVersionId: photoVersionId,
                baselineContentHash: originalHash,
                activeCleanupVersionId: cleanupVersionId,
                sourceCurrent: true,
              },
              jobs: [
                {
                  id: "35",
                  sessionId: "12",
                  operation: "GENERATE",
                  status: "SUCCEEDED",
                  sessionRevision: 2,
                  cleanupVersionId,
                  sourceCleanupVersionId: null,
                  errorCode: null,
                },
              ],
              candidates: [],
              versions: [
                {
                  id: cleanupVersionId,
                  jobId: "35",
                  sessionId: "12",
                  photoVersionId,
                  contentHash: cleanHash,
                  mimeType: "image/svg+xml",
                  widthPixels: 400,
                  heightPixels: 600,
                  removeMask: [],
                  keepMask: [],
                  createdAt: "2026-11-01T00:01:00Z",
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
        return;
      }

      if (url.pathname.endsWith("/mockup/generation")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            job: {
              id: "88",
              status: "SUCCEEDED",
              cleanupVersionId,
              dayUrl: `/api/projects/${projectId}/assets/${dayHash}`,
              nightUrl: `/api/projects/${projectId}/assets/${nightHash}`,
              nightView: true,
              placement: null,
              errorCode: null,
            },
            traceId: "task27-fixture",
          }),
        });
        return;
      }

      const asset = new Map([
        [originalHash, image("#dc2626")],
        [cleanHash, image("#16a34a")],
        [dayHash, image("#2563eb")],
        [nightHash, image("#111827")],
      ]).get(url.pathname.split("/").at(-1) ?? "");
      if (asset) {
        await route.fulfill({
          status: 200,
          contentType: "image/svg+xml",
          body: asset,
        });
        return;
      }

      await route.fulfill({
        status: 404,
        contentType: "application/json",
        body: JSON.stringify({ code: "TASK_27_FIXTURE_ROUTE_NOT_FOUND" }),
      });
    },
  );

  return writes;
}

async function movePointerOutsidePhotoFrame(page: Page, photoFrame: Locator) {
  const frameBox = await photoFrame.boundingBox();
  const viewportSize = page.viewportSize();
  expect(frameBox).not.toBeNull();
  expect(viewportSize).not.toBeNull();
  if (!frameBox || !viewportSize) {
    throw new Error("Photo frame must be visible inside a sized viewport.");
  }

  const frameRight = frameBox.x + frameBox.width;
  const frameBottom = frameBox.y + frameBox.height;
  const centerX = frameBox.x + frameBox.width / 2;
  const centerY = frameBox.y + frameBox.height / 2;
  const outsidePoint = [
    { x: frameBox.x - 2, y: centerY },
    { x: frameRight + 2, y: centerY },
    { x: centerX, y: frameBox.y - 2 },
    { x: centerX, y: frameBottom + 2 },
    { x: 2, y: 2 },
    { x: viewportSize.width - 2, y: viewportSize.height - 2 },
  ].find(
    ({ x, y }) =>
      x >= 0 &&
      x < viewportSize.width &&
      y >= 0 &&
      y < viewportSize.height &&
      (x < frameBox.x || x > frameRight || y < frameBox.y || y > frameBottom),
  );
  expect(outsidePoint).toBeDefined();
  if (!outsidePoint) {
    throw new Error("No visible pointer position outside the photo frame.");
  }
  await page.mouse.move(outsidePoint.x, outsidePoint.y);
}

test("Task 27 enlarges the selected photo accessibly without submitting writes", async ({
  page,
}, testInfo) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const writes = await installTask27Fixture(page);

  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(
    await page.evaluate(
      () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
  ).toBe(true);
  const photo = page.getByRole("img", { name: "After cleanup", exact: true });
  const photoFrame = page.locator("[data-photo-frame]");
  const dialog = page.getByRole("dialog", { name: "Photo details" });
  const zoomTrigger = page.getByRole("button", {
    name: "Open enlarged photo",
  });
  await expect(page.locator('button[title="Open enlarged photo"]')).toHaveCount(
    0,
  );
  const closeButton = page.getByRole("button", {
    name: "Close enlarged photo",
  });
  const nightButton = page.getByRole("button", { name: "Night", exact: true });
  const dayButton = page.getByRole("button", { name: "Day", exact: true });
  await expect(
    page.getByRole("img", { name: "Original photo before cleanup" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("img", { name: "After image, night view" }),
  ).toHaveCount(0);

  await expect(zoomTrigger).toHaveText("Click to zoom");
  expect(
    await zoomTrigger.evaluate((element) =>
      getComputedStyle(element)
        .transitionDuration.split(",")
        .every((value) => Number.parseFloat(value) <= 0.01),
    ),
  ).toBe(true);
  await expect(photo).toBeVisible();
  await expect(photo).toHaveAttribute("src", new RegExp(nightHash));

  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await movePointerOutsidePhotoFrame(page, photoFrame);
    await expect(zoomTrigger).toHaveCSS("opacity", "0");

    await expect
      .poll(async () => {
        const [frameBox, buttonBox] = await Promise.all([
          photoFrame.boundingBox(),
          zoomTrigger.boundingBox(),
        ]);
        if (!frameBox || !buttonBox) return Number.POSITIVE_INFINITY;
        const horizontalDelta = Math.abs(
          buttonBox.x + buttonBox.width / 2 - (frameBox.x + frameBox.width / 2),
        );
        const verticalDelta = Math.abs(
          buttonBox.y +
            buttonBox.height / 2 -
            (frameBox.y + frameBox.height / 2),
        );
        return Math.max(horizontalDelta, verticalDelta);
      })
      .toBeLessThanOrEqual(1);

    const photoBox = await photoFrame.boundingBox();
    const triggerBox = await zoomTrigger.boundingBox();
    expect(photoBox).not.toBeNull();
    expect(triggerBox).not.toBeNull();
    expect(
      Math.abs(
        (triggerBox?.x ?? 0) +
          (triggerBox?.width ?? 0) / 2 -
          ((photoBox?.x ?? 0) + (photoBox?.width ?? 0) / 2),
      ),
    ).toBeLessThanOrEqual(1);
    expect(
      Math.abs(
        (triggerBox?.y ?? 0) +
          (triggerBox?.height ?? 0) / 2 -
          ((photoBox?.y ?? 0) + (photoBox?.height ?? 0) / 2),
      ),
    ).toBeLessThanOrEqual(1);
    await photoFrame.hover({ position: { x: 8, y: 8 } });
    await expect(zoomTrigger).toHaveCSS("opacity", "1");

    {
      const mainSlider = page.getByRole("slider", {
        name: "Before and after comparison",
      });
      const handle = page.getByTestId("comparison-handle");
      const dragComparisonTo = async (ratio: number) => {
        const photoBox = await photo.boundingBox();
        const handleBox = await handle.boundingBox();
        expect(photoBox).not.toBeNull();
        expect(handleBox).not.toBeNull();
        const value = Number(await mainSlider.inputValue());
        const startX =
          value === 0
            ? (photoBox?.x ?? 0) + 8
            : value === 100
              ? (photoBox?.x ?? 0) + (photoBox?.width ?? 0) - 8
              : (handleBox?.x ?? 0) + (handleBox?.width ?? 0) / 2;
        const dragY = (handleBox?.y ?? 0) + (handleBox?.height ?? 0) / 2;
        await page.mouse.move(startX, dragY);
        await page.mouse.down();
        await page.mouse.move(
          (photoBox?.x ?? 0) + (photoBox?.width ?? 0) * ratio,
          dragY,
          { steps: 8 },
        );
        await page.mouse.up();
      };
      await dragComparisonTo(0.5);
      await expect(mainSlider).toHaveValue("50");
      await dragComparisonTo(0.999);
      await expect(mainSlider).toHaveValue("100");
      await dragComparisonTo(0.001);
      await expect(mainSlider).toHaveValue("0");
      await expect(dialog).not.toBeVisible();
      await mainSlider.focus();
      await page.keyboard.press("Home");
      await expect(mainSlider).toHaveAttribute("aria-valuenow", "0");
    }

    await movePointerOutsidePhotoFrame(page, photoFrame);
    await expect(zoomTrigger).toHaveCSS("opacity", "0");
    const photoImageBox = await photo.boundingBox();
    expect(photoImageBox).not.toBeNull();
    await page.mouse.click(
      (photoImageBox?.x ?? 0) + (photoImageBox?.width ?? 0) * 0.15,
      (photoImageBox?.y ?? 0) + (photoImageBox?.height ?? 0) * 0.25,
    );
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("img", { name: "After image, night view" }),
    ).toHaveAttribute("src", new RegExp(nightHash));
    await expect(dialog.getByLabel("Night view")).toBeVisible();
    const zoomAfter = dialog.getByRole("img", {
      name: "After image, night view",
    });
    await expect(zoomAfter).toHaveAttribute("src", new RegExp(nightHash));
    await expect(
      dialog.getByRole("img", { name: "Original photo before cleanup" }),
    ).toHaveAttribute("src", new RegExp(originalHash));

    const slider = dialog.getByRole("slider", {
      name: "Before and after comparison",
    });
    await expect(slider).toHaveAttribute("aria-valuenow", "0");
    await slider.focus();
    await page.keyboard.press("ArrowRight");
    await expect(slider).toHaveAttribute("aria-valuenow", "1");

    const dialogBox = await dialog.boundingBox();
    expect(dialogBox).not.toBeNull();
    expect(dialogBox?.width ?? Infinity).toBeLessThanOrEqual(width);
    expect(dialogBox?.height ?? Infinity).toBeLessThanOrEqual(height);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      ),
    ).toBe(true);
    await testInfo.attach(`task27-night-${width}x${height}`, {
      body: await page.screenshot(),
      contentType: "image/png",
    });

    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(zoomTrigger).toBeFocused();

    await photoFrame.hover({ position: { x: 8, y: 8 } });
    await expect(zoomTrigger).toHaveCSS("opacity", "1");
    await zoomTrigger.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Night view")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(zoomTrigger).toBeFocused();

    // Keyboard users can also open from the centered accessible affordance.
    await zoomTrigger.focus();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Night view")).toBeVisible();
    await closeButton.click();
    await expect(dialog).not.toBeVisible();
    await expect(zoomTrigger).toBeFocused();

    await dayButton.click();
    await expect(photo).toHaveAttribute("src", new RegExp(dayHash));
    await photoFrame.hover({ position: { x: 8, y: 8 } });
    await expect(zoomTrigger).toHaveCSS("opacity", "1");
    await zoomTrigger.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Day view")).toBeVisible();
    await expect(
      dialog.getByRole("img", { name: "After image, day view" }),
    ).toHaveAttribute("src", new RegExp(dayHash));
    await testInfo.attach(`task27-day-${width}x${height}`, {
      body: await page.screenshot(),
      contentType: "image/png",
    });
    await closeButton.click();
    await nightButton.click();
    await expect(photo).toHaveAttribute("src", new RegExp(nightHash));
  }

  await expect.poll(() => writes).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
