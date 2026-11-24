import sharp from "sharp";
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
const originalImage = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"><rect width="400" height="600" fill="#dc2626"/></svg>',
);
const cleanImage = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"><rect width="400" height="600" fill="#16a34a"/></svg>',
);

async function installTask23Fixture(page: Page) {
  await addCookieHeader(
    page.context(),
    "sb-cqgahycxekkmjgowwldo-auth-token.0=task23-photo-card-fixture",
  );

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
          body: JSON.stringify({ code: "TASK_23_FIXTURE_BLOCKED_WRITE" }),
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
                client_name: "Task 23 photo-card fixture",
                name: "Photo card",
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
          body: JSON.stringify({ job: null }),
        });
        return;
      }

      if (url.pathname.endsWith(`/assets/${originalHash}`)) {
        await route.fulfill({
          status: 200,
          contentType: "image/svg+xml",
          body: originalImage,
        });
        return;
      }
      if (url.pathname.endsWith(`/assets/${cleanHash}`)) {
        await route.fulfill({
          status: 200,
          contentType: "image/svg+xml",
          body: cleanImage,
        });
        return;
      }

      await route.fulfill({
        status: 404,
        contentType: "application/json",
        body: JSON.stringify({ code: "TASK_23_FIXTURE_ROUTE_NOT_FOUND" }),
      });
    },
  );

  return writes;
}

async function expectBlackPixel(
  element: Locator,
  xRatio: number,
  yRatio: number,
) {
  const image = await element.screenshot();
  const { data, info } = await sharp(image).removeAlpha().raw().toBuffer({
    resolveWithObject: true,
  });
  const x = Math.max(
    0,
    Math.min(info.width - 1, Math.floor(info.width * xRatio)),
  );
  const y = Math.max(
    0,
    Math.min(info.height - 1, Math.floor(info.height * yRatio)),
  );
  const index = (y * info.width + x) * info.channels;
  const color = `rgb(${data[index]}, ${data[index + 1]}, ${data[index + 2]}) at ${xRatio.toFixed(3)},${yRatio.toFixed(3)}`;
  expect(data[index], color).toBeLessThanOrEqual(12);
  expect(data[index + 1], color).toBeLessThanOrEqual(12);
  expect(data[index + 2], color).toBeLessThanOrEqual(12);
}

async function readPhotoCardLayout(page: Page) {
  return page.evaluate(() => {
    const bounds = (element: Element | null) => {
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      return {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
      };
    };
    const card = document.querySelector(
      '[aria-label="Photo for Portrait storefront"]',
    );
    const photo = document.querySelector('img[alt="After cleanup"]');
    return {
      card: bounds(card),
      composition: bounds(document.querySelector('[aria-label="Composition"]')),
      nightView: bounds(document.querySelector('[aria-label="Night View"]')),
      photo: bounds(photo),
      comparisonRadius: getComputedStyle(
        photo?.parentElement ?? photo ?? document.body,
      ).borderRadius,
      noHorizontalOverflow:
        document.documentElement.scrollWidth <= window.innerWidth + 1,
    };
  });
}

