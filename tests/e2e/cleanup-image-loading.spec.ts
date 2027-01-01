import sharp from "sharp";
import { expect, test, type Page, type Route } from "playwright/test";

import { handleMockupGenerationRestore } from "../../apps/web/src/lib/projects/mockup-generation-lifecycle-http";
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
const artworkHash = "9".repeat(64);
const afterColor = { red: 22, green: 163, blue: 74 };

const svg = (color: string) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${color}"/></svg>`,
  );

async function blockUnconfiguredApiRequests(page: Page) {
  const requests: string[] = [];
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    requests.push(`${request.method()} ${new URL(request.url()).pathname}`);
    await route.fulfill({
      status: 405,
      json: { code: "UNCONFIGURED_FIXTURE_REQUEST" },
    });
  });
  return requests;
}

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
  includeArtwork = false,
  useSignedDisplayUrls = false,
  cleanupSessionReadDelayMs = 0,
  readGeneratedMockups?: () => readonly Record<string, unknown>[],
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
          ...(useSignedDisplayUrls
            ? {
                assetDisplayUrls: {
                  [originalHash]: `https://storage.example/storage/v1/render/image/sign/project-assets/7/${originalHash}`,
                  [cleanedHash]: `https://storage.example/storage/v1/render/image/sign/project-assets/7/${cleanedHash}`,
                },
              }
            : {}),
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
              artworks: includeArtwork
                ? [
                    {
                      id: "13",
                      photo_version_id: photoVersionId,
                      content_hash: artworkHash,
                      mime_type: "image/svg+xml",
                      width_pixels: 200,
                      height_pixels: 80,
                      created_at: "2026-10-26T00:00:00Z",
                    },
                  ]
                : [],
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
              ...(readGeneratedMockups
                ? { generatedMockups: readGeneratedMockups() }
                : {}),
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
          generateMockups: true,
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
  if (includeArtwork) {
    await page.route(
      new RegExp(`/api/projects/${projectId}/assets/${artworkHash}(?:\\?.*)?$`),
      (route) =>
        route.fulfill({
          status: 200,
          contentType: "image/svg+xml",
          body: svg("#000000"),
        }),
    );
  }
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
    async (route) => {
      if (cleanupSessionReadDelayMs > 0)
        await new Promise((resolve) =>
          setTimeout(resolve, cleanupSessionReadDelayMs),
        );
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
  // The editor opens at Composition. Pixel samples and absolute mouse
  // positions must be measured after bringing the canvas into the viewport.
  await after.scrollIntoViewIfNeeded();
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

test("recovers expired signed Before and saved Cleanup images through their authorized proxy URLs", async ({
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
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#16a34a"),
      }),
    false,
    false,
    true,
    1_000,
  );

  const failedSignedHashes = new Set<string>();
  const proxyFallbackRequests = new Map<string, number>();
  let cleanupWrites = 0;
  await page.route(
    (url) =>
      url.hostname === "storage.example" &&
      url.pathname.includes("/storage/v1/render/image/sign/"),
    async (route) => {
      const url = new URL(route.request().url());
      const hash = url.pathname.split("/").at(-1) ?? "";
      failedSignedHashes.add(hash);
      await route.fulfill({ status: 403, body: "expired signature" });
    },
  );
  await page.route(
    (url) =>
      url.pathname.startsWith(`/api/projects/${projectId}/assets/`) &&
      url.searchParams.get("variant") === "display",
    async (route) => {
      const url = new URL(route.request().url());
      const hash = url.pathname.split("/").at(-1) ?? "";
      proxyFallbackRequests.set(
        hash,
        (proxyFallbackRequests.get(hash) ?? 0) + 1,
      );
      await route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg(hash === cleanedHash ? "#16a34a" : "#dc2626"),
      });
    },
  );
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      /cleanup|generation/i.test(new URL(request.url()).pathname)
    )
      cleanupWrites += 1;
  });

  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  const after = page.getByRole("img", { name: "After cleanup", exact: true });
  const before = page.getByRole("img", { name: "Before cleanup", exact: true });
  await expect(after).toBeVisible();
  await expect(after).toHaveAttribute(
    "src",
    new URL(
      `/api/projects/${projectId}/assets/${cleanedHash}?variant=display`,
      baseUrl,
    ).href,
  );
  await expect(before).toHaveAttribute(
    "src",
    new URL(
      `/api/projects/${projectId}/assets/${originalHash}?variant=display`,
      baseUrl,
    ).href,
  );
  await expect(after).toHaveJSProperty("naturalWidth", 400);
  await expect(before).toHaveJSProperty("naturalWidth", 400);
  await expect.poll(() => failedSignedHashes.has(originalHash)).toBe(true);
  await expect.poll(() => failedSignedHashes.has(cleanedHash)).toBe(true);
  await expect
    .poll(() => proxyFallbackRequests.get(originalHash) ?? 0)
    .toBeGreaterThan(0);
  await expect
    .poll(() => proxyFallbackRequests.get(cleanedHash) ?? 0)
    .toBeGreaterThan(0);
  expect(cleanupWrites).toBe(0);

  await page
    .getByRole("button", { name: "Open enlarged photo" })
    .evaluate((button: HTMLButtonElement) => button.click());
  await expect(page.getByTestId("photo-zoom-dialog")).toBeVisible();
  const zoomAfter = page.getByRole("img", {
    name: "After image, day view",
  });
  const zoomBefore = page.getByRole("img", {
    name: "Original photo before cleanup",
  });
  await expect(zoomAfter).toHaveAttribute(
    "src",
    new URL(
      `/api/projects/${projectId}/assets/${cleanedHash}?variant=display`,
      baseUrl,
    ).href,
  );
  await expect(zoomBefore).toHaveAttribute(
    "src",
    new URL(
      `/api/projects/${projectId}/assets/${originalHash}?variant=display`,
      baseUrl,
    ).href,
  );
  await expect(zoomAfter).toHaveJSProperty("naturalWidth", 400);
  await expect(zoomBefore).toHaveJSProperty("naturalWidth", 400);
  expect(cleanupWrites).toBe(0);
});

test("does not retry a failed authorized proxy fallback", async ({ page }) => {
  test.setTimeout(30_000);
  await installSavedCleanupFixture(
    page,
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#dc2626"),
      }),
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#16a34a"),
      }),
    false,
    false,
    true,
    5_000,
  );

  let failedSignedAfterRequests = 0;
  let proxyAfterFallbackRequests = 0;
  let cleanupWrites = 0;
  await page.route(
    (url) =>
      url.hostname === "storage.example" &&
      url.pathname.endsWith(`/${cleanedHash}`),
    async (route) => {
      failedSignedAfterRequests += 1;
      await route.fulfill({ status: 403, body: "expired signature" });
    },
  );
  await page.route(
    (url) =>
      url.pathname.endsWith(`/assets/${cleanedHash}`) &&
      url.searchParams.get("variant") === "display",
    async (route) => {
      proxyAfterFallbackRequests += 1;
      await route.fulfill({ status: 403, body: "asset unavailable" });
    },
  );
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      /cleanup|generation/i.test(new URL(request.url()).pathname)
    )
      cleanupWrites += 1;
  });

  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  await expect.poll(() => proxyAfterFallbackRequests).toBeGreaterThan(0);
  await expect.poll(() => failedSignedAfterRequests).toBeGreaterThan(0);
  const firstProxyFailureCount = proxyAfterFallbackRequests;
  await page.waitForTimeout(250);
  expect(proxyAfterFallbackRequests).toBe(firstProxyFailureCount);
  expect(cleanupWrites).toBe(0);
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

