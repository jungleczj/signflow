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

async function clickPhotoAwayFromControls(photo: Locator) {
  const box = await photo.boundingBox();
  expect(box).not.toBeNull();
  await photo
    .page()
    .mouse.click(
      (box?.x ?? 0) + (box?.width ?? 0) * 0.35,
      (box?.y ?? 0) + (box?.height ?? 0) * 0.25,
    );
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
  const dialog = page.getByRole("dialog", { name: "Photo details" });
  const zoomTrigger = page.getByRole("button", {
    name: "Open enlarged photo",
  });
  const closeButton = page.getByRole("button", {
    name: "Close enlarged photo",
  });
  const nightButton = page.getByRole("button", { name: "Night", exact: true });
  const dayButton = page.getByRole("button", { name: "Day", exact: true });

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

    if (width === 1440) {
      const mainSlider = page.getByRole("slider", {
        name: "Before and after comparison",
      });
      const handle = page.getByTestId("comparison-handle");
      const photoBox = await photo.boundingBox();
      const handleBox = await handle.boundingBox();
      expect(photoBox).not.toBeNull();
      expect(handleBox).not.toBeNull();
      const dragY = (handleBox?.y ?? 0) + (handleBox?.height ?? 0) / 2;
      await page.mouse.move((photoBox?.x ?? 0) + 8, dragY);
      await page.mouse.down();
      await page.mouse.move(
        (photoBox?.x ?? 0) + (photoBox?.width ?? 0) / 2,
        dragY,
        { steps: 8 },
      );
      await page.mouse.up();
      await expect(dialog).not.toBeVisible();
      await mainSlider.focus();
      await page.keyboard.press("Home");
      await expect(mainSlider).toHaveAttribute("aria-valuenow", "0");
    }

    // The image event is tested away from the comparison range's centered hit area.
    await clickPhotoAwayFromControls(photo);
    await expect(dialog).toBeVisible();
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

    // Keyboard users can also open from the explicit accessible affordance.
    await zoomTrigger.focus();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Night view")).toBeVisible();
    await closeButton.click();
    await expect(dialog).not.toBeVisible();
    await expect(zoomTrigger).toBeFocused();

    await dayButton.click();
    await expect(photo).toHaveAttribute("src", new RegExp(dayHash));
    await clickPhotoAwayFromControls(photo);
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
