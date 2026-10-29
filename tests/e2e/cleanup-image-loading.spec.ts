import sharp from "sharp";
import { expect, test, type Page, type Route } from "playwright/test";

import { addCookieHeader, baseUrl } from "./helpers";

const projectId = "42";
const signId = "8";
const photoVersionId = "72";
const cleanupVersionId = "22";
const originalHash = "a".repeat(64);
const cleanedHash = "c".repeat(64);
const secondPhotoVersionId = "73";
const secondCleanupVersionId = "23";
const secondOriginalHash = "b".repeat(64);
const secondCleanedHash = "d".repeat(64);
const otherSignPhotoVersionId = "74";
const otherSignCleanupVersionId = "24";
const otherSignOriginalHash = "e".repeat(64);
const otherSignCleanedHash = "f".repeat(64);
const afterColor = { red: 22, green: 163, blue: 74 };

const svg = (color: string) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${color}"/></svg>`,
  );

async function installSavedCleanupFixture(
  page: Page,
  beforeResponse: (route: Route) => Promise<void>,
  afterResponse: (route: Route) => Promise<void> = (route) =>
    route.fulfill({
      status: 200,
      contentType: "image/svg+xml",
      body: svg("#16a34a"),
    }),
  includeSecondPhoto = false,
) {
  await addCookieHeader(
    page.context(),
    "sb-cqgahycxekkmjgowwldo-auth-token.0=cleanup-image-loading-fixture",
  );

  await page.route(new RegExp(`/api/projects/${projectId}$`), (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: {
          project: {
            id: projectId,
            organization_id: "7",
            client_name: "Cleanup loading fixture",
            name: "Saved cleanup loading",
            notes: "",
            origin: "MANUAL",
            current_milestone: "details_complete",
            version: 1,
          },
          sites: [],
          contacts: [],
          surveyors: [],
          maps: [],
          signs: [
            { id: signId, name: "Illuminated storefront", placements: [] },
          ],
          opportunityLinks: [],
          stageEvents: [],
        },
      }),
    }),
  );

  await page.route(new RegExp(`/api/projects/${projectId}/mockup$`), (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: {
          projectId,
          organizationId: "7",
          signs: [
            {
              id: signId,
              name: "Illuminated storefront",
              photos: [
                {
                  id: photoVersionId,
                  cleanupSessionId: "12",
                  activeCleanupVersionId: cleanupVersionId,
                  content_hash: originalHash,
                  mime_type: "image/svg+xml",
                  width_pixels: 400,
                  height_pixels: 300,
                  created_at: "2026-10-26T00:00:00Z",
                },
                ...(includeSecondPhoto
                  ? [
                      {
                        id: secondPhotoVersionId,
                        cleanupSessionId: "13",
                        activeCleanupVersionId: secondCleanupVersionId,
                        content_hash: secondOriginalHash,
                        mime_type: "image/svg+xml",
                        width_pixels: 400,
                        height_pixels: 300,
                        created_at: "2026-10-26T00:02:00Z",
                      },
                    ]
                  : []),
              ],
              measurements: [],
              artworks: [],
              cleanups: [
                {
                  id: cleanupVersionId,
                  status: "SUCCEEDED",
                  clean_plate_hash: cleanedHash,
                  created_at: "2026-10-26T00:01:00Z",
                  sessionOwned: true,
                },
                ...(includeSecondPhoto
                  ? [
                      {
                        id: secondCleanupVersionId,
                        status: "SUCCEEDED",
                        clean_plate_hash: secondCleanedHash,
                        created_at: "2026-10-26T00:03:00Z",
                        sessionOwned: true,
                      },
                    ]
                  : []),
              ],
              concepts: [],
            },
            ...(includeSecondPhoto
              ? [
                  {
                    id: "9",
                    name: "Cafe pylon",
                    photos: [
                      {
                        id: otherSignPhotoVersionId,
                        cleanupSessionId: "14",
                        activeCleanupVersionId: otherSignCleanupVersionId,
                        content_hash: otherSignOriginalHash,
                        mime_type: "image/svg+xml",
                        width_pixels: 400,
                        height_pixels: 300,
                        created_at: "2026-10-26T00:02:00Z",
                      },
                    ],
                    measurements: [],
                    artworks: [],
                    cleanups: [
                      {
                        id: otherSignCleanupVersionId,
                        status: "SUCCEEDED",
                        clean_plate_hash: otherSignCleanedHash,
                        created_at: "2026-10-26T00:03:00Z",
                        sessionOwned: true,
                      },
                    ],
                    concepts: [],
                  },
                ]
              : []),
          ],
        },
        capabilities: {
          imageCleanup: { available: true, code: "AVAILABLE" },
        },
      }),
    }),
  );

  await page.route(
    `**/api/projects/${projectId}/assets/${cleanedHash}`,
    afterResponse,
  );
  await page.route(
    `**/api/projects/${projectId}/assets/${originalHash}`,
    beforeResponse,
  );
  if (includeSecondPhoto) {
    await page.route(
      `**/api/projects/${projectId}/assets/${secondCleanedHash}`,
      (route) =>
        route.fulfill({
          status: 200,
          contentType: "image/svg+xml",
          body: svg("#2563eb"),
        }),
    );
    await page.route(
      `**/api/projects/${projectId}/assets/${secondOriginalHash}`,
      (route) =>
        route.fulfill({
          status: 200,
          contentType: "image/svg+xml",
          body: svg("#dc2626"),
        }),
    );
    await page.route(
      `**/api/projects/${projectId}/assets/${otherSignCleanedHash}`,
      (route) =>
        route.fulfill({
          status: 200,
          contentType: "image/svg+xml",
          body: svg("#9333ea"),
        }),
    );
    await page.route(
      `**/api/projects/${projectId}/assets/${otherSignOriginalHash}`,
      (route) =>
        route.fulfill({
          status: 200,
          contentType: "image/svg+xml",
          body: svg("#f97316"),
        }),
    );
  }

  await page.route(
    `**/api/projects/${projectId}/mockup/cleanup-session?**`,
    (route) => {
      const query = new URL(route.request().url()).searchParams;
      const isSecond = query.get("photoVersionId") === secondPhotoVersionId;
      const activeSignId = signId;
      const activePhotoId = isSecond ? secondPhotoVersionId : photoVersionId;
      const activeCleanupId = isSecond
        ? secondCleanupVersionId
        : cleanupVersionId;
      const activeOriginalHash = isSecond ? secondOriginalHash : originalHash;
      const activeCleanedHash = isSecond ? secondCleanedHash : cleanedHash;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          workspace: {
            projectId,
            organizationId: "7",
            signId: activeSignId,
            photoVersionId: activePhotoId,
            sourceCurrent: true,
            session: {
              id: isSecond ? "13" : "12",
              revision: 2,
              status: "APPLIED",
              baselinePhotoVersionId: activePhotoId,
              baselineContentHash: activeOriginalHash,
              activeCleanupVersionId: activeCleanupId,
              sourceCurrent: true,
            },
            jobs: [
              {
                id: "35",
                sessionId: isSecond ? "13" : "12",
                operation: "GENERATE",
                status: "SUCCEEDED",
                sessionRevision: 2,
                cleanupVersionId: activeCleanupId,
                sourceCleanupVersionId: null,
                errorCode: null,
              },
            ],
            candidates: [],
            versions: [
              {
                id: activeCleanupId,
                jobId: "35",
                sessionId: isSecond ? "13" : "12",
                photoVersionId: activePhotoId,
                contentHash: activeCleanedHash,
                mimeType: "image/svg+xml",
                widthPixels: 400,
                heightPixels: 300,
                removeMask: [],
                keepMask: [],
                createdAt: "2026-10-26T00:01:00Z",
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
}

async function expectAfterPixel(page: Page, xRatio: number) {
  const after = page.locator('img[alt="After cleanup"]');
  const box = await after.boundingBox();
  expect(box).not.toBeNull();
  const buffer = await page.screenshot({
    clip: {
      x: (box?.x ?? 0) + (box?.width ?? 0) * xRatio,
      y: (box?.y ?? 0) + (box?.height ?? 0) * 0.75,
      width: 3,
      height: 3,
    },
  });
  const { data } = await sharp(buffer).removeAlpha().raw().toBuffer({
    resolveWithObject: true,
  });
  for (let index = 0; index < data.length; index += 3) {
    expect(data[index]).toBeCloseTo(afterColor.red, -1);
    expect(data[index + 1]).toBeCloseTo(afterColor.green, -1);
    expect(data[index + 2]).toBeCloseTo(afterColor.blue, -1);
  }
}

test("saved After stays visible at position 0 while Before is still loading", async ({
  page,
}) => {
  test.setTimeout(30_000);
  let beforeRequested = false;
  await installSavedCleanupFixture(page, async () => {
    beforeRequested = true;
    await new Promise(() => {});
  });

  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  const after = page.getByRole("img", { name: "After cleanup", exact: true });
  const before = page.locator('img[alt="Before cleanup"]');
  const slider = page.getByRole("slider", {
    name: "Before and after comparison",
  });

  await expect(after).toBeVisible();
  await expect(after).toHaveJSProperty("complete", true);
  await expect.poll(() => beforeRequested).toBe(true);
  await expect(before).toHaveJSProperty("complete", false);
  await expect(slider).toHaveAttribute("aria-valuenow", "0");
  await expect(
    page.getByRole("status", { name: "Cleanup image loading" }),
  ).toHaveCount(0);
  await expectAfterPixel(page, 0.5);

  await slider.fill("50");
  await expect(slider).toHaveAttribute("aria-valuenow", "50");
  await expect(before).toHaveAttribute("fetchpriority", "high");
  await expectAfterPixel(page, 0.25);
  await expectAfterPixel(page, 0.75);
});

test("preloads Before while After is loading without revealing the original", async ({
  page,
}) => {
  test.setTimeout(30_000);
  let releaseAfter!: () => void;
  const afterGate = new Promise<void>((resolve) => {
    releaseAfter = resolve;
  });
  await installSavedCleanupFixture(
    page,
    async (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#dc2626"),
      }),
    async (route) => {
      await afterGate;
      await route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#16a34a"),
      });
    },
  );

  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  const after = page.locator('img[alt="After cleanup"]');
  const before = page.locator('img[alt="Before cleanup"]');
  const slider = page.getByRole("slider", {
    name: "Before and after comparison",
  });

  await expect(before).toHaveJSProperty("complete", true);
  await expect(before).toBeHidden();
  await expect(after).toHaveJSProperty("complete", false);
  releaseAfter();
  await expect(after).toBeVisible();
  await expect(after).toHaveJSProperty("complete", true);
  await expect(slider).toHaveAttribute("aria-valuenow", "0");
  await expectAfterPixel(page, 0.5);
});

test("failed Before never replaces the saved After with a black surface", async ({
  page,
}) => {
  test.setTimeout(30_000);
  await installSavedCleanupFixture(page, async (route) => {
    await route.abort("failed");
  });

  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  const after = page.getByRole("img", { name: "After cleanup", exact: true });
  const slider = page.getByRole("slider", {
    name: "Before and after comparison",
  });

  await expect(after).toBeVisible();
  await expect(after).toHaveJSProperty("complete", true);
  await slider.fill("100");
  await expect(slider).toHaveAttribute("aria-valuenow", "100");
  await expectAfterPixel(page, 0.25);
  await expectAfterPixel(page, 0.75);
});

test("falls back to the saved original when the display image variant fails", async ({
  page,
}) => {
  test.setTimeout(30_000);
  await installSavedCleanupFixture(page, async (route) =>
    route.fulfill({
      status: 200,
      contentType: "image/svg+xml",
      body: svg("#ef4444"),
    }),
  );
  let originalFallbackRequested = false;
  await page.route(
    (url) =>
      url.pathname.endsWith(`/assets/${cleanedHash}`) &&
      url.searchParams.get("variant") === "display",
    (route) => route.fulfill({ status: 400, body: "transform unavailable" }),
  );
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (
      url.pathname.endsWith(`/assets/${cleanedHash}`) &&
      !url.searchParams.has("variant")
    )
      originalFallbackRequested = true;
  });

  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  const after = page.getByRole("img", { name: "After cleanup", exact: true });
  await expect(after).toBeVisible();
  await expect(after).toHaveJSProperty("complete", true);
  await expect.poll(() => originalFallbackRequested).toBe(true);
  await expectAfterPixel(page, 0.5);
});