test("waits for saved Before and After fixture images to decode before switching", async ({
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

  await page.addInitScript(
    (hashes) => {
      const originalDecode = HTMLImageElement.prototype.decode;
      const decodeStarted = new Set<string>();
      const decodeResolvers = new Map<string, (() => void)[]>();
      HTMLImageElement.prototype.decode = function () {
        const src = this.currentSrc || this.src;
        const hash = hashes.find((candidate) => src.includes(candidate));
        if (!hash) return originalDecode.call(this);
        decodeStarted.add(hash);
        return new Promise<void>((resolve) => {
          const resolvers = decodeResolvers.get(hash) ?? [];
          resolvers.push(resolve);
          decodeResolvers.set(hash, resolvers);
        });
      };
      Object.defineProperty(window, "__cleanupWarmDecodeGate", {
        configurable: true,
        value: {
          started: () => [...decodeStarted],
          release: (hash: string) => {
            for (const resolve of decodeResolvers.get(hash) ?? []) resolve();
            decodeResolvers.delete(hash);
          },
        },
      });
    },
    [secondCleanedHash, secondOriginalHash],
  );

  let releaseSecondAfter!: () => void;
  let releaseSecondBefore!: () => void;
  const secondAfterGate = new Promise<void>(
    (resolve) => (releaseSecondAfter = resolve),
  );
  const secondBeforeGate = new Promise<void>(
    (resolve) => (releaseSecondBefore = resolve),
  );
  await page.route(
    `**/api/projects/${projectId}/assets/${secondCleanedHash}`,
    async (route) => {
      await secondAfterGate;
      await route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#2563eb"),
      });
    },
  );
  await page.route(
    `**/api/projects/${projectId}/assets/${secondOriginalHash}`,
    async (route) => {
      await secondBeforeGate;
      await route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#dc2626"),
      });
    },
  );

  let secondAfterRequested = false;
  let secondBeforeRequested = false;
  let otherSignAfterRequested = false;
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (
      url.searchParams.get("variant") === "display" &&
      url.pathname.endsWith(`/assets/${secondCleanedHash}`)
    )
      secondAfterRequested = true;
    if (
      url.searchParams.get("variant") === "display" &&
      url.pathname.endsWith(`/assets/${secondOriginalHash}`)
    )
      secondBeforeRequested = true;
    if (
      url.searchParams.get("variant") === "display" &&
      url.pathname.endsWith(`/assets/${otherSignCleanedHash}`)
    )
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
  ).toHaveAttribute("fetchpriority", "auto");
  await expect(
    page
      .getByRole("button", { name: "View Illuminated storefront, photo 2" })
      .locator("img"),
  ).toHaveAttribute("fetchpriority", "auto");
  expect(secondAfterRequested).toBe(false);
  expect(otherSignAfterRequested).toBe(false);

  await page.getByRole("button", { name: "View Cafe pylon, photo 1" }).hover();
  await expect.poll(() => otherSignAfterRequested).toBe(true);

  await page.getByRole("button", { name: "View Cafe pylon, photo 1" }).click();
  await expect
    .poll(() => page.locator('img[alt="After cleanup"]').getAttribute("src"))
    .toContain(otherSignCleanedHash);
  await expect(
    page.getByRole("img", { name: "After cleanup" }),
  ).toHaveJSProperty("complete", true);

  await page
    .getByRole("button", { name: "View Illuminated storefront, photo 2" })
    .hover();
  await expect.poll(() => secondAfterRequested).toBe(true);
  await expect.poll(() => secondBeforeRequested).toBe(true);

  const firstSignPhoto = page.getByRole("button", {
    name: "View Cafe pylon, photo 1",
  });
  const secondSignPhoto = page.getByRole("button", {
    name: "View Illuminated storefront, photo 2",
  });
  await secondSignPhoto.click();
  await expect(firstSignPhoto).toHaveAttribute("aria-pressed", "false");
  await expect(secondSignPhoto).toHaveAttribute("aria-pressed", "true");

  releaseSecondAfter();
  releaseSecondBefore();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const gate = (
          window as Window & {
            __cleanupWarmDecodeGate?: { started: () => string[] };
          }
        ).__cleanupWarmDecodeGate;
        return gate?.started() ?? [];
      }),
    )
    .toEqual(expect.arrayContaining([secondCleanedHash, secondOriginalHash]));
  await expect(firstSignPhoto).toHaveAttribute("aria-pressed", "false");
  await expect(secondSignPhoto).toHaveAttribute("aria-pressed", "true");

  await page.evaluate(
    (hashes) => {
      const gate = (
        window as Window & {
          __cleanupWarmDecodeGate?: { release: (hash: string) => void };
        }
      ).__cleanupWarmDecodeGate;
      for (const hash of hashes) gate?.release(hash);
    },
    [secondCleanedHash, secondOriginalHash],
  );
  await expect(firstSignPhoto).toHaveAttribute("aria-pressed", "false");
  await expect(secondSignPhoto).toHaveAttribute("aria-pressed", "true");

  const secondAfter = page.getByRole("img", { name: "After cleanup" });
  await expect(secondAfter).toBeVisible();
  await expect(secondAfter).toHaveJSProperty("complete", true);
  await expect(
    page.getByRole("status", { name: "Cleanup image loading" }),
  ).toHaveCount(0);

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

test("pending mockup survives an expired saved image and shows a first DAY preview before publication", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.name));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text().slice(0, 120));
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const unexpected = await blockUnconfiguredApiRequests(page);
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
  await page.routeWebSocket(/\/realtime\/v1\/websocket/, () => {});
  const image = (route: Route) =>
    route.fulfill({ contentType: "image/svg+xml", body: svg("#16a34a") });
  await installSavedCleanupFixture(page, image, undefined, false, true);
  const asset = (digit: string) =>
    `/api/projects/${projectId}/assets/${digit.repeat(64)}`;
  await page.route(`**/api/projects/${projectId}/assets/*?variant=*`, image);
  for (const digit of ["1", "3", "4", "5", "6"])
    await page.route(`**${asset(digit)}`, image);
  await page.route(`**${asset("2")}*`, (route) =>
    route.fulfill({ contentType: "image/png", body: "expired" }),
  );
  await page.route(
    `**/api/projects/${projectId}/local-sign-codes?**`,
    (route) => route.fulfill({ json: { rules: [] } }),
  );
  await page.route(`**/api/projects/${projectId}/budget-estimate?**`, (route) =>
    route.fulfill({ json: { estimate: null } }),
  );
  const saved = {
    id: "88",
    status: "SUCCEEDED",
    cleanupVersionId,
    artworkVersionId: "13",
    renderedArtworkVersionIds: ["13"],
    renderedTextLineIds: [],
    dayUrl: asset("1"),
    nightUrl: asset("2"),
    errorCode: null,
  };
  let posts = 0;
  let pendingReads = 0;
  let publish = false;
  let queued = false;
  let resumed = 0;
  const firstStatus = Promise.withResolvers<void>();
  await page.route(
    `**/api/projects/${projectId}/mockup/generation*`,
    async (route) => {
      if (route.request().method() === "POST") {
        if (
          new URL(route.request().url()).searchParams.get("resume") === "89"
        ) {
          expect(route.request().headers()["idempotency-key"]).toBe(
            "resume:89",
          );
          resumed++;
          queued = false;
          return route.fulfill({ status: 202 });
        }
        posts++;
        return route.fulfill({
          status: 202,
          json: { jobId: "89", status: "QUEUED" },
        });
      }
      const jobId = new URL(route.request().url()).searchParams.get("jobId");
      if (jobId === "88")
        return route.fulfill({
          json: { job: { ...saved, nightUrl: asset("3") } },
        });
      if (jobId !== "89") return route.fulfill({ json: { job: saved } });
      pendingReads++;
      await firstStatus.promise;
      const job = publish
        ? { ...saved, id: "89", dayUrl: asset("5"), nightUrl: asset("6") }
        : {
            id: "89",
            status: queued ? "QUEUED" : "RUNNING",
            canResume: queued,
            cleanupVersionId,
            errorCode: null,
            dayUrl: null,
            nightUrl: null,
            preview: {
              candidateId: "day-1",
              dayUrl: asset("4"),
              nightUrl: null,
            },
          };
      return route.fulfill({ json: { job } });
    },
  );
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  const after = page.locator('img[alt="After cleanup"]');
  const overlay = page.getByTestId("mockup-generation-overlay");
  const night = page.getByRole("button", { name: "Night", exact: true });
  await expect(after).toHaveAttribute(
    "src",
    new URL(asset("1") + "?variant=display", baseUrl).href,
  );
  const sizes = [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ] as const;
  const overflow = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
  const settleLayout = () =>
    page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
  const baseline = new Map<number, number>();
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await settleLayout();
    baseline.set(width, await overflow());
  }

  await page.setViewportSize({ width: 1280, height: 720 });
  await page
    .getByRole("button", { name: "Update Mockup", exact: true })
    .click();
  await expect.poll(() => pendingReads).toBe(1);
  try {
    await night.focus();
    await expect(night).toBeFocused();
    await night.press("Enter");
    await expect(after).toHaveAttribute(
      "src",
      new URL(asset("3") + "?variant=display", baseUrl).href,
    );
  } finally {
    firstStatus.resolve();
  }
  await expect(after).toHaveAttribute(
    "src",
    new URL(asset("4") + "?variant=display", baseUrl).href,
  );
  await expect(overlay).toContainText("Refining your mockup");
  await expect(night).toBeDisabled();
  queued = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => resumed).toBe(1);
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await expect(overlay).toBeVisible();
    await expect(after).toHaveAttribute(
      "src",
      new URL(asset("4") + "?variant=display", baseUrl).href,
    );
    await settleLayout();
    await page.screenshot({
      path: test.info().outputPath("first-day-" + width + ".png"),
    });
    // Measure the preview itself and compare the page with the same saved
    // editor before generation. The separate whole-page gate covers Group.
    const bounds = await overlay.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    const pageOverflow = await overflow();
    test.info().annotations.push({
      type: "horizontal-overflow",
      description: JSON.stringify({
        width,
        before: baseline.get(width),
        preview: pageOverflow,
      }),
    });
    expect(pageOverflow).toBeLessThanOrEqual(baseline.get(width)!);
  }
  publish = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(overlay).toHaveCount(0);
  await expect(after).toHaveAttribute(
    "src",
    new URL(asset("6") + "?variant=display", baseUrl).href,
  );
  await expect(night).toBeEnabled();
  expect(posts).toBe(1);
  expect(resumed).toBe(1);
  expect(unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

test("selects an artwork when dragging it so resize handles become available", async ({
  page,
}) => {
  await installSavedCleanupFixture(
    page,
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#dc2626"),
      }),
    undefined,
    false,
    true,
  );
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );

  const artwork = page.getByRole("group", { name: /Move artwork 1/ });
  await expect(artwork).toBeVisible();
  await artwork.scrollIntoViewIfNeeded();
  const box = await artwork.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(
    (box?.x ?? 0) + (box?.width ?? 0) / 2,
    (box?.y ?? 0) + (box?.height ?? 0) / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    (box?.x ?? 0) + (box?.width ?? 0) / 2 + 24,
    (box?.y ?? 0) + (box?.height ?? 0) / 2,
  );
  await page.mouse.up();

  await expect(artwork).toHaveAttribute("data-selected", "true");
  await expect(
    page.getByRole("button", { name: "Resize artwork 1", exact: true }),
  ).toBeVisible();
});

