import { expect, test, type Page } from "playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { addCookieHeader, baseUrl } from "./helpers";

const projectId = "42";
const dayHash = "d".repeat(64);
const cleanupHash = "c".repeat(64);
const photoHashes = Array.from({ length: 24 }, (_, i) =>
  (i + 1).toString(16).padStart(64, "0"),
);
const imageUrl = (hash: string, width: number) =>
  `https://storage.example/storage/v1/render/image/sign/project-assets/7/${hash}?width=${width}`;
const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000"><rect width="1600" height="1000" fill="#16a34a"/></svg>';

async function installFixture(
  page: Page,
  options: {
    generationGate?: Promise<void>;
    mismatchedCleanup?: boolean;
    failedThumbnail?: string;
    generationStatus?: number;
    expiredSavedImage?: boolean;
    artworkUploadGate?: Promise<void>;
    withoutSavedMockup?: boolean;
    expiredImageGate?: Promise<void>;
    savedCleanup?: boolean;
    cleanupGate?: Promise<void>;
    newCleanupVersion?: boolean;
  } = {},
) {
  await addCookieHeader(
    page.context(),
    "sb-cqgahycxekkmjgowwldo-auth-token.0=task55-isolated-fixture",
  );
  const requests: string[] = [];
  const workspaceHeaders: Record<string, string>[] = [];
  let artworkUploaded = false;
  let uploadStarted = false;
  let cleanupReads = 0;
  let cleanupReadFinished = false;
  await page.route("**/api/projects/project-assets", async (route) => {
    expect(route.request().method()).toBe("POST");
    uploadStarted = true;
    await options.artworkUploadGate;
    artworkUploaded = true;
    await route.fulfill({
      status: 201,
      json: {
        assetVersionId: "901",
        assetHash: "a".repeat(64),
        contentType: "image/svg+xml",
        widthPixels: 160,
        heightPixels: 100,
        replayed: false,
      },
    });
  });
  page.on("request", (request) => {
    if (
      request.url().includes("/assets/") ||
      request.url().includes("storage.example")
    )
      requests.push(request.url());
  });
  await page.route(`**/api/projects/${projectId}`, (route) =>
    route.fulfill({ json: { workspace: null } }),
  );
  await page.route(
    `**/api/projects/${projectId}/mockup/cleanup-session?**`,
    async (route) => {
      cleanupReads += 1;
      await options.cleanupGate;
      cleanupReadFinished = true;
      return route.fulfill({
        json: {
          workspace: {
            projectId,
            organizationId: "7",
            signId: "8",
            photoVersionId: new URL(route.request().url()).searchParams.get(
              "photoVersionId",
            ),
            sourceCurrent: true,
            session: options.savedCleanup
              ? {
                  id: "12",
                  revision: 2,
                  status: "APPLIED",
                  baselinePhotoVersionId: "72",
                  baselineContentHash: photoHashes[0],
                  activeCleanupVersionId: options.newCleanupVersion
                    ? "23"
                    : "22",
                  sourceCurrent: true,
                }
              : null,
            jobs: [],
            candidates: [],
            versions: options.savedCleanup
              ? [
                  {
                    id: options.newCleanupVersion ? "23" : "22",
                    jobId: "35",
                    sessionId: "12",
                    photoVersionId: "72",
                    contentHash: cleanupHash,
                    mimeType: "image/png",
                    widthPixels: 1600,
                    heightPixels: 1000,
                    removeMask: [],
                    keepMask: [],
                    createdAt: "2026-11-15T00:00:00Z",
                  },
                ]
              : [],
            capability: { available: true, code: "AVAILABLE" },
            writesApproved: true,
          },
        },
      });
    },
  );
  await page.route(`**/api/projects/${projectId}/mockup`, (route) => {
    workspaceHeaders.push(route.request().headers());
    expect(route.request().headers()["x-mockup-display-scope"]).toBe(
      "selected",
    );
    expect(route.request().headers()["x-mockup-sign-id"]).toBe("8");
    return route.fulfill({
      json: {
        workspace: {
          projectId,
          organizationId: "7",
          assetDisplayUrls: Object.fromEntries(
            [
              ...photoHashes,
              dayHash,
              ...(options.savedCleanup ? [cleanupHash] : []),
            ].map((hash) => [hash, imageUrl(hash, 1600)]),
          ),
          assetThumbnailUrls: Object.fromEntries(
            photoHashes.map((hash) => [hash, imageUrl(hash, 128)]),
          ),
          signs: [
            {
              id: "8",
              name: "Storefront",
              photos: photoHashes.map((hash, i) => ({
                id: String(72 + i),
                cleanupSessionId: options.savedCleanup && i === 0 ? "12" : null,
                activeCleanupVersionId:
                  options.savedCleanup && i === 0
                    ? options.newCleanupVersion && workspaceHeaders.length > 1
                      ? "23"
                      : "22"
                    : null,
                content_hash: hash,
                mime_type: "image/svg+xml",
                width_pixels: 1600,
                height_pixels: 1000,
                created_at: "2026-11-14T00:00:00Z",
              })),
              measurements: [],
              artworks: artworkUploaded
                ? [
                    {
                      id: "901",
                      photoVersionId: "72",
                      content_hash: "a".repeat(64),
                      mime_type: "image/svg+xml",
                      width_pixels: 160,
                      height_pixels: 100,
                      created_at: "2026-11-15T00:00:00Z",
                    },
                  ]
                : [],
              cleanups: options.savedCleanup
                ? [
                    {
                      id:
                        options.newCleanupVersion && workspaceHeaders.length > 1
                          ? "23"
                          : "22",
                      photoVersionId: "72",
                      status: "SUCCEEDED",
                      clean_plate_hash: cleanupHash,
                      created_at: "2026-11-15T00:00:00Z",
                      sessionOwned: true,
                    },
                  ]
                : [],
              concepts: [],
              generatedMockups: options.withoutSavedMockup
                ? []
                : [
                    {
                      photoVersionId: "72",
                      activeCleanupVersionId: null,
                      latestJobId: "88",
                      latestStatus: "SUCCEEDED",
                      latestCreatedAt: "2026-11-14T00:00:00Z",
                      currentJobId: "88",
                      currentCleanupVersionId: options.mismatchedCleanup
                        ? "22"
                        : null,
                      currentAt: "2026-11-14T00:00:00Z",
                      dayAsset: {
                        contentHash: dayHash,
                        mimeType: "image/png",
                        widthPixels: 1600,
                        heightPixels: 1000,
                        createdAt: "2026-11-14T00:00:00Z",
                      },
                      nightAsset: null,
                    },
                  ],
            },
          ],
        },
        capabilities: { imageCleanup: { available: true, code: "AVAILABLE" } },
      },
    });
  });
  let generationReadFinished = false;
  let generationReads = 0;
  await page.route(
    `**/api/projects/${projectId}/mockup/generation**`,
    async (route) => {
      expect(route.request().method()).toBe("GET");
      generationReads += 1;
      await options.generationGate;
      generationReadFinished = true;
      if (options.generationStatus) {
        await route.fulfill({
          status: options.generationStatus,
          json: { code: "MOCKUP_GENERATION_READ_FAILED" },
        });
        return;
      }
      await route.fulfill({
        json: {
          job:
            options.mismatchedCleanup || options.withoutSavedMockup
              ? null
              : {
                  id: "88",
                  status: "SUCCEEDED",
                  cleanupVersionId: null,
                  dayUrl:
                    options.expiredSavedImage && generationReads > 1
                      ? `${imageUrl(dayHash, 1600)}&refresh=1`
                      : `/api/projects/${projectId}/assets/${dayHash}`,
                  nightUrl: null,
                  errorCode: null,
                },
          traceId: "task55-fixture",
        },
      });
    },
  );
  await page.route("https://storage.example/**", async (route) => {
    const url = new URL(route.request().url());
    if (
      options.expiredSavedImage &&
      url.pathname.endsWith(dayHash) &&
      !url.searchParams.has("refresh")
    ) {
      await options.expiredImageGate;
      return route.fulfill({
        status: 403,
        body: "expired saved image fixture",
      });
    }
    return options.failedThumbnail &&
      url.pathname.endsWith(options.failedThumbnail) &&
      url.searchParams.get("width") === "128"
      ? route.fulfill({ status: 403, body: "expired fixture" })
      : route.fulfill({ contentType: "image/svg+xml", body: svg });
  });
  await page.route(`**/api/projects/${projectId}/assets/**`, (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: svg }),
  );
  return {
    requests,
    workspaceHeaders,
    uploadStarted: () => uploadStarted,
    cleanupReads: () => cleanupReads,
    cleanupReadFinished: () => cleanupReadFinished,
    generationReadFinished: () => generationReadFinished,
  };
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 360, height: 800 },
]) {
  test(`loads all thumbnails and the selected saved 3D while parameters are pending at ${viewport.width}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(viewport);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    let release!: () => void;
    const generationGate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fixture = await installFixture(page, { generationGate });
    try {
      await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=8`, {
        waitUntil: "domcontentloaded",
      });
      const thumbnails = page.locator(
        'button[aria-label^="View Storefront, photo"] img',
      );
      await expect(thumbnails).toHaveCount(24);
      await expect
        .poll(() =>
          thumbnails.evaluateAll((images) =>
            images.every((image) => {
              const img = image as HTMLImageElement;
              return (
                img.complete &&
                img.naturalWidth > 0 &&
                img.loading === "eager" &&
                img.src.includes("width=128")
              );
            }),
          ),
        )
        .toBe(true);
      const after = page.getByRole("img", {
        name: "After cleanup",
        exact: true,
      });
      await expect(after).toHaveAttribute("src", imageUrl(dayHash, 1600));
      await expect(after).toHaveJSProperty("complete", true);
      await expect
        .poll(() =>
          after.evaluate((image) => (image as HTMLImageElement).naturalWidth),
        )
        .toBeGreaterThan(0);
      expect(fixture.generationReadFinished()).toBe(false);
      const unselectedLarge = fixture.requests.filter((value) => {
        const url = new URL(value);
        return (
          photoHashes.slice(1).some((hash) => url.pathname.endsWith(hash)) &&
          url.searchParams.get("width") !== "128"
        );
      });
      expect(unselectedLarge).toEqual([]);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      expect(errors).toEqual([]);
      const measurement = JSON.stringify(
        await page.evaluate(() => ({
          environment: "isolated routed fixture, not real account latency",
          completedAtMs: performance.now(),
          images: performance
            .getEntriesByType("resource")
            .filter((entry) => entry.name.includes("storage.example"))
            .map((entry) => ({
              startMs: entry.startTime,
              endMs: entry.startTime + entry.duration,
            })),
        })),
        null,
        2,
      );
      await testInfo.attach("isolated-image-scheduling", {
        contentType: "application/json",
        body: measurement,
      });
      const detailsResponse = page.waitForResponse((response) =>
        response.url().includes("/mockup/generation"),
      );
      release();
      await detailsResponse;
      await page.evaluate(
        () =>
          new Promise<void>((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done())),
          ),
      );
      await expect(after).toHaveAttribute("src", imageUrl(dayHash, 1600));
      expect(
        fixture.requests.some((url) =>
          url.includes(`/api/projects/${projectId}/assets/${dayHash}`),
        ),
      ).toBe(false);
      await page.emulateMedia({ reducedMotion: "reduce" });
      const selected = page.getByRole("button", {
        name: "View Storefront, photo 1",
        exact: true,
      });
      await selected.focus();
      await page.keyboard.press("Enter");
      await expect(selected).toBeFocused();
      await expect(selected).toHaveAttribute("aria-pressed", "true");
      expect(
        await page.evaluate(
          () => matchMedia("(prefers-reduced-motion: reduce)").matches,
        ),
      ).toBe(true);
      const evidenceDir = resolve(
        ".scratch/mockup-editor/evaluation/task55-photo-loading-2026-11-14",
      );
      await mkdir(evidenceDir, { recursive: true });
      await writeFile(
        resolve(evidenceDir, `${viewport.width}x${viewport.height}.json`),
        measurement,
      );
      await page.screenshot({
        path: resolve(evidenceDir, `${viewport.width}x${viewport.height}.png`),
      });
      expect(errors).toEqual([]);
    } finally {
      release();
    }
  });
}