test("warms only the intended saved After image before switching photos", async ({
  page,
}) => {
  test.setTimeout(30_000);
  await installSavedCleanupFixture(
    page,
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#dc2626"),
      }),
    undefined,
    true,
  );

  let secondAfterRequested = false;
  let otherSignAfterRequested = false;
  page.on("response", (response) => {
    if (response.url().includes(secondCleanedHash)) secondAfterRequested = true;
    if (response.url().includes(otherSignCleanedHash))
      otherSignAfterRequested = true;
  });
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  await expect(page.getByRole("img", { name: "After cleanup" })).toBeVisible();
  await expect(
    page
      .getByRole("button", { name: "View Cafe pylon, photo 1" })
      .locator("img"),
  ).toHaveAttribute("fetchpriority", "low");
  await expect(
    page
      .getByRole("button", { name: "View Illuminated storefront, photo 2" })
      .locator("img"),
  ).toHaveAttribute("fetchpriority", "low");
  expect(secondAfterRequested).toBe(false);
  expect(otherSignAfterRequested).toBe(false);

  await page.getByRole("button", { name: "View Cafe pylon, photo 1" }).hover();
  await expect.poll(() => otherSignAfterRequested).toBe(true);

  await page.getByRole("button", { name: "View Cafe pylon, photo 1" }).click();
  await expect(
    page.getByRole("img", { name: "After cleanup" }),
  ).toHaveJSProperty("complete", true);
  expect(
    await page.locator('img[alt="After cleanup"]').getAttribute("src"),
  ).toContain(otherSignCleanedHash);

  await page
    .getByRole("button", { name: "View Illuminated storefront, photo 2" })
    .hover();
  await expect.poll(() => secondAfterRequested).toBe(true);

  const switchStartedAt = Date.now();
  await page
    .getByRole("button", { name: "View Illuminated storefront, photo 2" })
    .click();
  const secondAfter = page.getByRole("img", { name: "After cleanup" });
  await expect(secondAfter).toBeVisible();
  await expect(secondAfter).toHaveJSProperty("complete", true);
  await expect(
    page.getByRole("status", { name: "Cleanup image loading" }),
  ).toHaveCount(0);
  expect(Date.now() - switchStartedAt).toBeLessThan(250);

  await page
    .getByRole("button", { name: "View Illuminated storefront, photo 1" })
    .click();
  await expect(
    page.getByRole("img", { name: "After cleanup" }),
  ).toHaveJSProperty("complete", true);
  await page
    .getByRole("button", { name: "View Illuminated storefront, photo 2" })
    .click();
  await expect(
    page.getByRole("img", { name: "After cleanup" }),
  ).toHaveJSProperty("complete", true);
  expect(
    await page.locator('img[alt="After cleanup"]').getAttribute("src"),
  ).toContain(secondCleanedHash);
});