test("keeps the active composition state while switching photo thumbnails", async ({
  page,
}) => {
  const unconfiguredRequests = await blockUnconfiguredApiRequests(page);
  await page.route(
    `**/api/projects/${projectId}/mockup/generation*`,
    (route) => {
      expect(route.request().method()).toBe("GET");
      return route.fulfill({ json: { job: null } });
    },
  );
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
    true,
  );
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );

  const artworkPreview = page.getByRole("img", {
    name: "2D artwork preview",
  });
  await expect(artworkPreview).toBeVisible();
  const comparisonPhoto = page.getByRole("img", { name: "After cleanup" });
  await expect(comparisonPhoto).toHaveJSProperty("complete", true);
  await comparisonPhoto.scrollIntoViewIfNeeded();
  const comparisonBox = await comparisonPhoto.boundingBox();
  expect(comparisonBox).not.toBeNull();
  const previewPixel = async () => {
    const bytes = await page.screenshot({
      clip: {
        x: (comparisonBox?.x ?? 0) + (comparisonBox?.width ?? 0) * 0.1,
        y: (comparisonBox?.y ?? 0) + (comparisonBox?.height ?? 0) * 0.2,
        width: 1,
        height: 1,
      },
    });
    const { data } = await sharp(bytes).removeAlpha().raw().toBuffer({
      resolveWithObject: true,
    });
    return [...data];
  };
  expect(await previewPixel()).toEqual([
    afterColor.red,
    afterColor.green,
    afterColor.blue,
  ]);
  const comparisonSlider = page.getByRole("slider", {
    name: "Before and after comparison",
  });
  await comparisonSlider.focus();
  await comparisonSlider.press("End");
  await expect(comparisonSlider).toHaveValue("100");
  expect(await previewPixel()).toEqual([220, 38, 38]);
  const handle = page.getByTestId("comparison-handle");
  const photoBounds = await comparisonPhoto.boundingBox();
  const rightHandleBounds = await handle.boundingBox();
  expect(
    Math.abs(
      (rightHandleBounds?.x ?? Infinity) +
        (rightHandleBounds?.width ?? 0) / 2 -
        ((photoBounds?.x ?? 0) + (photoBounds?.width ?? 0)),
    ),
  ).toBeLessThan(1);
  await comparisonSlider.press("Home");
  const leftHandleBounds = await handle.boundingBox();
  expect(
    Math.abs(
      (leftHandleBounds?.x ?? Infinity) +
        (leftHandleBounds?.width ?? 0) / 2 -
        (photoBounds?.x ?? 0),
    ),
  ).toBeLessThan(1);

  const editableArtwork = page.getByRole("group", { name: /Move artwork 1/ });
  const initialArtworkBox = await editableArtwork.boundingBox();
  expect(initialArtworkBox).not.toBeNull();
  const initialLeft = await editableArtwork.evaluate((element) =>
    Number.parseFloat((element as HTMLElement).style.left),
  );
  await page.mouse.move(
    (initialArtworkBox?.x ?? 0) + (initialArtworkBox?.width ?? 0) / 2,
    (initialArtworkBox?.y ?? 0) + (initialArtworkBox?.height ?? 0) / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    (initialArtworkBox?.x ?? 0) + (initialArtworkBox?.width ?? 0) / 2 + 36,
    (initialArtworkBox?.y ?? 0) + (initialArtworkBox?.height ?? 0) / 2 - 18,
  );
  await page.mouse.up();
  await expect
    .poll(() =>
      editableArtwork.evaluate((element) =>
        Number.parseFloat((element as HTMLElement).style.left),
      ),
    )
    .toBeGreaterThan(initialLeft + 5);
  await expect(editableArtwork).toHaveAttribute("data-selected", "true");

  const resizeHandle = page.getByRole("button", {
    name: "Resize artwork 1",
    exact: true,
  });
  await expect(resizeHandle).toBeVisible();
  const resizeBox = await resizeHandle.boundingBox();
  expect(resizeBox).not.toBeNull();
  await page.mouse.move(
    (resizeBox?.x ?? 0) + (resizeBox?.width ?? 0) / 2,
    (resizeBox?.y ?? 0) + (resizeBox?.height ?? 0) / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    (resizeBox?.x ?? 0) + (resizeBox?.width ?? 0) / 2 + 20,
    (resizeBox?.y ?? 0) + (resizeBox?.height ?? 0) / 2,
  );
  await page.mouse.up();
  const editedPlacement = await editableArtwork.getAttribute("style");
  expect(
    Number.parseFloat(editedPlacement?.match(/width: ([\d.]+)%/)?.[1] ?? "0"),
  ).toBeGreaterThan(62);
  await page.getByRole("heading", { name: "Illuminated storefront" }).click();
  await expect(resizeHandle).toBeHidden();

  const signType = page.getByRole("button", {
    name: "Channel Letters",
    exact: true,
  });
  await expect(signType).toBeVisible();
  await signType.click();
  await page.getByRole("option", { name: "Cabinet/Lightbox Sign" }).click();
  const selectedSignType = page.getByRole("button", {
    name: "Cabinet/Lightbox Sign",
    exact: true,
  });
  await expect(selectedSignType).toBeVisible();
  // A cabinet keeps the edited placement but uses the 72 × 24 face,
  // not the uploaded SVG's 400 × 300 intrinsic ratio.
  const cabinetPlacement = editedPlacement!.replace(
    "aspect-ratio: 400 / 300;", "aspect-ratio: 72 / 24; border-width: 0px;",
  );
  await expect(editableArtwork).toHaveAttribute("style", cabinetPlacement);
  const nightView = page.getByRole("switch", { name: "Generate night view" });
  await expect(nightView).toHaveAttribute("aria-checked", "true");
  await nightView.click();
  await expect(nightView).toHaveAttribute("aria-checked", "false");
  await page.getByRole("button", { name: "Collapse" }).click();
  await expect(selectedSignType).toBeHidden();
  await page
    .getByRole("button", { name: "View Illuminated storefront, photo 2" })
    .click();
  await expect(page.getByRole("button", { name: "Expand" })).toBeVisible();
  await page.getByRole("button", { name: "Expand" }).click();
  await expect(selectedSignType).toHaveCount(0);
  await expect(artworkPreview).toHaveCount(0);
  await expect(
    page.getByText("Add artwork or text to start building your sign"),
  ).toBeVisible();
  await expect(nightView).toHaveAttribute("aria-checked", "true");
  await nightView.click();
  await expect(nightView).toHaveAttribute("aria-checked", "false");

  const otherPhoto = page.getByRole("button", {
    name: "View Cafe pylon, photo 1",
  });
  await otherPhoto.click();
  await expect(otherPhoto).toHaveAttribute("aria-pressed", "true");
  await expect(selectedSignType).toHaveCount(0);
  await expect(artworkPreview).toHaveCount(0);
  await expect(nightView).toHaveAttribute("aria-checked", "true");

  const firstPhoto = page.getByRole("button", {
    name: "View Illuminated storefront, photo 2",
  });
  await firstPhoto.click();
  await expect(firstPhoto).toHaveAttribute("aria-pressed", "true");
  await expect(selectedSignType).toHaveCount(0);
  await expect(nightView).toHaveAttribute("aria-checked", "false");
  await page
    .getByRole("button", { name: "View Illuminated storefront, photo 1" })
    .click();
  await expect(selectedSignType).toBeVisible();
  await expect(nightView).toHaveAttribute("aria-checked", "false");
  await expect(editableArtwork).toHaveAttribute("style", cabinetPlacement);
  await page.reload();
  await expect(selectedSignType).toBeVisible();
  await expect(nightView).toHaveAttribute("aria-checked", "false");
  await expect(editableArtwork).toHaveAttribute("style", cabinetPlacement);
  expect(
    unconfiguredRequests.filter((request) => !request.startsWith("GET ")),
  ).toEqual([]);
});

test("shows newly uploaded 2D artwork only on the photo it belongs to", async ({
  page,
}) => {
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
    true,
  );
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );

  const photoArtwork = page.getByRole("img", { name: "2D artwork preview" });
  await expect(photoArtwork).toBeVisible();
  await page
    .getByRole("button", { name: "View Illuminated storefront, photo 2" })
    .click();
  await expect(photoArtwork).toBeHidden();
  await page
    .getByRole("button", { name: "View Illuminated storefront, photo 1" })
    .click();
  await expect(photoArtwork).toBeVisible();
});