test("Task 23 keeps the portrait photo square inside a full-width black card and reaches both comparison edges", async ({
  page,
}, testInfo) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const writes = await installTask23Fixture(page);

  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  const card = page.getByRole("region", {
    name: "Photo for Portrait storefront",
  });
  const composition = page.getByRole("region", { name: "Composition" });
  const nightView = page.getByRole("region", { name: "Night View" });
  const photo = page.getByRole("img", { name: "After cleanup", exact: true });
  const slider = page.getByRole("slider", {
    name: "Before and after comparison",
  });
  const handle = page.getByTestId("comparison-handle");
  const line = page.getByTestId("comparison-line");

  await expect(photo).toBeVisible();
  await expect(photo).toHaveJSProperty("complete", true);
  await expect(slider).toHaveAttribute("aria-valuenow", "0");

  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(photo).toBeVisible();
    await expect
      .poll(async () => {
        const layout = await readPhotoCardLayout(page);
        return Math.abs(
          (layout.card?.height ?? 0) - (layout.photo?.height ?? 0),
        );
      })
      .toBeLessThan(2);
    await expect
      .poll(
        async () => {
          const layout = await readPhotoCardLayout(page);
          if (!layout.card || !layout.photo) return 0;
          return Math.min(
            layout.photo.x - layout.card.x,
            layout.card.x +
              layout.card.width -
              layout.photo.x -
              layout.photo.width,
          );
        },
        {
          message: `fitted photo gutters settle after resizing to ${width}x${height}`,
        },
      )
      .toBeGreaterThan(24);
    const layout = await readPhotoCardLayout(page);
    const cardBox = layout.card;
    const photoBox = layout.photo;
    expect(cardBox).not.toBeNull();
    expect(layout.composition).not.toBeNull();
    expect(layout.nightView).not.toBeNull();
    expect(photoBox).not.toBeNull();
    expect(
      Math.abs((cardBox?.x ?? 0) - (layout.composition?.x ?? 0)),
    ).toBeLessThan(2);
    expect(
      Math.abs((cardBox?.width ?? 0) - (layout.composition?.width ?? 0)),
    ).toBeLessThan(2);
    expect(
      Math.abs((cardBox?.x ?? 0) - (layout.nightView?.x ?? 0)),
    ).toBeLessThan(2);
    expect(
      Math.abs((cardBox?.width ?? 0) - (layout.nightView?.width ?? 0)),
    ).toBeLessThan(2);
    expect(
      Math.abs((cardBox?.height ?? 0) - (photoBox?.height ?? 0)),
      `card and fitted photo heights at ${width}x${height}`,
    ).toBeLessThan(2);
    await expect(card).toHaveCSS("background-color", "rgb(8, 8, 8)");
    expect(layout.comparisonRadius).toBe("0px");
    expect(layout.noHorizontalOverflow).toBe(true);

    const leftGutter = (photoBox?.x ?? 0) - (cardBox?.x ?? 0);
    const rightGutter =
      (cardBox?.x ?? 0) +
      (cardBox?.width ?? 0) -
      ((photoBox?.x ?? 0) + (photoBox?.width ?? 0));
    expect(leftGutter).toBeGreaterThan(24);
    expect(rightGutter).toBeGreaterThan(24);
    await expectBlackPixel(card, leftGutter / 2 / (cardBox?.width ?? 1), 0.25);
    await expectBlackPixel(
      card,
      (leftGutter + (photoBox?.width ?? 0) + rightGutter / 2) /
        (cardBox?.width ?? 1),
      0.25,
    );

    const before = await card
      .getByText("Before", { exact: true })
      .boundingBox();
    const after = await card.getByText("After", { exact: true }).boundingBox();
    expect((before?.x ?? Infinity) + (before?.width ?? 0)).toBeLessThan(
      photoBox?.x ?? 0,
    );
    expect(after?.x ?? 0).toBeGreaterThan(
      (photoBox?.x ?? 0) + (photoBox?.width ?? 0),
    );
    await testInfo.attach(`task23-${width}x${height}`, {
      body: await page.screenshot(),
      contentType: "image/png",
    });
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect
    .poll(async () => {
      const layout = await readPhotoCardLayout(page);
      return Math.abs((layout.card?.height ?? 0) - (layout.photo?.height ?? 0));
    })
    .toBeLessThan(2);
  await expect
    .poll(async () => (await readPhotoCardLayout(page)).photo?.width ?? 0)
    .toBeGreaterThan(300);
  const photoBox = (await readPhotoCardLayout(page)).photo;
  await expect(handle).toHaveAttribute("data-edge", "start");
  await expect(handle).toContainText("›");
  const dragTo = async (x: number) => {
    const handleBox = await handle.boundingBox();
    const edge = await handle.getAttribute("data-edge");
    const startX =
      edge === "start"
        ? (photoBox?.x ?? 0) + 8
        : edge === "end"
          ? (photoBox?.x ?? 0) + (photoBox?.width ?? 0) - 8
          : (handleBox?.x ?? 0) + (handleBox?.width ?? 0) / 2;
    await page.mouse.move(
      startX,
      (handleBox?.y ?? 0) + (handleBox?.height ?? 0) / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      x,
      (handleBox?.y ?? 0) + (handleBox?.height ?? 0) / 2,
      { steps: 8 },
    );
    await page.mouse.up();
  };

  await slider.focus();
  await slider.press("End");
  await expect(slider).toHaveValue("100");
  await expect(handle).toHaveAttribute("data-edge", "end");
  await expect(handle).toContainText("‹");
  await expect(line).toHaveAttribute("data-edge", "end");
  const endLineBox = await line.boundingBox();
  let visualBox = await handle.boundingBox();
  expect(
    Math.abs(
      (endLineBox?.x ?? 0) +
        (endLineBox?.width ?? 0) -
        ((photoBox?.x ?? 0) + (photoBox?.width ?? 0)),
    ),
  ).toBeLessThan(1);
  expect(
    Math.abs(
      (visualBox?.x ?? 0) +
        (visualBox?.width ?? 0) / 2 -
        ((photoBox?.x ?? 0) + (photoBox?.width ?? 0)),
    ),
  ).toBeLessThan(1);

  await dragTo((photoBox?.x ?? 0) + (photoBox?.width ?? 0) / 2);
  await expect(slider).toHaveValue("50");
  await dragTo((photoBox?.x ?? 0) + 1);
  await expect(slider).toHaveValue("0");
  await expect(handle).toHaveAttribute("data-edge", "start");
  const startLineBox = await line.boundingBox();
  visualBox = await handle.boundingBox();
  expect(Math.abs((startLineBox?.x ?? 0) - (photoBox?.x ?? 0))).toBeLessThan(1);
  expect(
    Math.abs(
      (visualBox?.x ?? 0) + (visualBox?.width ?? 0) / 2 - (photoBox?.x ?? 0),
    ),
  ).toBeLessThan(1);

  expect(writes).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