test("does not preview a saved 3D from a different Cleanup version", async ({
  page,
}) => {
  const fixture = await installFixture(page, { mismatchedCleanup: true });
  await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=8`);
  await expect(
    page.getByRole("img", { name: "Site photo for Storefront", exact: true }),
  ).toHaveAttribute("src", imageUrl(photoHashes[0]!, 1600));
  expect(fixture.requests.some((value) => value.includes(dayHash))).toBe(false);
});

test("retries an expired thumbnail once using the thumbnail proxy", async ({
  page,
}) => {
  const hash = photoHashes.at(-1)!;
  const fixture = await installFixture(page, {
    failedThumbnail: hash,
    mismatchedCleanup: true,
  });
  await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=8`);
  const thumbnail = page.locator(
    'button[aria-label="View Storefront, photo 24"] img',
  );
  await expect(thumbnail).toHaveJSProperty(
    "src",
    `${baseUrl}/api/projects/${projectId}/assets/${hash}?variant=thumbnail`,
  );
  await expect(thumbnail).toHaveJSProperty("complete", true);
  await expect
    .poll(() =>
      thumbnail.evaluate((image) => (image as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  const requests = fixture.requests.filter((value) => value.includes(hash));
  expect(requests).toHaveLength(2);
  expect(
    requests.every(
      (value) =>
        value.includes("width=128") || value.includes("variant=thumbnail"),
    ),
  ).toBe(true);
});

test("keeps the authorized saved 3D when its Composition details temporarily fail", async ({
  page,
}) => {
  const fixture = await installFixture(page, { generationStatus: 500 });
  await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=8`);
  await expect.poll(fixture.generationReadFinished).toBe(true);
  const after = page.getByRole("img", { name: "After cleanup", exact: true });
  await expect(after).toHaveAttribute("src", imageUrl(dayHash, 1600));
  await expect
    .poll(() =>
      after.evaluate((image) => (image as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
});

test("refreshes an expired saved 3D URL without clearing the saved job", async ({
  page,
}) => {
  let releaseImage!: () => void;
  const expiredImageGate = new Promise<void>((resolve) => {
    releaseImage = resolve;
  });
  const fixture = await installFixture(page, {
    expiredSavedImage: true,
    expiredImageGate,
  });
  await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=8`);
  await expect.poll(fixture.generationReadFinished).toBe(true);
  await page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      ),
  );
  releaseImage();
  const after = page.getByRole("img", { name: "After cleanup", exact: true });
  await expect(after).toHaveAttribute(
    "src",
    `${imageUrl(dayHash, 1600)}&refresh=1`,
  );
  await expect
    .poll(() =>
      after.evaluate((image) => (image as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  expect(fixture.requests.some((url) => url.includes("refresh=1"))).toBe(true);
});

test("workspace refresh after a delayed artwork upload signs the currently selected photo", async ({
  page,
}) => {
  let release!: () => void;
  const artworkUploadGate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const fixture = await installFixture(page, {
    withoutSavedMockup: true,
    artworkUploadGate,
  });
  try {
    await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=8`);
    await expect.poll(fixture.generationReadFinished).toBe(true);
    await page
      .getByRole("region", { name: "Composition", exact: true })
      .locator('input[type="file"]')
      .setInputFiles({
        name: "added-artwork.svg",
        mimeType: "image/svg+xml",
        buffer: Buffer.from(svg),
      });
    await expect.poll(fixture.uploadStarted).toBe(true);
    const photo2 = page.getByRole("button", {
      name: "View Storefront, photo 2",
      exact: true,
    });
    await photo2.click();
    await expect(photo2).toHaveAttribute("aria-pressed", "true");
    release();
    await expect.poll(() => fixture.workspaceHeaders.length).toBe(2);
    expect(fixture.workspaceHeaders[1]).toMatchObject({
      "x-mockup-display-scope": "selected",
      "x-mockup-sign-id": "8",
      "x-mockup-photo-id": "73",
    });
    await expect(photo2).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('[class*="artworkCard"]')).toHaveCount(0);
    await page
      .getByRole("button", { name: "View Storefront, photo 1", exact: true })
      .click();
    await expect(page.locator('[class*="artworkCard"]')).toHaveCount(1);
  } finally {
    release();
  }
});

test("a signed image that fails before details never replaces its working fallback after details arrive", async ({
  page,
}) => {
  let release!: () => void;
  const generationGate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const fixture = await installFixture(page, {
    expiredSavedImage: true,
    generationGate,
  });
  try {
    await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=8`);
    const after = page.getByRole("img", { name: "After cleanup", exact: true });
    await expect(after).toHaveAttribute(
      "src",
      `${baseUrl}/api/projects/${projectId}/assets/${dayHash}?variant=display`,
    );
    await expect
      .poll(() =>
        after.evaluate((image) => (image as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
    expect(fixture.generationReadFinished()).toBe(false);
    const failedRequestsBeforeDetails = fixture.requests.filter(
      (url) => url === imageUrl(dayHash, 1600),
    ).length;
    expect(failedRequestsBeforeDetails).toBeGreaterThan(0);
    release();
    await expect.poll(fixture.generationReadFinished).toBe(true);
    await expect(after).toHaveAttribute(
      "src",
      `${baseUrl}/api/projects/${projectId}/assets/${dayHash}?variant=display`,
    );
    await expect
      .poll(() =>
        after.evaluate((image) => (image as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
    expect(
      fixture.requests.filter((url) => url === imageUrl(dayHash, 1600)),
    ).toHaveLength(failedRequestsBeforeDetails);
  } finally {
    release();
  }
});

test("a local rerender keeps the current Cleanup read and its unchanged saved version does not reload the workspace", async ({
  page,
}) => {
  let release!: () => void;
  const cleanupGate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const fixture = await installFixture(page, {
    withoutSavedMockup: true,
    savedCleanup: true,
    cleanupGate,
  });
  try {
    await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=8`);
    await expect.poll(fixture.cleanupReads).toBeGreaterThan(0);
    const after = page.getByRole("img", { name: "After cleanup", exact: true });
    await expect
      .poll(() =>
        after.evaluate((image) => (image as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
    await page.evaluate(
      () =>
        new Promise<void>((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        ),
    );
    const readsBeforeUnitChange = fixture.cleanupReads();
    // Next development Strict Mode can mount, cancel and remount once.
    expect(readsBeforeUnitChange).toBeLessThanOrEqual(2);
    const feet = page.getByRole("button", { name: "FT", exact: true });
    await feet.click();
    await expect(feet).toHaveAttribute("aria-pressed", "true");
    expect(fixture.cleanupReads()).toBe(readsBeforeUnitChange);
    release();
    await expect.poll(fixture.cleanupReadFinished).toBe(true);
    await page.evaluate(
      () =>
        new Promise<void>((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        ),
    );
    expect(fixture.workspaceHeaders).toHaveLength(1);
    expect(fixture.cleanupReads()).toBe(readsBeforeUnitChange);
    await expect
      .poll(() =>
        after.evaluate((image) => (image as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
  } finally {
    release();
  }
});

test("a genuinely newer saved Cleanup version still refreshes the workspace once", async ({
  page,
}) => {
  const fixture = await installFixture(page, {
    withoutSavedMockup: true,
    savedCleanup: true,
    newCleanupVersion: true,
  });
  await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=8`);
  await expect.poll(() => fixture.workspaceHeaders.length).toBe(2);
  await expect.poll(fixture.cleanupReadFinished).toBe(true);
  const after = page.getByRole("img", { name: "After cleanup", exact: true });
  await expect
    .poll(() =>
      after.evaluate((image) => (image as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      ),
  );
  expect(fixture.workspaceHeaders).toHaveLength(2);
});