test("includes the selected photo ID when uploading replacement artwork", async ({
  page,
}) => {
  const unconfiguredRequests = await blockUnconfiguredApiRequests(page);
  const preflightPhotos: string[] = [];
  let releasePhotoPreflight!: () => void;
  const photoPreflight = new Promise<void>((resolve) => {
    releasePhotoPreflight = resolve;
  });
  await page.route(
    `**/api/projects/${projectId}/mockup/generation*`,
    async (route) => {
      expect(route.request().method()).toBe("GET");
      const query = new URL(route.request().url()).searchParams;
      expect(query.get("signId")).toBe(signId);
      const photoId = query.get("photoVersionId") ?? "";
      expect([photoVersionId, secondPhotoVersionId]).toContain(photoId);
      preflightPhotos.push(photoId);
      if (photoId === secondPhotoVersionId) await photoPreflight;
      await route.fulfill({ json: { job: null } });
    },
  );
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
    false,
  );
  let uploadRequestCount = 0;
  let uploadBody = "";
  await page.route("**/api/projects/project-assets", async (route) => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().headers()["idempotency-key"]).toBeTruthy();
    uploadRequestCount += 1;
    uploadBody = route.request().postDataBuffer()?.toString("utf8") ?? "";
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ assetVersionId: "31" }),
    });
  });
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  await page
    .getByRole("button", { name: "View Illuminated storefront, photo 2" })
    .click();
  await page.getByLabel("Upload Artwork").setInputFiles({
    name: "replacement.svg",
    mimeType: "image/svg+xml",
    buffer: svg("#172554"),
  });

  await expect.poll(() => preflightPhotos).toContain(secondPhotoVersionId);
  await expect(page.getByLabel("Upload Artwork")).toBeDisabled();
  expect(uploadRequestCount).toBe(0);
  releasePhotoPreflight();
  await expect.poll(() => uploadRequestCount).toBe(1);
  await expect.poll(() => uploadBody).toContain("photoVersionId");
  await expect
    .poll(() => uploadBody)
    .toContain(`\r\n\r\n${secondPhotoVersionId}\r\n`);
  const formField = (name: string) =>
    uploadBody.match(
      new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r\\n]*)`),
    )?.[1] ?? null;
  expect(formField("projectId")).toBe(projectId);
  expect(formField("signId")).toBe(signId);
  expect(formField("photoVersionId")).toBe(secondPhotoVersionId);
  expect(formField("mode")).toBe("replace");
  expect(formField("expectedCurrentGenerationId")).toBe("");
  expect(
    unconfiguredRequests.filter((request) => !request.startsWith("GET ")),
  ).toEqual([]);
});

test("matches the Day/Night switch height to the Group control", async ({
  page,
}) => {
  await installSavedCleanupFixture(page, (route) =>
    route.fulfill({
      status: 200,
      contentType: "image/svg+xml",
      body: svg("#dc2626"),
    }),
  );
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );

  const dayNight = page.getByRole("group", { name: "Mockup preview mode" });
  const groupButton = page.getByRole("button", { name: "Group" });
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    const groupHeight = await groupButton.evaluate(
      (element) => element.getBoundingClientRect().height,
    );
    await expect
      .poll(() =>
        dayNight.evaluate((element) => element.getBoundingClientRect().height),
      )
      .toBe(groupHeight);
  }
});

test("restores the generated sign adjustment from the saved job after reload", async ({
  page,
}) => {
  const savedDayHash = "1".repeat(64);
  const savedNightHash = "2".repeat(64);
  const placement = {
    centerX: 0.63,
    centerY: 0.41,
    widthRatio: 0.52,
    rotationDegrees: 0,
  };
  await installSavedCleanupFixture(
    page,
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#dc2626"),
      }),
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#16a34a"),
      }),
    false,
    true,
  );
  await page.route(
    `**/api/projects/${projectId}/assets/${savedDayHash}`,
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#2563eb"),
      }),
  );
  await page.route(
    `**/api/projects/${projectId}/assets/${savedNightHash}`,
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#111827"),
      }),
  );
  await page.route(`**/api/projects/${projectId}/mockup/generation*`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        job: {
          id: "88",
          status: "SUCCEEDED",
          cleanupVersionId,
          dayUrl: `/api/projects/${projectId}/assets/${savedDayHash}`,
          nightUrl: `/api/projects/${projectId}/assets/${savedNightHash}`,
          placement,
          errorCode: null,
        },
        traceId: "placement-readback-fixture",
      }),
    }),
  );
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  await expect(page.locator('img[alt="After cleanup"]')).toHaveAttribute(
    "src",
    new RegExp(savedDayHash),
  );

  const adjust = page.getByRole("button", {
    name: "Adjust 3D sign position and size",
  });
  await expect(adjust).toBeVisible();
  await adjust.click();
  const generatedPlacement = page.getByRole("group", {
    name: /Move generated 3D sign/,
  });
  await expect(generatedPlacement).toHaveAttribute(
    "style",
    /left:\s*63%;.*top:\s*41%;.*width:\s*52%/,
  );
  const beforeNightStyle = await generatedPlacement.getAttribute("style");
  await page.getByRole("button", { name: "Night", exact: true }).click();
  await expect(page.locator('img[alt="After cleanup"]')).toHaveAttribute(
    "src",
    new RegExp(savedNightHash),
  );
  await expect(generatedPlacement).toHaveAttribute(
    "style",
    beforeNightStyle ?? "",
  );

  await page.evaluate(
    (key) => localStorage.removeItem(key),
    `signflow:mockup-artwork-placement:${projectId}:${photoVersionId}`,
  );
  await page.reload();
  await expect(page.locator('img[alt="After cleanup"]')).toHaveAttribute(
    "src",
    new RegExp(savedDayHash),
  );
  await page
    .getByRole("button", { name: "Adjust 3D sign position and size" })
    .click();
  const restoredPlacement = page.getByRole("group", {
    name: /Move generated 3D sign/,
  });
  await expect(restoredPlacement).toHaveAttribute(
    "style",
    /left:\s*63%;.*top:\s*41%;.*width:\s*52%/,
  );
});

test("committing a changed 3D sign adjustment regenerates and replaces both previews", async ({
  page,
}) => {
  const unconfiguredRequests = await blockUnconfiguredApiRequests(page);
  const initialDayHash = "8".repeat(64);
  const initialNightHash = "6".repeat(64);
  const updatedDayHash = "3".repeat(64);
  const updatedNightHash = "4".repeat(64);
  const initialPlacement = {
    centerX: 0.5,
    centerY: 0.35,
    widthRatio: 0.62,
    rotationDegrees: 0,
  };
  let submitted: Record<string, unknown> | null = null;
  let generationPosts = 0;
  const frozenSpec = {
    signType: "Channel Letters",
    fabrication: "Fabricate only the selected sign construction",
    material: "Aluminum",
    mounting: "Raceway Mount",
    lighting: "Halo",
    face: { enabled: false, color: { source: "ARTWORK" } },
    return: { enabled: false, color: { source: "ARTWORK" } },
    led: { enabled: true, color: { source: "ARTWORK" } },
    backer: { enabled: false },
  };
  const firstJob = {
    id: "88",
    status: "SUCCEEDED",
    cleanupVersionId,
    dayUrl: `/api/projects/${projectId}/assets/${initialDayHash}`,
    nightUrl: `/api/projects/${projectId}/assets/${initialNightHash}`,
    placement: initialPlacement,
    artworkVersionId: "13",
    spec: frozenSpec,
    nightView: true,
    errorCode: null,
  };
  const latestJob = () => ({
    ...firstJob,
    id: "89",
    status: "SUCCEEDED",
    cleanupVersionId,
    dayUrl: `/api/projects/${projectId}/assets/${updatedDayHash}`,
    nightUrl: `/api/projects/${projectId}/assets/${updatedNightHash}`,
    placement: submitted?.placement ?? initialPlacement,
    errorCode: null,
  });

  await installSavedCleanupFixture(
    page,
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#dc2626"),
      }),
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#16a34a"),
      }),
    false,
    true,
  );

  for (const hash of [
    initialDayHash,
    initialNightHash,
    updatedDayHash,
    updatedNightHash,
  ]) {
    await page.route(`**/api/projects/${projectId}/assets/${hash}`, (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg(hash === updatedNightHash ? "#111827" : "#2563eb"),
      }),
    );
  }
  await page.addInitScript(() => {
    localStorage.setItem(
      "signflow:mockup-composition:42",
      JSON.stringify({ nightView: false }),
    );
  });
  await page.route(
    `**/api/projects/${projectId}/mockup/generation*`,
    async (route) => {
      const request = route.request();
      const query = new URL(request.url()).searchParams;
      if (request.method() === "POST") {
        generationPosts += 1;
        submitted = request.postDataJSON() as Record<string, unknown>;
        return route.fulfill({
          status: 202,
          contentType: "application/json",
          body: JSON.stringify({
            jobId: "89",
            status: "QUEUED",
            traceId: "adjustment-fixture",
          }),
        });
      }
      expect(request.method()).toBe("GET");
      if (query.get("jobId") === "89") {
        return route.fulfill({
          json: { job: latestJob(), traceId: "fixture" },
        });
      }
      const job = submitted ? latestJob() : firstJob;
      return route.fulfill({ json: { job, traceId: "fixture" } });
    },
  );

  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  await expect(
    page.getByRole("switch", { name: "Generate night view" }),
  ).toHaveAttribute("aria-checked", "true");
  await expect(page.locator('img[alt="After cleanup"]')).toHaveAttribute(
    "src",
    new RegExp(initialNightHash),
  );
  await page.getByRole("button", { name: "Day", exact: true }).click();
  await expect(page.locator('img[alt="After cleanup"]')).toHaveAttribute(
    "src",
    new RegExp(initialDayHash),
  );
  const adjustButton = page.getByRole("button", {
    name: "Adjust 3D sign position and size",
  });
  await adjustButton.click();
  await page.getByRole("button", { name: "Finish adjusting 3D sign" }).click();
  await expect.poll(() => submitted, { timeout: 400 }).toBeNull();

  await page
    .getByRole("button", { name: "Adjust 3D sign position and size" })
    .click();
  const placement = page.getByRole("group", {
    name: /Move generated 3D sign/,
  });
  const initialBox = await placement.boundingBox();
  expect(initialBox).not.toBeNull();
  await page.mouse.move(
    (initialBox?.x ?? 0) + (initialBox?.width ?? 0) / 2,
    (initialBox?.y ?? 0) + (initialBox?.height ?? 0) / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    (initialBox?.x ?? 0) + (initialBox?.width ?? 0) / 2 + 36,
    (initialBox?.y ?? 0) + (initialBox?.height ?? 0) / 2 - 18,
  );
  await page.mouse.up();

  await page.getByRole("button", { name: "Finish adjusting 3D sign" }).click();
  await expect.poll(() => submitted).not.toBeNull();
  expect(submitted).toMatchObject({
    signId,
    photoVersionId,
    cleanupVersionId,
    artworkVersionId: "13",
    nightView: true,
    spec: frozenSpec,
  });
  const updatedPlacement = submitted?.placement as {
    centerX: number;
    centerY: number;
    widthRatio: number;
  };
  expect(updatedPlacement.centerX).toBeGreaterThan(initialPlacement.centerX);
  await expect.poll(() => submitted?.nightView).toBe(true);
  await expect(page.locator('img[alt="After cleanup"]')).toHaveAttribute(
    "src",
    new RegExp(updatedDayHash),
  );

  await page.getByRole("button", { name: "Night", exact: true }).click();
  await expect(page.locator('img[alt="After cleanup"]')).toHaveAttribute(
    "src",
    new RegExp(updatedNightHash),
  );
  await expect.poll(() => submitted).not.toBeNull();
  await page.evaluate(
    (key) => localStorage.removeItem(key),
    `signflow:mockup-artwork-placement:${projectId}:${photoVersionId}`,
  );
  await page.reload();
  await expect(
    page.getByRole("switch", { name: "Generate night view" }),
  ).toHaveAttribute("aria-checked", "true");
  await expect(page.locator('img[alt="After cleanup"]')).toHaveAttribute(
    "src",
    new RegExp(updatedNightHash),
  );
  await page.getByRole("button", { name: "Day", exact: true }).click();
  await expect(page.locator('img[alt="After cleanup"]')).toHaveAttribute(
    "src",
    new RegExp(updatedDayHash),
  );
  await page
    .getByRole("button", { name: "Adjust 3D sign position and size" })
    .click();
  await expect(placement).toHaveAttribute(
    "style",
    /left:\s*[\d.]+%;.*top:\s*[\d.]+%;.*width:\s*[\d.]+%/,
  );
  const restoredStyle = await placement.getAttribute("style");
  const restoredCoordinates = Object.fromEntries(
    ["left", "top", "width"].map((property) => [
      property,
      Number(
        restoredStyle?.match(new RegExp(`${property}:\\s*([\\d.]+)%`))?.[1],
      ),
    ]),
  );
  expect(restoredCoordinates.left).toBeCloseTo(updatedPlacement.centerX * 100);
  expect(restoredCoordinates.top).toBeCloseTo(updatedPlacement.centerY * 100);
  expect(restoredCoordinates.width).toBeCloseTo(
    updatedPlacement.widthRatio * 100,
  );
  expect(generationPosts).toBe(1);
  expect(
    unconfiguredRequests.filter((request) => !request.startsWith("GET ")),
  ).toEqual([]);
});

test("hides the 3D remove control while preserving preview and archived restore", async ({
  page,
}) => {
  const unconfiguredRequests = await blockUnconfiguredApiRequests(page);
  const mockupHash = "7".repeat(64);
  const savedJob = {
    id: "88",
    status: "SUCCEEDED",
    cleanupVersionId,
    dayUrl: `/api/projects/${projectId}/assets/${mockupHash}`,
    nightUrl: null,
    nightView: false,
    artworkVersionId: "13",
    errorCode: null,
  };
  let currentJob: typeof savedJob | null = savedJob;
  let archivedJob: typeof savedJob | null = null;
  const lifecycleRequests: Array<{
    method: string;
    body: Record<string, unknown>;
    idempotencyKey: string | undefined;
  }> = [];
  let generationPosts = 0;

  await installSavedCleanupFixture(
    page,
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#dc2626"),
      }),
    undefined,
    false,
    true,
    false,
    0,
    () =>
      currentJob
        ? [
            {
              photoVersionId,
              activeCleanupVersionId: cleanupVersionId,
              latestJobId: currentJob.id,
              latestStatus: currentJob.status,
              latestCreatedAt: "2026-11-14T00:00:00Z",
              currentJobId: currentJob.id,
              currentCleanupVersionId: cleanupVersionId,
              currentAt: "2026-11-14T00:00:00Z",
              dayAsset: {
                contentHash: mockupHash,
                mimeType: "image/svg+xml",
                widthPixels: 400,
                heightPixels: 300,
                createdAt: "2026-11-14T00:00:00Z",
              },
              nightAsset: null,
            },
          ]
        : [],
  );
  await page.route(
    `**/api/projects/${projectId}/assets/${mockupHash}`,
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#2563eb"),
      }),
  );
  await page.route(
    `**/api/projects/${projectId}/mockup/generation*`,
    async (route) => {
      const request = route.request();
      const query = new URL(request.url()).searchParams;
      if (request.method() === "PUT") {
        const body = request.postDataJSON() as Record<string, unknown>;
        lifecycleRequests.push({
          method: request.method(),
          body,
          idempotencyKey: request.headers()["idempotency-key"],
        });
        const response = await handleMockupGenerationRestore(
          new Request(request.url(), {
            method: "PUT",
            headers: request.headers(),
            body: request.postData(),
          }),
          projectId,
          {
            verifiedActorUserId: async () => "restore-fixture-actor",
            archiveCurrentJob: async () => {
              throw new Error("Unexpected archive");
            },
            acceptReviewedJob: async () => {
              throw new Error("Unexpected acceptance");
            },
            restoreArchivedJob: async (command) => {
              expect(command).toMatchObject({
                actorUserId: "restore-fixture-actor",
                projectId,
                signId,
                photoVersionId,
                jobId: "88",
                expectedCurrentGenerationId: null,
                expectedCurrentArtworkVersionIds: ["13"],
              });
              expect(archivedJob).not.toBeNull();
              currentJob = archivedJob;
              return {
                jobId: "88",
                artworkVersionId: "13",
                restored: true,
                replayed: false,
              };
            },
            traceId: () => "restore-fixture",
          },
        );
        return route.fulfill({
          status: response.status,
          contentType: "application/json",
          body: await response.text(),
        });
      }
      if (request.method() === "POST") {
        generationPosts += 1;
        return route.fulfill({ status: 500, body: "Unexpected generation" });
      }
      expect(request.method()).toBe("GET");
      if (query.get("jobId") === "88")
        return route.fulfill({ json: { job: archivedJob ?? savedJob } });
      return route.fulfill({ json: { job: currentJob } });
    },
  );

  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  await expect(page.locator('img[alt="After cleanup"]')).toHaveAttribute(
    "src",
    new RegExp(mockupHash),
  );
  await expect(
    page.getByRole("button", { name: "Remove saved mockup" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("group", { name: "Mockup preview mode" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Day" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Night" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Update Mockup" }),
  ).toBeVisible();

  await page.evaluate((photoKey) => {
    localStorage.setItem(
      `signflow:mockup-generation-archived:${photoKey}`,
      "88",
    );
  }, `${projectId}:${signId}:${photoVersionId}:${cleanupVersionId}`);
  archivedJob = savedJob;
  currentJob = null;
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Restore removed mockup" }),
  ).toBeVisible();
  const restoreButton = page.getByRole("button", {
    name: "Restore removed mockup",
  });
  page.once("dialog", (dialog) => dialog.dismiss());
  await restoreButton.click();
  await expect(restoreButton).toBeVisible();
  expect(lifecycleRequests).toEqual([]);
  await expect(page.locator('img[alt="After cleanup"]')).toHaveAttribute(
    "src",
    new RegExp(cleanedHash),
  );
  page.once("dialog", (dialog) => dialog.accept());
  await restoreButton.click();
  await expect(page.locator('img[alt="After cleanup"]')).toHaveAttribute(
    "src",
    new RegExp(mockupHash),
  );

  expect(lifecycleRequests).toEqual([
    {
      method: "PUT",
      body: {
        signId,
        photoVersionId,
        jobId: "88",
        expectedCurrentGenerationId: null,
        expectedCurrentArtworkVersionIds: ["13"],
      },
      idempotencyKey: expect.any(String),
    },
  ]);
  await expect(restoreButton).toHaveCount(0);
  expect(
    await page.evaluate(
      (photoKey) =>
        localStorage.getItem(`signflow:mockup-generation-archived:${photoKey}`),
      `${projectId}:${signId}:${photoVersionId}:${cleanupVersionId}`,
    ),
  ).toBeNull();
  await page.reload();
  await expect(page.locator('img[alt="After cleanup"]')).toHaveAttribute(
    "src",
    new RegExp(mockupHash),
  );
  await expect(restoreButton).toHaveCount(0);
  expect(lifecycleRequests).toHaveLength(1);
  expect(generationPosts).toBe(0);
  expect(
    unconfiguredRequests.filter((request) => !request.startsWith("GET ")),
  ).toEqual([]);
});

test("ordinary generation honors DAY-only preference on an existing DAY/NIGHT result", async ({
  page,
}) => {
  const savedHash = "8".repeat(64);
  let submitted: Record<string, unknown> | null = null;
  let posts = 0;
  await installSavedCleanupFixture(
    page,
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#dc2626"),
      }),
    undefined,
    false,
    true,
  );
  await page.route(
    `**/api/projects/${projectId}/assets/${savedHash}`,
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#2563eb"),
      }),
  );
  await page.route(
    `**/api/projects/${projectId}/mockup/generation*`,
    (route) => {
      if (route.request().method() === "POST") {
        posts += 1;
        submitted = route.request().postDataJSON() as Record<string, unknown>;
        return route.fulfill({
          status: 409,
          json: { code: "MOCKUP_GENERATION_CURRENT_CONFLICT" },
        });
      }
      expect(route.request().method()).toBe("GET");
      return route.fulfill({
        json: {
          job: {
            id: "88",
            status: "SUCCEEDED",
            cleanupVersionId,
            artworkVersionId: "13",
            renderedArtworkVersionIds: ["13"],
            renderedTextLineIds: [],
            dayUrl: `/api/projects/${projectId}/assets/${savedHash}`,
            nightUrl: `/api/projects/${projectId}/assets/${savedHash}`,
            placement: {
              centerX: 0.5,
              centerY: 0.35,
              widthRatio: 0.62,
              rotationDegrees: 0,
            },
            errorCode: null,
          },
        },
      });
    },
  );
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  const after = page.getByRole("img", { name: "After cleanup", exact: true });
  await expect(after).toHaveAttribute("src", new RegExp(savedHash));
  const night = page.getByRole("switch", { name: "Generate night view" });
  await expect(night).toHaveAttribute("aria-checked", "true");
  await night.click();
  await expect(night).toHaveAttribute("aria-checked", "false");
  await page
    .getByRole("button", { name: "Update Mockup", exact: true })
    .click();
  await expect.poll(() => submitted).toMatchObject({ nightView: false });
  expect(posts).toBe(1);
  await expect(after).toHaveAttribute("src", new RegExp(savedHash));
});

test("generates on the saved clean plate and restores the latest mockup after A-B-A and reload", async ({
  page,
}) => {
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
    true,
  );
  const generatedHash = "8".repeat(64);
  const generatedNightHash = "6".repeat(64);
  await page.route(
    `**/api/projects/${projectId}/assets/${generatedHash}`,
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#7b2b9a"),
      }),
  );
  await page.route(
    `**/api/projects/${projectId}/assets/${generatedNightHash}`,
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#111827"),
      }),
  );
  await page.addInitScript(() => {
    localStorage.setItem(
      "signflow:mockup-composition:42",
      JSON.stringify({ nightView: false }),
    );
  });
  let submitted: Record<string, unknown> | null = null;
  const submittedCommands: Record<string, unknown>[] = [];
  const submittedIdempotencyKeys: string[] = [];
  let currentReads = 0;
  let finishJob: (() => void) | null = null;
  const jobMayFinish = new Promise<void>((resolve) => {
    finishJob = resolve;
  });
  await page.route(
    `**/api/projects/${projectId}/mockup/generation*`,
    async (route) => {
      const request = route.request();
      const query = new URL(request.url()).searchParams;
      if (request.method() === "POST") {
        submitted = request.postDataJSON() as Record<string, unknown>;
        submittedCommands.push(submitted);
        submittedIdempotencyKeys.push(
          request.headers()["idempotency-key"] ?? "",
        );
        return route.fulfill({
          status: 202,
          contentType: "application/json",
          body: JSON.stringify({
            jobId: "88",
            status: "QUEUED",
            traceId: "fixture",
          }),
        });
      }
      const job = {
        id: "88",
        status: "SUCCEEDED",
        cleanupVersionId,
        dayUrl: `/api/projects/${projectId}/assets/${generatedHash}`,
        nightUrl: `/api/projects/${projectId}/assets/${generatedNightHash}`,
        errorCode: null,
      };
      if (query.get("jobId") === "88") {
        await jobMayFinish;
        return route.fulfill({ json: { job, traceId: "fixture" } });
      }
      currentReads += 1;
      return route.fulfill({
        json: {
          job:
            submitted && query.get("photoVersionId") === photoVersionId
              ? job
              : null,
          traceId: "fixture",
        },
      });
    },
  );

  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  await expect(
    page.getByRole("img", { name: "2D artwork preview" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Generate Mockup", exact: true })
    .click();
  await expect.poll(() => submitted).not.toBeNull();
  const overlay = page.getByTestId("mockup-generation-overlay");
  await expect(overlay).toBeVisible();
  const [overlayBox, cardBox] = await Promise.all([
    overlay.boundingBox(),
    page
      .getByRole("region", { name: "Photo for Illuminated storefront" })
      .boundingBox(),
  ]);
  expect(overlayBox).not.toBeNull();
  expect(cardBox).not.toBeNull();
  expect(
    Math.abs((overlayBox?.width ?? 0) - (cardBox?.width ?? 0)),
  ).toBeLessThan(1);
  expect(
    Math.abs((overlayBox?.height ?? 0) - (cardBox?.height ?? 0)),
  ).toBeLessThan(1);
  const layerOrder = await page.evaluate(() => {
    const card = document.querySelector(
      '[aria-label="Photo for Illuminated storefront"]',
    );
    const header = card?.querySelector('[class*="cardHeader"]');
    const footer = card?.querySelector('[class*="cardFooter"]');
    const media = card?.querySelector('[class*="mediaWell"]');
    const overlay = card?.querySelector(
      '[data-testid="mockup-generation-overlay"]',
    );
    const beforeLabel = [...(card?.querySelectorAll("span") ?? [])].find(
      (element) => element.textContent === "Before",
    );
    return {
      header: Number(getComputedStyle(header!).zIndex),
      footer: Number(getComputedStyle(footer!).zIndex),
      media: Number(getComputedStyle(media!).zIndex),
      overlay: Number(getComputedStyle(overlay!).zIndex),
      beforeLabel: Number(getComputedStyle(beforeLabel!).zIndex),
    };
  });
  expect(layerOrder.header).toBeGreaterThan(layerOrder.overlay);
  expect(layerOrder.footer).toBeGreaterThan(layerOrder.overlay);
  expect(layerOrder.beforeLabel).toBeGreaterThan(layerOrder.overlay);
  expect(layerOrder.overlay).toBeGreaterThan(layerOrder.media);
  expect(submitted).toMatchObject({
    signId,
    photoVersionId,
    cleanupVersionId,
    artworkVersionId: "13",
  });
  expect(submittedCommands).toHaveLength(1);
  expect(submittedCommands[0]).not.toHaveProperty("photos");
  finishJob?.();
  await expect(page.locator('img[alt="After cleanup"]')).toHaveAttribute(
    "src",
    new RegExp(generatedHash),
  );
  await expect(
    page.getByRole("img", { name: "2D artwork preview" }),
  ).toHaveCount(0);
  await expect(overlay).toHaveCount(0);
  await expect(page.locator('img[alt="Before cleanup"]')).toHaveAttribute(
    "src",
    new RegExp(originalHash),
  );

  const adjustPlacementButton = page.getByRole("button", {
    name: "Adjust 3D sign position and size",
  });
  await expect(adjustPlacementButton).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Update Mockup" }),
  ).toBeVisible();
  await adjustPlacementButton.click();
  const generatedPlacement = page.getByRole("group", {
    name: /Move generated 3D sign/,
  });
  await expect(generatedPlacement).toBeVisible();
  await expect(
    page.getByRole("img", { name: "2D artwork preview" }),
  ).toHaveCount(0);
  const initialGeneratedBox = await generatedPlacement.boundingBox();
  expect(initialGeneratedBox).not.toBeNull();
  const initialGeneratedLeft = await generatedPlacement.evaluate((element) =>
    Number.parseFloat((element as HTMLElement).style.left),
  );
  await page.mouse.move(
    (initialGeneratedBox?.x ?? 0) + (initialGeneratedBox?.width ?? 0) / 2,
    (initialGeneratedBox?.y ?? 0) + (initialGeneratedBox?.height ?? 0) / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    (initialGeneratedBox?.x ?? 0) + (initialGeneratedBox?.width ?? 0) / 2 + 36,
    (initialGeneratedBox?.y ?? 0) + (initialGeneratedBox?.height ?? 0) / 2 - 18,
  );
  await page.mouse.up();
  await expect
    .poll(() =>
      generatedPlacement.evaluate((element) =>
        Number.parseFloat((element as HTMLElement).style.left),
      ),
    )
    .toBeGreaterThan(initialGeneratedLeft + 5);
  const generatedResizeHandle = page.getByRole("button", {
    name: "Resize generated 3D sign",
  });
  await expect(generatedResizeHandle).toBeVisible();
  const generatedResizeBox = await generatedResizeHandle.boundingBox();
  expect(generatedResizeBox).not.toBeNull();
  await page.mouse.move(
    (generatedResizeBox?.x ?? 0) + (generatedResizeBox?.width ?? 0) / 2,
    (generatedResizeBox?.y ?? 0) + (generatedResizeBox?.height ?? 0) / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    (generatedResizeBox?.x ?? 0) + (generatedResizeBox?.width ?? 0) / 2 + 20,
    (generatedResizeBox?.y ?? 0) + (generatedResizeBox?.height ?? 0) / 2,
  );
  await page.mouse.up();
  const savedPlacement = await page.evaluate(() =>
    JSON.parse(
      localStorage.getItem("signflow:mockup-artwork-placement:42:72") ?? "{}",
    ),
  );
  expect(savedPlacement["13"].x).toBeGreaterThan(0.5);
  expect(savedPlacement["13"].width).toBeGreaterThan(0.62);
  const editedPositionStyle = await generatedPlacement.getAttribute("style");

  const materialPicker = page.getByRole("button", { name: "Acrylic" });
  await materialPicker.click();
  await page.getByRole("option", { name: "Aluminum" }).click();
  await page.getByRole("switch", { name: "Face fabrication" }).click();
  await page.getByLabel("Face color", { exact: true }).fill("#2456a4");

  await page.getByRole("button", { name: "Night", exact: true }).click();
  await expect(page.locator('img[alt="After cleanup"]')).toHaveAttribute(
    "src",
    new RegExp(generatedNightHash),
  );
  await expect(generatedPlacement).toHaveAttribute(
    "style",
    editedPositionStyle ?? "",
  );
  await page.getByRole("button", { name: "Day", exact: true }).click();
  await expect(page.locator('img[alt="After cleanup"]')).toHaveAttribute(
    "src",
    new RegExp(generatedHash),
  );
  expect(submittedCommands).toHaveLength(1);
  await page.getByRole("button", { name: "Finish adjusting 3D sign" }).click();
  await expect(generatedPlacement).toHaveCount(0);
  await expect.poll(() => submittedCommands.length).toBe(2);
  expect(submittedCommands[1]).toMatchObject({
    signId,
    photoVersionId,
    cleanupVersionId,
    artworkVersionId: "13",
    spec: {
      material: "Aluminum",
      face: {
        enabled: true,
        color: { source: "CUSTOM", srgb: "#2456A4" },
      },
    },
    placement: {
      centerX: savedPlacement["13"].x,
      centerY: savedPlacement["13"].y,
      widthRatio: savedPlacement["13"].width,
    },
  });
  expect(submittedIdempotencyKeys[1]).not.toBe(submittedIdempotencyKeys[0]);

  await page
    .getByRole("button", { name: "View Illuminated storefront, photo 2" })
    .click();
  await expect(page.locator('img[alt="After cleanup"]')).toHaveAttribute(
    "src",
    new RegExp(secondCleanedHash),
  );
  await page
    .getByRole("button", { name: "View Illuminated storefront, photo 1" })
    .click();
  await expect(page.locator('img[alt="After cleanup"]')).toHaveAttribute(
    "src",
    new RegExp(generatedHash),
  );
  await page.reload();
  await expect(page.locator('img[alt="After cleanup"]')).toHaveAttribute(
    "src",
    new RegExp(generatedHash),
  );
  await page
    .getByRole("button", { name: "Adjust 3D sign position and size" })
    .click();
  const restoredGeneratedPlacement = page.getByRole("group", {
    name: /Move generated 3D sign/,
  });
  const restoredPlacementStyle =
    await restoredGeneratedPlacement.getAttribute("style");
  const restoredLeftPercent = Number(
    restoredPlacementStyle?.match(/left:\s*([\d.]+)%/)?.[1],
  );
  const restoredWidthPercent = Number(
    restoredPlacementStyle?.match(/width:\s*([\d.]+)%/)?.[1],
  );
  expect(restoredLeftPercent).toBeCloseTo(savedPlacement["13"].x * 100, 3);
  expect(restoredWidthPercent).toBeCloseTo(savedPlacement["13"].width * 100, 3);
  await page.getByRole("button", { name: "Finish adjusting 3D sign" }).click();
  expect(currentReads).toBeGreaterThanOrEqual(3);

  let releaseOtherSignImage!: () => void;
  const otherSignImageGate = new Promise<void>((resolve) => {
    releaseOtherSignImage = resolve;
  });
  await page.route(
    `**/api/projects/${projectId}/assets/${otherSignCleanedHash}`,
    async (route) => {
      await otherSignImageGate;
      await route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#9333ea"),
      });
    },
  );
  await page.getByRole("button", { name: "View Cafe pylon, photo 1" }).click();
  await expect(
    page.getByRole("button", { name: "View Cafe pylon, photo 1" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("switch", { name: "Generate night view" }),
  ).toHaveAttribute("aria-checked", "false");
  await expect(
    page.getByRole("img", { name: "2D artwork preview" }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Generate Mockup", exact: true })
    .click();
  await expect(
    page.getByText("Add artwork or text before generating a mockup.", {
      exact: true,
    }),
  ).toBeVisible();
  expect(submittedCommands).toHaveLength(2);
  releaseOtherSignImage();
});

test("keeps the photo inside a full-width dark card and drags comparison to both image edges", async ({
  page,
}) => {
  await installSavedCleanupFixture(page, (route) =>
    route.fulfill({
      status: 200,
      contentType: "image/svg+xml",
      body: svg("#dc2626"),
    }),
  );
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );

  const card = page.getByRole("region", {
    name: "Photo for Illuminated storefront",
  });
  const composition = page.getByRole("region", { name: "Composition" });
  const photo = page.getByRole("img", { name: "After cleanup" });
  await expect(photo).toBeVisible();
  await card.scrollIntoViewIfNeeded();
  const cardBox = await card.boundingBox();
  const compositionBox = await composition.boundingBox();
  const photoBox = await photo.boundingBox();
  expect(cardBox).not.toBeNull();
  expect(compositionBox).not.toBeNull();
  expect(photoBox).not.toBeNull();
  expect(Math.abs((cardBox?.x ?? 0) - (compositionBox?.x ?? 0))).toBeLessThan(
    2,
  );
  expect(
    Math.abs((cardBox?.width ?? 0) - (compositionBox?.width ?? 0)),
  ).toBeLessThan(2);
  expect((cardBox?.width ?? 0) - (photoBox?.width ?? 0)).toBeGreaterThan(100);
  expect(
    Math.abs((cardBox?.height ?? 0) - (photoBox?.height ?? 0)),
  ).toBeLessThan(2);
  const beforeLabel = card.getByText("Before", { exact: true });
  const afterLabel = card.getByText("After", { exact: true });
  await expect(beforeLabel).toBeVisible();
  await expect(afterLabel).toBeVisible();
  const beforeLabelBox = await beforeLabel.boundingBox();
  const afterLabelBox = await afterLabel.boundingBox();
  expect((beforeLabelBox?.x ?? 0) + (beforeLabelBox?.width ?? 0)).toBeLessThan(
    photoBox?.x ?? 0,
  );
  expect(afterLabelBox?.x ?? 0).toBeGreaterThan(
    (photoBox?.x ?? 0) + (photoBox?.width ?? 0),
  );
  await page.waitForTimeout(250);
  const stableCardBox = await card.boundingBox();
  expect(
    Math.abs((stableCardBox?.height ?? 0) - (cardBox?.height ?? 0)),
  ).toBeLessThan(1);
  await expect(card).toHaveCSS("background-color", "rgb(8, 8, 8)");

  const cleanup = page.getByRole("button", { name: "Cleanup", exact: true });
  const group = page.getByRole("button", { name: "Group" });
  const grid = card.getByText("VISUAL_ONLY · No scale");
  const units = card.getByRole("group", { name: "Display unit" });
  const cleanupBox = await cleanup.boundingBox();
  await expect(cleanup).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(page.getByRole("button", { name: "Original" })).toHaveCSS(
    "color",
    "rgb(255, 255, 255)",
  );
  const groupBox = await group.boundingBox();
  const gridBox = await grid.boundingBox();
  const unitBox = await units.boundingBox();
  expect((cleanupBox?.x ?? Infinity) - (cardBox?.x ?? 0)).toBeLessThan(40);
  expect(
    (cardBox?.x ?? 0) +
      (cardBox?.width ?? 0) -
      ((groupBox?.x ?? 0) + (groupBox?.width ?? 0)),
  ).toBeLessThan(40);
  expect((gridBox?.y ?? 0) - (cardBox?.y ?? 0)).toBeGreaterThan(
    (cardBox?.height ?? 0) - 60,
  );
  expect((unitBox?.y ?? 0) - (cardBox?.y ?? 0)).toBeGreaterThan(
    (cardBox?.height ?? 0) - 60,
  );

  const handle = page.getByTestId("comparison-handle");
  const slider = page.getByRole("slider", {
    name: "Before and after comparison",
  });
  await expect(handle).toHaveAttribute("data-edge", "start");
  await expect(handle).toContainText("›");
  const dragTo = async (x: number) => {
    const box = await handle.locator("span").boundingBox();
    const edge = await handle.getAttribute("data-edge");
    const startX =
      edge === "start"
        ? (photoBox?.x ?? 0) + 8
        : edge === "end"
          ? (photoBox?.x ?? 0) + (photoBox?.width ?? 0) - 8
          : (box?.x ?? 0) + (box?.width ?? 0) / 2;
    await page.mouse.move(startX, (box?.y ?? 0) + (box?.height ?? 0) / 2);
    await page.mouse.down();
    await page.mouse.move(x, (box?.y ?? 0) + (box?.height ?? 0) / 2, {
      steps: 8,
    });
    await page.mouse.up();
  };
  await dragTo((photoBox?.x ?? 0) + (photoBox?.width ?? 0) / 2);
  await expect(slider).toHaveValue("50");
  await dragTo((photoBox?.x ?? 0) + (photoBox?.width ?? 0) - 1);
  await expect(slider).toHaveValue("100");
  await expect(handle).toHaveAttribute("data-edge", "end");
  await expect(handle).toContainText("‹");
  await dragTo((photoBox?.x ?? 0) + 1);
  await expect(slider).toHaveValue("0");
});

test("keeps the dark card at the photo height across viewport changes", async ({
  page,
}) => {
  await installSavedCleanupFixture(page, (route) =>
    route.fulfill({
      status: 200,
      contentType: "image/svg+xml",
      body: svg("#dc2626"),
    }),
  );
  const card = page.getByRole("region", {
    name: "Photo for Illuminated storefront",
  });
  const photo = page.getByRole("img", { name: "After cleanup" });
  let desktopHeight = 0;
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    if (!page.url().includes(`/projects/${projectId}/mockups/new`)) {
      await page.goto(
        `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
      );
    }
    await expect(photo).toBeVisible();
    await expect
      .poll(async () => {
        const cardBox = await card.boundingBox();
        const photoBox = await photo.boundingBox();
        return Math.abs((cardBox?.height ?? 0) - (photoBox?.height ?? 0));
      })
      .toBeLessThan(2);
    const cardBox = await card.boundingBox();
    if (width === 1440 && desktopHeight === 0) {
      desktopHeight = cardBox?.height ?? 0;
    } else if (width === 1440) {
      await expect
        .poll(async () => (await card.boundingBox())?.height ?? 0)
        .toBeGreaterThan(desktopHeight - 1);
      const restoredCardBox = await card.boundingBox();
      expect(
        Math.abs((restoredCardBox?.height ?? 0) - desktopHeight),
      ).toBeLessThan(1);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
    await expect(photo).toHaveCSS("border-top-left-radius", "0px");
  }
});

test("retries a failed image prewarm on the next photo selection", async ({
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
    true,
  );

  let secondAfterRequests = 0;
  let firstAfterRequestFailed = false;
  page.on("requestfailed", (request) => {
    if (
      new URL(request.url()).pathname.endsWith(`/assets/${secondCleanedHash}`)
    )
      firstAfterRequestFailed = true;
  });
  await page.route(
    new RegExp(
      `/api/projects/${projectId}/assets/${secondCleanedHash}(?:\\?.*)?$`,
    ),
    async (route) => {
      secondAfterRequests += 1;
      if (secondAfterRequests === 1) {
        await route.abort("failed");
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: svg("#2563eb"),
      });
    },
  );

  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  const secondPhoto = page.getByRole("button", {
    name: "View Illuminated storefront, photo 2",
  });
  await secondPhoto.hover();
  await expect.poll(() => secondAfterRequests).toBe(1);
  await expect.poll(() => firstAfterRequestFailed).toBe(true);
  await secondPhoto.click();

  await expect.poll(() => secondAfterRequests).toBeGreaterThanOrEqual(2);
  await expect(secondPhoto).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("img", { name: "After cleanup" }),
  ).toHaveJSProperty("complete", true);
  expect(
    await page.locator('img[alt="After cleanup"]').getAttribute("src"),
  ).toContain(secondCleanedHash);
});

test("keeps the best rejected pair through a single paid Refine and skips an already qualified pair", async ({ page }) => {
  const unexpected = await blockUnconfiguredApiRequests(page);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.routeWebSocket(/\/realtime\/v1\/websocket/, () => {});
  await page.route("**/api/billing/entitlements", r => r.fulfill({ json: {
    plan: null, subscribed: false, quotas: null, features: [], balances: {}, usage: { seats: 1, shop_locations: 0 },
  } }));
  const image = (r: Route) => r.fulfill({ contentType: "image/svg+xml", body: svg("#16a34a") });
  const asset = (n: string) => `/api/projects/${projectId}/assets/${n.repeat(64)}`;
  const saved = { id: "88", status: "SUCCEEDED", cleanupVersionId, artworkVersionId: "13",
    renderedArtworkVersionIds: ["13"], renderedTextLineIds: [], dayUrl: asset("1"), nightUrl: asset("2"), errorCode: null };
  const parent = { ...saved, id: "89", status: "MANUAL_REVIEW", dayUrl: asset("3"), nightUrl: asset("4"),
    errorCode: "MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED", canRefine: true, refinementRequired: { day: false, night: true } };
  let posts = 0, reads = 0, release = false;
  const summary = () => [{ photoVersionId, activeCleanupVersionId: cleanupVersionId, latestJobId: "89",
    latestStatus: "MANUAL_REVIEW", latestCreatedAt: "2026-12-13T00:00:00Z", currentJobId: "88", currentCleanupVersionId: cleanupVersionId,
    currentAt: "2026-12-12T00:00:00Z", dayAsset: null, nightAsset: null }];
  await installSavedCleanupFixture(page, image, undefined, false, true, false, 0, summary);
  await page.route(`**/api/projects/${projectId}/assets/${originalHash}*`, image);
  await page.route(`**/api/projects/${projectId}/assets/${cleanedHash}*`, image);
  for (const n of ["1","2","3","4"]) await page.route(`**${asset(n)}*`, image);
  await page.route(`**/api/projects/${projectId}/local-sign-codes?**`, r => r.fulfill({ json: { rules: [] } }));
  await page.route(`**/api/projects/${projectId}/budget-estimate?**`, r => r.fulfill({ json: { estimate: null } }));
  await page.route(`**/api/projects/${projectId}/mockup/generation*`, r => {
    const q = new URL(r.request().url()).searchParams;
    if (r.request().method() === "POST") {
      expect(q.get("refine")).toBe("89");
      expect(r.request().headers()["idempotency-key"]).toMatch(/^mockup-refine-/);
      posts++;
      return r.fulfill({ status: 202, json: { jobId: "90", status: "QUEUED", traceId: "refine-fixture" } });
    }
    if (q.get("jobId") === "90") {
      reads++;
      return r.fulfill({ json: { job: release
        ? { ...parent, id: "90", errorCode: "MOCKUP_REFINEMENT_UNCHANGED", refinementRequired: { day: false, night: false } }
        : { ...parent, id: "90", status: "RUNNING", dayUrl: null, nightUrl: null, errorCode: null } } });
    }
    return r.fulfill({ json: { job: q.get("jobId") === "89" ? parent : saved } });
  });
  await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`);
  const after = page.locator('img[alt="After cleanup"]');
  const refine = page.getByRole("button", { name: "Refine", exact: true });
  await expect(refine).toBeEnabled();
  await page.getByRole("button", { name: "Day", exact: true }).click();
  await expect(after).toHaveAttribute("src", new URL(asset("3") + "?variant=display", baseUrl).href);
  for (const [width,height] of [[1440,900],[1280,720],[768,1024],[390,844],[360,800]]) {
    await page.setViewportSize({ width,height });
    await expect(refine).toHaveAttribute("title", "Refine · 1 credit");
    await page.screenshot({ path: test.info().outputPath(`refine-${width}.png`) });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await refine.focus(); await refine.press("Enter");
  await expect.poll(() => reads).toBeGreaterThan(0);
  await expect(refine).toBeDisabled();
  await expect(after).toHaveAttribute("src", new URL(asset("3") + "?variant=display", baseUrl).href);
  release = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(refine).toBeEnabled();
  await expect(after).toHaveAttribute("src", new URL(asset("3") + "?variant=display", baseUrl).href);
  await refine.click();
  await expect(page.getByText("Images are already perfect. No refinement needed.", { exact: false })).toBeVisible();
  expect(posts).toBe(1); expect(errors).toEqual([]); expect(unexpected).toEqual([]);
});

test("Original menu keeps the active cleaned photo reusable without a second cleanup", async ({ page }) => {
  const writes: string[] = [];
  const errors: string[] = [];
  const submissions: Record<string, unknown>[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error") errors.push(entry.text()); });
  page.on("request", request => {
    if (request.method() !== "GET" && request.url().includes("/api/"))
      writes.push(request.method() + " " + new URL(request.url()).pathname);
  });
  await page.routeWebSocket(/^wss:\/\/example\.supabase\.co\/realtime\//, socket => socket.close());
  await installSavedCleanupFixture(page, route => route.fulfill({
    contentType: "image/svg+xml", body: svg("#dc2626"),
  }), undefined, true, true);
  await page.route("**/api/billing/entitlements", route => route.fulfill({json:{}}));
  await page.route(`**/api/projects/${projectId}/local-sign-codes*`, route => route.fulfill({json:{codes:[]}}));
  await page.route(`**/api/projects/${projectId}/assets/*?variant=*`, route => route.fulfill({
    contentType:"image/svg+xml", body:svg(route.request().url().includes(cleanedHash) ? "#16a34a" : "#dc2626"),
  }));
  const day = "8".repeat(64);
  const night = "6".repeat(64);
  for (const hash of [day, night]) {
    await page.route(`**/api/projects/${projectId}/assets/${hash}*`, route => route.fulfill({
      contentType: "image/svg+xml", body: svg(hash === day ? "#204a76" : "#101828"),
    }));
  }
  await page.route(`**/api/projects/${projectId}/mockup/generation*`, route => {
    const request = route.request();
    const query = new URL(request.url()).searchParams;
    if (request.method() === "POST") {
      submissions.push(request.postDataJSON());
      return route.fulfill({status: 202, json: { jobId: "89", status: "QUEUED", traceId: "clean" }});
    }
    return route.fulfill({json: {
      job: query.get("photoVersionId") === secondPhotoVersionId ? null : {
        id: submissions.length ? "89" : "88", status: "SUCCEEDED", cleanupVersionId,
        dayUrl: `/api/projects/${projectId}/assets/${day}`,
        nightUrl: `/api/projects/${projectId}/assets/${night}`,
        artworkVersionId: "13", renderedArtworkVersionIds: ["13"], renderedTextLineIds: [],
        errorCode: null,
      }, traceId: "photo",
    }});
  });
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`);
  const after = page.getByAltText("After cleanup", { exact:true });
  const trigger = page.getByRole("button", {name:"Original", exact:true});
  const cleaned = page.getByRole("menuitem", {name:"Cleaned photo"});
  await expect(after).toHaveAttribute("src", new RegExp(day));
  await page.getByRole("button", {name:"Night", exact:true}).click();
  await expect(after).toHaveAttribute("src", new RegExp(night));
  await trigger.click();
  await expect(cleaned).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(after).toHaveAttribute("src", new RegExp(night));
  for (const [width,height] of [[1440,900],[1280,720],[768,1024],[390,844],[360,800]] as const) {
    await page.setViewportSize({width,height});
    await trigger.click();
    await expect(cleaned).toBeVisible();
    await expect(cleaned).toBeInViewport({ratio: 1});
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({path:`.scratch/mockup-editor/evaluation/original-menu/${width}.png`});
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
  }
  await page.setViewportSize({width:1280,height:720});
  await trigger.press("Enter");
  await expect(cleaned).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(after).toHaveAttribute("src", new RegExp(cleanedHash));
  await expect(page.getByAltText("2D artwork preview")).toHaveCount(0);
  await expectAfterPixel(page,0.7);
  await page.getByRole("button",{name:"View Illuminated storefront, photo 2"}).click();
  await expect(after).toHaveAttribute("src", new RegExp(secondCleanedHash));
  await trigger.click();
  await expect(cleaned).toBeVisible();
  await expect(page.getByRole("menuitem",{name:"Current mockup"})).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button",{name:"View Illuminated storefront, photo 1"}).click();
  await expect(after).toHaveAttribute("src", new RegExp(cleanedHash));
  await page.reload();
  await expect(after).toHaveAttribute("src",new RegExp(cleanedHash));
  await trigger.click();
  await page.getByRole("menuitem", {name:"Current mockup"}).click();
  await expect(after).toHaveAttribute("src",new RegExp(day));
  await trigger.click();
  await cleaned.click();
  expect(writes).toEqual([]);
  await page.getByRole("button", {name:"Generate Mockup", exact:true}).click();
  await expect.poll(()=>submissions.length).toBe(1);
  expect(submissions[0]).toMatchObject({photoVersionId,cleanupVersionId});
  expect(submissions[0]).not.toHaveProperty("cardUpdate");
  await expect(after).toHaveAttribute("src",new RegExp(day));
  expect(writes).toEqual([`POST /api/projects/${projectId}/mockup/generation`]);
  expect(errors).toEqual([]);
});
