import { createRequire } from "node:module";
import { writeFile } from "node:fs/promises";

import {
  expect,
  test,
  type BrowserContext,
  type Page,
  type Request as BrowserRequest,
} from "playwright/test";

import { mockupWorkspaceFromApi } from "../../apps/web/src/lib/projects/mockup-read-model";
import { currentCleanupBackground } from "../../apps/web/src/lib/projects/cleanup-background";
import {
  assessDirectCleanupBlend,
  inferDirectCleanupRegion,
} from "../../apps/web/src/lib/projects/cleanup-v2-core/direct-quality";
import {
  eraseQualityAccepted,
  eraseQualityLimits,
  maskMarginPx,
  scoreErase,
} from "../../apps/web/src/lib/projects/cleanup-v2-core/pixels";
import { baseUrl } from "./helpers";

type SharpPipeline = {
  ensureAlpha(): SharpPipeline;
  raw(): SharpPipeline;
  toBuffer(options: { resolveWithObject: true }): Promise<{
    data: Buffer;
    info: { width: number; height: number; channels: number };
  }>;
};

const requireFromWeb = createRequire(`${process.cwd()}/apps/web/package.json`);
const sharp = requireFromWeb("sharp") as (input: Buffer) => SharpPipeline;

function cleanupImageUrl(assetUrl: string): string {
  const url = new URL(assetUrl, baseUrl);
  if (
    url.origin === baseUrl &&
    /^\/api\/projects\/\d+\/assets\/[0-9a-f]{64}$/.test(url.pathname)
  )
    url.searchParams.delete("download");
  return url.toString();
}

const authorized = process.env.RUN_CLEANUP_E2E === "I_AM_THE_PRODUCT_OWNER";
const projectId = process.env.CLEANUP_E2E_PROJECT_ID ?? "11";
const signId = process.env.CLEANUP_E2E_SIGN_ID;
const photoVersionId = process.env.CLEANUP_E2E_PHOTO_A_ID;
const signBId = process.env.CLEANUP_E2E_SIGN_B_ID;
const photoBId = process.env.CLEANUP_E2E_PHOTO_B_ID;
const action = process.env.CLEANUP_E2E_ACTION ?? "run";
const expectedPendingJobId = process.env.CLEANUP_E2E_PENDING_JOB_ID;
const savedAuthState = process.env.CLEANUP_E2E_STORAGE_STATE;

if (savedAuthState) test.use({ storageState: savedAuthState });

type CleanupWorkspace = {
  session?: {
    id?: string;
    revision?: number;
    baselinePhotoVersionId?: string;
    baselineAssetUrl?: string;
    activeCleanupVersionId?: string | null;
  } | null;
  jobs?: Array<{
    id?: string;
    operation?: string;
    status?: string;
    errorCode?: string | null;
    cleanupVersionId?: string | null;
    sourceCleanupVersionId?: string | null;
  }>;
  versions?: Array<{
    id?: string;
    jobId?: string;
    photoVersionId?: string;
    contentHash?: string;
    assetUrl?: string;
    widthPixels?: number;
    heightPixels?: number;
    removeMask?: ReadonlyArray<
      ReadonlyArray<Readonly<{ x: number; y: number }>>
    >;
  }>;
};

test("runs one real Cleanup request and verifies its saved result", async ({
  page,
}, testInfo) => {
  test.skip(
    !authorized &&
      action !== "inspect-prewarm-ab" &&
      action !== "inspect-persistence" &&
      action !== "inspect-quality-metrics" &&
      action !== "inspect-controls" &&
      action !== "inspect-status-read-failure",
    "Mutating Cleanup actions require explicit Product Owner authorization; controls, persistence, image-metric, status-read-failure, and prewarm diagnostics are read-only.",
  );
  test.setTimeout((action === "run-and-refine" ? 15 : 8) * 60_000);

  if (
    action === "inspect-quality-metrics" ||
    action === "inspect-controls" ||
    action === "inspect-status-read-failure"
  ) {
    await page.route("**/mockup/cleanup-session**", async (route) => {
      if (route.request().method() === "POST") {
        await route.abort();
        return;
      }
      await route.continue();
    });
  }

  if (action === "inspect-inventory") {
    const response = await page.request.get(
      new URL(
        `/api/projects/${encodeURIComponent(projectId)}/mockup`,
        baseUrl,
      ).toString(),
    );
    expect(response.ok()).toBe(true);
    const body = (await response.json()) as { workspace?: unknown };
    const project = mockupWorkspaceFromApi(body.workspace);
    const inventory = project.signs.map((sign) => ({
      signId: sign.id,
      photos: sign.photos.map((photo) => ({
        photoVersionId: photo.id,
        cleanupSessionId: photo.cleanupSessionId ?? null,
        activeCleanupVersionId: photo.activeCleanupVersionId ?? null,
      })),
      activeCleanupVersionIds: sign.cleanups
        .filter(
          (cleanup) => cleanup.sessionOwned && cleanup.status === "SUCCEEDED",
        )
        .map((cleanup) => cleanup.id),
    }));
    console.log(`CLEANUP_PHOTO_INVENTORY ${JSON.stringify(inventory)}`);
    await testInfo.attach("cleanup-photo-inventory.json", {
      body: JSON.stringify(inventory, null, 2),
      contentType: "application/json",
    });
    return;
  }

  expect(signId, "CLEANUP_E2E_SIGN_ID is required.").toBeTruthy();
  expect(photoVersionId, "CLEANUP_E2E_PHOTO_A_ID is required.").toBeTruthy();

  const cleanupUrl = new URL(
    `/api/projects/${encodeURIComponent(projectId)}/mockup/cleanup-session`,
    baseUrl,
  );
  cleanupUrl.searchParams.set("signId", signId as string);
  cleanupUrl.searchParams.set("photoVersionId", photoVersionId as string);
  const read = async () => {
    const response = await page.request.get(cleanupUrl.toString());
    if (!response.ok()) {
      let safeCode = "UNKNOWN";
      try {
        const body = (await response.json()) as { code?: unknown };
        if (
          typeof body.code === "string" &&
          /^[A-Z][A-Z0-9_]{1,80}$/.test(body.code)
        )
          safeCode = body.code;
      } catch {
        safeCode = "NON_JSON_RESPONSE";
      }
      throw new Error(
        `Cleanup status GET failed (HTTP ${response.status()}, ${safeCode}).`,
      );
    }
    return ((await response.json()) as { workspace?: CleanupWorkspace })
      .workspace as CleanupWorkspace;
  };
  const pending = (workspace: CleanupWorkspace) =>
    workspace.jobs?.find((job) =>
      ["QUEUED", "RUNNING"].includes(job.status ?? ""),
    );
  const assertTextureAndSeamQuality = async (
    workspace: CleanupWorkspace,
    cleanupVersionId: string,
    artifactLabel: string,
  ) => {
    const cleanupVersion = workspace.versions?.find(
      (entry) => entry.id === cleanupVersionId,
    );
    expect(cleanupVersion).toBeTruthy();
    expect(cleanupVersion?.widthPixels).toBeGreaterThan(0);
    expect(cleanupVersion?.heightPixels).toBeGreaterThan(0);
    expect(workspace.session?.baselineAssetUrl).toBeTruthy();
    expect(cleanupVersion?.assetUrl).toBeTruthy();

    const [baselineResponse, resultResponse] = await Promise.all([
      page.request.get(
        cleanupImageUrl(workspace.session?.baselineAssetUrl as string),
      ),
      page.request.get(cleanupImageUrl(cleanupVersion?.assetUrl as string)),
    ]);
    const safeStatus = async (response: typeof baselineResponse) => {
      let code: string | null = null;
      try {
        const body = (await response.json()) as { code?: unknown };
        if (
          typeof body.code === "string" &&
          /^[A-Z][A-Z0-9_]{1,80}$/.test(body.code)
        )
          code = body.code;
      } catch {
        // Keep provider and storage response bodies out of test output.
      }
      return `${response.status()}${code ? ` ${code}` : ""}`;
    };
    const baselineStatus = baselineResponse.ok()
      ? "ok"
      : await safeStatus(baselineResponse);
    const resultStatus = resultResponse.ok()
      ? "ok"
      : await safeStatus(resultResponse);
    expect(
      baselineResponse.ok(),
      `Baseline asset status: ${baselineStatus}`,
    ).toBe(true);
    expect(resultResponse.ok(), `Cleanup asset status: ${resultStatus}`).toBe(
      true,
    );
    const [baselineBytes, resultBytes] = await Promise.all([
      baselineResponse.body(),
      resultResponse.body(),
    ]);
    if (action === "inspect-quality" || action === "inspect-quality-metrics") {
      const extension = (contentType: string | undefined) =>
        contentType?.split(";")[0] === "image/png"
          ? "png"
          : contentType?.split(";")[0] === "image/webp"
            ? "webp"
            : "jpg";
      await Promise.all([
        writeFile(
          testInfo.outputPath(
            `${artifactLabel}-original.${extension(baselineResponse.headers()["content-type"])}`,
          ),
          baselineBytes,
        ),
        writeFile(
          testInfo.outputPath(
            `${artifactLabel}-result.${extension(resultResponse.headers()["content-type"])}`,
          ),
          resultBytes,
        ),
      ]);
    }
    const [baseline, result] = await Promise.all([
      sharp(baselineBytes)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true }),
      sharp(resultBytes)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true }),
    ]);
    const width = cleanupVersion?.widthPixels as number;
    const height = cleanupVersion?.heightPixels as number;
    expect(baseline.info).toMatchObject({ width, height, channels: 4 });
    expect(result.info).toMatchObject({ width, height, channels: 4 });

    const storedPolygons = cleanupVersion?.removeMask ?? [];
    const inferredRegion =
      storedPolygons.length === 0
        ? inferDirectCleanupRegion({
            before: baseline.data,
            after: result.data,
            width,
            height,
          })
        : null;
    expect(
      storedPolygons.length > 0 || inferredRegion,
      `${artifactLabel} must expose one localized edit for texture and seam measurement.`,
    ).toBeTruthy();
    const polygons =
      storedPolygons.length > 0
        ? storedPolygons
        : (inferredRegion?.polygons as ReadonlyArray<
            ReadonlyArray<Readonly<{ x: number; y: number }>>
          >);
    const marginPx =
      storedPolygons.length > 0 ? maskMarginPx(width, height) : 0;
    const baselineScore = scoreErase({
      rgba: baseline.data,
      width,
      height,
      polygons,
      marginPx,
    });
    const resultScore = scoreErase({
      rgba: result.data,
      width,
      height,
      polygons,
      marginPx,
    });
    const limits = eraseQualityLimits(baselineScore);
    const legacyBoundaryAccepted = eraseQualityAccepted(resultScore, limits);
    const directBlend = inferredRegion
      ? assessDirectCleanupBlend({
          before: baseline.data,
          after: result.data,
          width,
          height,
          region: inferredRegion,
        })
      : null;
    const accepted = legacyBoundaryAccepted && (directBlend?.accepted ?? true);
    const qualityReport = JSON.stringify(
      {
        measurementSource:
          storedPolygons.length > 0 ? "PERSISTED_MASK" : "PIXEL_DIFF",
        inferredRegion,
        baselineScore,
        resultScore,
        limits,
        directBlend,
        accepted,
      },
      null,
      2,
    );
    await writeFile(
      testInfo.outputPath(`${artifactLabel}-texture-seam-quality.json`),
      qualityReport,
    );
    await testInfo.attach(`${artifactLabel}-texture-seam-quality.json`, {
      body: qualityReport,
      contentType: "application/json",
    });
    console.log(
      `CLEANUP_TEXTURE_SEAM_QUALITY ${JSON.stringify({
        measurementSource:
          storedPolygons.length > 0 ? "PERSISTED_MASK" : "PIXEL_DIFF",
        inferredRegion,
        baselineScore,
        resultScore,
        limits,
        directBlend,
        accepted,
      })}`,
    );
    expect(
      accepted,
      `${artifactLabel} has a visible seam, color step, outside edit, or texture mismatch: ${JSON.stringify({ resultScore, limits, directBlend })}`,
    ).toBe(true);
  };

  if (action === "cancel-stale") {
    const workspace = await read();
    const job = pending(workspace);
    expect(job?.id).toBe(expectedPendingJobId);
    const response = await page.request.post(
      new URL(
        `/api/projects/${encodeURIComponent(projectId)}/mockup/cleanup-session`,
        baseUrl,
      ).toString(),
      {
        headers: { "idempotency-key": `cleanup-e2e-cancel-${job?.id}` },
        data: {
          signId,
          operation: "CANCEL",
          payload: {
            photoVersionId,
            sessionId: workspace.session?.id,
            expectedRevision: workspace.session?.revision,
            jobId: job?.id,
          },
        },
      },
    );
    expect(response.ok(), await response.text()).toBe(true);
    await expect.poll(async () => pending(await read())?.id ?? null).toBeNull();
    return;
  }

  expect([
    "inspect",
    "inspect-controls",
    "inspect-failure",
    "inspect-inventory",
    "inspect-quality",
    "inspect-quality-metrics",
    "inspect-prewarm-ab",
    "inspect-persistence",
    "inspect-status-read-failure",
    "refine-existing",
    "run",
    "run-and-refine",
  ]).toContain(action);
  const before = await read();
  expect(pending(before), "No earlier Cleanup job may still be active.").toBe(
    undefined,
  );
  const previousJobIds = new Set(before.jobs?.map((job) => job.id));

  const projectResponse = await page.request.get(
    new URL(
      `/api/projects/${encodeURIComponent(projectId)}/mockup`,
      baseUrl,
    ).toString(),
  );
  expect(projectResponse.ok()).toBe(true);
  const projectBody = (await projectResponse.json()) as { workspace?: unknown };
  const project = mockupWorkspaceFromApi(projectBody.workspace);
  const sign = project.signs.find((entry) => entry.id === signId);
  expect(sign).toBeTruthy();
  const photoIndex = sign?.photos?.findIndex(
    (photo) => photo.id === photoVersionId,
  );
  expect(photoIndex).toBeGreaterThanOrEqual(0);

  if (action === "inspect-prewarm-ab") {
    const activeVersion = before.versions?.find(
      (entry) => entry.id === before.session?.activeCleanupVersionId,
    );
    expect(activeVersion?.assetUrl).toBeTruthy();
    expect(before.session?.baselineAssetUrl).toBeTruthy();
    const afterPath = new URL(activeVersion?.assetUrl as string, baseUrl)
      .pathname;
    const beforePath = new URL(
      before.session?.baselineAssetUrl as string,
      baseUrl,
    ).pathname;
    const otherAfterPaths = new Set<string>();
    for (const workspaceSign of project.signs) {
      for (const photo of workspaceSign.photos) {
        const saved = currentCleanupBackground({
          cleanupSessionId: photo.cleanupSessionId,
          activeCleanupVersionId: photo.activeCleanupVersionId,
          cleanups: workspaceSign.cleanups,
        });
        if (!saved?.assetUrl) continue;
        const path = new URL(saved.assetUrl, baseUrl).pathname;
        if (path !== afterPath && path !== beforePath)
          otherAfterPaths.add(path);
      }
    }
    expect(
      otherAfterPaths.size,
      "A/B test requires another saved Cleanup After asset to exercise project-wide prewarming.",
    ).toBeGreaterThan(0);

    const browser = page.context().browser();
    expect(
      browser,
      "Playwright browser is required for isolated cache contexts.",
    ).toBeTruthy();
    const savedState = await page.context().storageState();
    const createdContexts: BrowserContext[] = [];
    const cleanupPostRequests: string[] = [];
    const assetNonGetRequests: string[] = [];
    const runColdPass = async (
      targetPage: Page,
      label: "normal-prewarm" | "other-after-blocked",
    ) => {
      let blockedRequests = 0;
      let observedOtherAfterRequests = 0;
      const responseTimings: Array<
        Readonly<{
          asset: "after" | "before" | "other";
          stage: "authorized-redirect" | "storage-response" | "other-response";
          status: number;
          durationMs: number | null;
        }>
      > = [];
      await targetPage.route(
        "**/api/projects/*/mockup/cleanup-session",
        async (route) => {
          if (route.request().method() === "POST") {
            cleanupPostRequests.push(`${label}:POST`);
            await route.abort();
            return;
          }
          await route.continue();
        },
      );
      targetPage.on("request", (request) => {
        const url = new URL(request.url());
        if (
          url.pathname.startsWith(`/api/projects/${projectId}/assets/`) &&
          request.method() !== "GET"
        )
          assetNonGetRequests.push(`${label}:${request.method()}`);
      });
      targetPage.on("response", (response) => {
        const request = response.request();
        const redirectedFrom = request.redirectedFrom();
        const sourceUrl = new URL(redirectedFrom?.url() ?? response.url());
        if (
          !sourceUrl.pathname.startsWith(`/api/projects/${projectId}/assets/`)
        )
          return;
        const asset =
          sourceUrl.pathname === afterPath
            ? "after"
            : sourceUrl.pathname === beforePath
              ? "before"
              : otherAfterPaths.has(sourceUrl.pathname)
                ? "other"
                : null;
        if (!asset) return;
        const responseEnd = request.timing().responseEnd;
        responseTimings.push({
          asset,
          stage:
            response.status() === 307
              ? "authorized-redirect"
              : redirectedFrom
                ? "storage-response"
                : "other-response",
          status: response.status(),
          durationMs: responseEnd >= 0 ? Math.round(responseEnd) : null,
        });
      });

      await targetPage.route("**/api/projects/*/assets/**", async (route) => {
        const url = new URL(route.request().url());
        if (otherAfterPaths.has(url.pathname)) observedOtherAfterRequests += 1;
        if (
          label === "other-after-blocked" &&
          route.request().resourceType() === "image" &&
          otherAfterPaths.has(url.pathname)
        ) {
          blockedRequests += 1;
          await route.abort("blockedbyclient");
          return;
        }
        await route.continue();
      });

      const startedAt = Date.now();
      await targetPage.goto(
        new URL(
          `/projects/${encodeURIComponent(projectId)}/mockups/new?signId=${encodeURIComponent(signId as string)}`,
          baseUrl,
        ).toString(),
        { waitUntil: "domcontentloaded" },
      );
      const photoButton = targetPage.getByRole("button", {
        name: `View ${sign?.name}, photo ${(photoIndex as number) + 1}`,
        exact: true,
      });
      await photoButton.click();
      const imageResults = await Promise.all(
        (["After cleanup", "Before cleanup"] as const).map(async (alt) => {
          const image = targetPage.getByRole("img", { name: alt, exact: true });
          await expect(image).toBeVisible({ timeout: 30_000 });
          await expect
            .poll(
              () =>
                image.evaluate((node) =>
                  node instanceof HTMLImageElement && node.complete
                    ? node.naturalWidth
                    : 0,
                ),
              { timeout: 30_000, intervals: [250, 500, 1_000] },
            )
            .toBeGreaterThan(0);
          const decodeMs = await image.evaluate(async (node) => {
            if (!(node instanceof HTMLImageElement)) return null;
            const started = performance.now();
            await node.decode();
            return Math.round(performance.now() - started);
          });
          return { alt, decodeMs };
        }),
      );
      const totalUntilBothLoadedMs = Date.now() - startedAt;
      const resourceTimings = await targetPage.evaluate(
        (paths) =>
          performance
            .getEntriesByType("resource")
            .filter((entry) => {
              const path = new URL(entry.name).pathname;
              return path === paths.after || path === paths.before;
            })
            .map((entry) => ({
              asset:
                new URL(entry.name).pathname === paths.after
                  ? "after"
                  : "before",
              durationMs: Math.round(entry.duration),
              transferSizeBytes: (entry as PerformanceResourceTiming)
                .transferSize,
            })),
        { after: afterPath, before: beforePath },
      );
      return {
        label,
        blockedOtherAfterRequests: blockedRequests,
        observedOtherAfterRequests,
        totalUntilBothLoadedMs,
        imageDecodeAfterLoadMs: imageResults,
        responseTimings,
        resourceTimings,
      };
    };

    try {
      const normal = await runColdPass(page, "normal-prewarm");
      const isolatedContext = await browser!.newContext({
        storageState: savedState,
      });
      createdContexts.push(isolatedContext);
      const isolatedPage = await isolatedContext.newPage();
      const blocked = await runColdPass(isolatedPage, "other-after-blocked");
      expect(cleanupPostRequests).toEqual([]);
      expect(assetNonGetRequests).toEqual([]);
      const report = {
        projectId,
        photoVersionId,
        otherSavedAfterAssetCount: otherAfterPaths.size,
        passes: [normal, blocked],
        cleanupPostRequests,
        assetNonGetRequests,
      };
      console.log(`CLEANUP_PREWARM_AB_METRICS ${JSON.stringify(report)}`);
      await testInfo.attach("cleanup-prewarm-ab-metrics.json", {
        body: JSON.stringify(report, null, 2),
        contentType: "application/json",
      });
      expect(blocked.observedOtherAfterRequests).toBeGreaterThan(0);
      expect(blocked.blockedOtherAfterRequests).toBeGreaterThan(0);
    } finally {
      for (const context of createdContexts) await context.close();
    }
    return;
  }

  const postRequests: string[] = [];
  if (
    action === "inspect-controls" ||
    action === "inspect-failure" ||
    action === "inspect-quality" ||
    action === "inspect-quality-metrics" ||
    action === "inspect-status-read-failure" ||
    action === "inspect-persistence" ||
    action === "refine-existing"
  ) {
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        request.url().includes("/mockup/cleanup-session")
      )
        postRequests.push(request.url());
    });
  }

  if (action === "inspect-quality-metrics") {
    const activeVersionId = before.session?.activeCleanupVersionId;
    expect(
      activeVersionId,
      "Photo must have a persisted Cleanup version.",
    ).toBeTruthy();
    await assertTextureAndSeamQuality(
      before,
      activeVersionId as string,
      "existing-saved-cleanup",
    );
    expect(postRequests).toEqual([]);
    return;
  }

  if (action === "inspect-status-read-failure") {
    const activeVersion = before.versions?.find(
      (version) => version.id === before.session?.activeCleanupVersionId,
    );
    expect(activeVersion?.assetUrl).toBeTruthy();
    const statusPath = `/api/projects/${projectId}/mockup/cleanup-session`;
    let injectedFailures = 0;
    let allowStatusReads = false;
    const cleanupPostRequests: string[] = [];
    await page.route(`**${statusPath}**`, async (route) => {
      const request = route.request();
      if (request.method() === "POST") {
        cleanupPostRequests.push("POST");
        await route.abort();
        return;
      }
      if (request.method() !== "GET") {
        await route.abort();
        return;
      }
      const url = new URL(request.url());
      if (
        url.searchParams.get("signId") === signId &&
        url.searchParams.get("photoVersionId") === photoVersionId &&
        !allowStatusReads
      ) {
        injectedFailures += 1;
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ code: "CLEANUP_READ_FAILED" }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto(
      new URL(
        `/projects/${encodeURIComponent(projectId)}/mockups/new?signId=${encodeURIComponent(signId as string)}`,
        baseUrl,
      ).toString(),
    );
    const photoButton = page.getByRole("button", {
      name: `View ${sign?.name}, photo ${(photoIndex as number) + 1}`,
      exact: true,
    });
    await photoButton.click();
    await expect(photoButton).toHaveAttribute("aria-pressed", "true");
    const statusAlert = page.getByRole("alert").filter({
      hasText:
        "Cleanup status could not be refreshed. Refresh status to check the result.",
    });
    await expect
      .poll(() => injectedFailures, { timeout: 20_000 })
      .toBeGreaterThanOrEqual(2);
    await expect(statusAlert).toBeVisible({ timeout: 20_000 });

    allowStatusReads = true;
    await page
      .getByRole("button", { name: "Refresh status", exact: true })
      .click();
    await expect(statusAlert).toHaveCount(0, { timeout: 15_000 });
    const afterImage = page.getByRole("img", {
      name: "After cleanup",
      exact: true,
    });
    await expect(afterImage).toBeVisible({ timeout: 15_000 });
    await expect(afterImage).toHaveAttribute(
      "src",
      new RegExp(new URL(activeVersion?.assetUrl as string, baseUrl).pathname),
    );
    expect(injectedFailures).toBeGreaterThanOrEqual(2);
    expect(cleanupPostRequests).toEqual([]);
    expect(postRequests).toEqual([]);
    return;
  }

  const imageResponses: Array<
    Promise<
      Readonly<{
        asset: "after" | "before" | "other";
        stage: "authorized-redirect" | "storage-response" | "asset-response";
        download: string | null;
        resourceType: string;
        status: number;
        durationMs: number | null;
        cacheControl: string | null;
        errorCode: string | null;
        sourceLabel: string | null;
      }>
    >
  > = [];
  const trackedAssetLabels = new Map<string, string>();
  for (const projectSign of project.signs) {
    for (const photo of projectSign.photos) {
      if (photo.assetUrl) {
        trackedAssetLabels.set(
          new URL(photo.assetUrl, baseUrl).pathname,
          `photo:${projectSign.id}:${photo.id}`,
        );
      }
    }
    for (const cleanup of projectSign.cleanups) {
      if (cleanup.assetUrl) {
        trackedAssetLabels.set(
          new URL(cleanup.assetUrl, baseUrl).pathname,
          `cleanup:${projectSign.id}:${cleanup.id}`,
        );
      }
    }
  }
  const imageRequestFailures: Array<
    Readonly<{ asset: "after" | "before"; error: string }>
  > = [];
  const cleanupSessionReadResponses: Array<
    Promise<
      Readonly<{
        status: number;
        contentType: string | null;
        code: string | null;
      }>
    >
  > = [];
  const cleanupSessionRequestFailures: string[] = [];
  const browserReadEvidence: Array<
    Readonly<{
      kind: string;
      scope?: string;
      status?: number;
      elapsedMs?: number | null;
      contentType?: string | null;
      code?: string | null;
      error?: string;
    }>
  > = [];
  const browserRequestStartedAt = new WeakMap<BrowserRequest, number>();
  if (action === "inspect-persistence") {
    page.on("request", (request) => {
      if (request.method() === "GET")
        browserRequestStartedAt.set(request, Date.now());
    });
    page.on("response", async (response) => {
      const request = response.request();
      if (request.method() !== "GET") return;
      const url = new URL(response.url());
      let kind: string | null = null;
      let scope: string | undefined;
      if (url.pathname === `/api/projects/${projectId}/mockup`)
        kind = "mockup-workspace";
      else if (url.pathname.endsWith("/mockup/cleanup-session")) {
        kind = "cleanup-session";
        scope = `sign:${url.searchParams.get("signId") ?? "?"}/photo:${url.searchParams.get("photoVersionId") ?? "?"}`;
      } else if (
        url.pathname.startsWith(`/api/projects/${projectId}/assets/`)
      ) {
        kind = "project-asset";
        scope = trackedAssetLabels.get(url.pathname) ?? "asset:unknown";
      } else if (url.pathname.includes("/storage/v1/object/")) {
        kind = "storage-object";
        let source = request.redirectedFrom();
        while (source) {
          const sourcePath = new URL(source.url()).pathname;
          const label = trackedAssetLabels.get(sourcePath);
          if (label) {
            scope = label;
            break;
          }
          source = source.redirectedFrom();
        }
      }
      if (!kind) return;
      const duration = browserRequestStartedAt.has(request)
        ? Date.now() - (browserRequestStartedAt.get(request) as number)
        : null;
      let code: string | null = null;
      if (response.status() >= 400) {
        try {
          const body = (await response.json()) as { code?: unknown };
          if (typeof body.code === "string") code = body.code;
        } catch {
          code = "NON_JSON_ERROR";
        }
      }
      browserReadEvidence.push({
        kind,
        scope,
        status: response.status(),
        elapsedMs: duration,
        contentType: response.headers()["content-type"] ?? null,
        code,
      });
    });
    page.on("requestfailed", (request) => {
      if (request.method() !== "GET") return;
      const url = new URL(request.url());
      if (
        url.pathname === `/api/projects/${projectId}/mockup` ||
        url.pathname.endsWith("/mockup/cleanup-session") ||
        url.pathname.startsWith(`/api/projects/${projectId}/assets/`) ||
        url.pathname.includes("/storage/v1/object/")
      ) {
        browserReadEvidence.push({
          kind: url.pathname.includes("/storage/v1/object/")
            ? "storage-object"
            : url.pathname.startsWith(`/api/projects/${projectId}/assets/`)
              ? "project-asset"
              : url.pathname.endsWith("/mockup/cleanup-session")
                ? "cleanup-session"
                : "mockup-workspace",
          scope: url.pathname.endsWith("/mockup/cleanup-session")
            ? `sign:${url.searchParams.get("signId") ?? "?"}/photo:${url.searchParams.get("photoVersionId") ?? "?"}`
            : undefined,
          error: request.failure()?.errorText ?? "REQUEST_FAILED",
        });
      }
    });
    const activeVersion = before.versions?.find(
      (version) => version.id === before.session?.activeCleanupVersionId,
    );
    const afterPath = activeVersion?.assetUrl
      ? new URL(activeVersion.assetUrl, baseUrl).pathname
      : null;
    const beforePath = before.session?.baselineAssetUrl
      ? new URL(before.session.baselineAssetUrl, baseUrl).pathname
      : null;
    page.on("response", (response) => {
      const request = response.request();
      const url = new URL(response.url());
      const redirectedFrom = request.redirectedFrom();
      const assetUrl = redirectedFrom ? new URL(redirectedFrom.url()) : url;
      if (
        request.method() === "GET" &&
        (request.resourceType() === "image" ||
          assetUrl.pathname.startsWith(`/api/projects/${projectId}/assets/`))
      ) {
        imageResponses.push(
          (async () => {
            let errorCode: string | null = null;
            if (response.status() >= 400) {
              try {
                const body = (await response.json()) as { code?: unknown };
                if (typeof body.code === "string") errorCode = body.code;
              } catch {
                errorCode = "NON_JSON_ASSET_ERROR";
              }
            }
            await response.finished().catch(() => undefined);
            const requestTiming = request.timing();
            const durationMs =
              requestTiming.responseEnd >= 0
                ? Math.round(requestTiming.responseEnd)
                : null;
            const asset =
              assetUrl.pathname === afterPath
                ? "after"
                : assetUrl.pathname === beforePath
                  ? "before"
                  : "other";
            return {
              asset,
              stage:
                response.status() >= 300 && response.status() < 400
                  ? "authorized-redirect"
                  : redirectedFrom
                    ? "storage-response"
                    : "asset-response",
              download: assetUrl.searchParams.get("download"),
              resourceType: request.resourceType(),
              status: response.status(),
              durationMs,
              cacheControl: response.headers()["cache-control"] ?? null,
              errorCode,
              sourceLabel: trackedAssetLabels.get(assetUrl.pathname) ?? null,
            };
          })(),
        );
      }
    });
    page.on("requestfailed", (request) => {
      const url = new URL(request.url());
      const redirectedFrom = request.redirectedFrom();
      const assetUrl = redirectedFrom ? new URL(redirectedFrom.url()) : url;
      if (
        request.method() === "GET" &&
        url.pathname.endsWith("/mockup/cleanup-session") &&
        url.searchParams.get("signId") === signId &&
        url.searchParams.get("photoVersionId") === photoVersionId
      ) {
        cleanupSessionRequestFailures.push(
          request.failure()?.errorText ?? "REQUEST_FAILED",
        );
      }
      const asset =
        assetUrl.pathname === afterPath
          ? "after"
          : assetUrl.pathname === beforePath
            ? "before"
            : null;
      if (asset)
        imageRequestFailures.push({
          asset,
          error: request.failure()?.errorText ?? "REQUEST_FAILED",
        });
    });
    page.on("response", (response) => {
      const request = response.request();
      const url = new URL(response.url());
      if (
        request.method() !== "GET" ||
        !url.pathname.endsWith("/mockup/cleanup-session") ||
        url.searchParams.get("signId") !== signId ||
        url.searchParams.get("photoVersionId") !== photoVersionId
      )
        return;
      cleanupSessionReadResponses.push(
        (async () => {
          const contentType = response.headers()["content-type"] ?? null;
          let code: string | null = null;
          if (contentType?.includes("application/json")) {
            try {
              const body = (await response.json()) as {
                error?: { code?: unknown };
                code?: unknown;
              };
              const candidate = body.error?.code ?? body.code;
              if (
                typeof candidate === "string" &&
                /^[A-Z][A-Z0-9_]{1,80}$/.test(candidate)
              )
                code = candidate;
            } catch {
              code = "INVALID_JSON";
            }
          } else if (contentType) {
            code = "NON_JSON_RESPONSE";
          }
          await response.finished().catch(() => undefined);
          return { status: response.status(), contentType, code };
        })(),
      );
    });
  }

  await page.goto(
    new URL(
      `/projects/${encodeURIComponent(projectId)}/mockups/new?signId=${encodeURIComponent(signId as string)}`,
      baseUrl,
    ).toString(),
    { waitUntil: "domcontentloaded", timeout: 60_000 },
  );
  const photoButton = page.getByRole("button", {
    name: `View ${sign?.name}, photo ${(photoIndex as number) + 1}`,
    exact: true,
  });
  await photoButton.click();
  await expect(photoButton).toHaveAttribute("aria-pressed", "true");
  if (action === "inspect-controls") {
    const cleanupButton = page.getByRole("button", {
      name: "Cleanup",
      exact: true,
    });
    await expect(cleanupButton).toBeEnabled();
    const optionsButton = page.getByRole("button", {
      name: "Cleanup options",
      exact: true,
    });
    await optionsButton.focus();
    await expect(optionsButton).toBeFocused();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Automatic Cleanup" });
    await expect(dialog).toBeVisible();
    const goal = dialog.getByRole("combobox", {
      name: "Automatic repair goal",
    });
    await expect(goal.locator("option")).toHaveText([
      "Remove remaining sign parts",
      "Repair the wall texture",
      "Repair the edge seam",
    ]);
    for (const value of ["REMOVE_RESIDUAL", "REPAIR_TEXTURE", "REPAIR_SEAM"]) {
      await goal.selectOption(value);
      await expect(goal).toHaveValue(value);
    }
    const correctionNote = dialog.getByRole("textbox", {
      name: "Correction note",
    });
    await correctionNote.fill("Keep this read-only verification unsent.");
    await expect(
      dialog.getByRole("button", {
        name: "Repair automatically",
        exact: true,
      }),
    ).toBeEnabled();
    expect(postRequests).toEqual([]);
    await testInfo.attach("sign5-cleanup-correction-controls.png", {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    });
    return;
  }
  if (action === "inspect-failure") {
    const failedJob = before.jobs?.find(
      (job) =>
        job.operation === "GENERATE" &&
        job.status === "FAILED" &&
        job.errorCode === "CLEANUP_PROVIDER_HTTP_PAYMENT_REQUIRED",
    );
    expect(
      failedJob,
      "Photo must contain the real terminal 402 job.",
    ).toBeTruthy();
    expect(before.session?.baselinePhotoVersionId).toBe(photoVersionId);
    expect(before.session?.activeCleanupVersionId).toBeNull();
    const originalAsset = sign?.photos[photoIndex as number]?.assetUrl;
    expect(originalAsset).toBeTruthy();
    const originalPath = new URL(originalAsset as string, baseUrl).pathname;
    const beforeImage = page.getByRole("img", {
      name: "Before cleanup",
      exact: true,
    });
    const afterImage = page.getByRole("img", {
      name: "After cleanup",
      exact: true,
    });
    for (const image of [beforeImage, afterImage]) {
      await expect(image).toBeVisible({ timeout: 45_000 });
      await expect
        .poll(
          async () => {
            const src = await image.getAttribute("src");
            if (!src) return false;
            const imagePath = new URL(src, baseUrl).pathname;
            const loaded = await image.evaluate(
              (element) =>
                element instanceof HTMLImageElement &&
                element.complete &&
                element.naturalWidth > 0,
            );
            return imagePath === originalPath && loaded;
          },
          { timeout: 45_000 },
        )
        .toBe(true);
    }
    await expect(
      page.getByRole("status", { name: "Cleanup progress" }),
    ).toHaveCount(0);
    await expect(
      page.getByText(
        "The image service could not process this request because API billing is unavailable. Check the billing project, then try again. Your photo is unchanged.",
        { exact: true },
      ),
    ).toHaveCount(0);
    await page.reload();
    await photoButton.click();
    await expect(photoButton).toHaveAttribute("aria-pressed", "true");
    for (const image of [beforeImage, afterImage]) {
      await expect(image).toBeVisible({ timeout: 45_000 });
      await expect
        .poll(
          async () => {
            const src = await image.getAttribute("src");
            if (!src) return false;
            const imagePath = new URL(src, baseUrl).pathname;
            const loaded = await image.evaluate(
              (element) =>
                element instanceof HTMLImageElement &&
                element.complete &&
                element.naturalWidth > 0,
            );
            return imagePath === originalPath && loaded;
          },
          { timeout: 45_000 },
        )
        .toBe(true);
    }
    await expect(
      page.getByText(
        "Cleanup could not finish. Your current photo is unchanged.",
        { exact: true },
      ),
    ).toHaveCount(0);
    await expect(
      page.getByRole("status", { name: "Cleanup progress" }),
    ).toHaveCount(0);
    expect(postRequests).toEqual([]);
    await testInfo.attach("real-cleanup-402-unchanged-photo.png", {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    });
    return;
  }
  if (action === "inspect-quality") {
    await expect(
      page.getByRole("status", { name: "Cleanup image loading" }),
    ).toHaveCount(0, { timeout: 45_000 });
    const activeVersionId = before.session?.activeCleanupVersionId;
    const activeVersion = before.versions?.find(
      (version) => version.id === activeVersionId,
    );
    expect(
      activeVersionId,
      "Photo must have a persisted Cleanup version.",
    ).toBeTruthy();
    const afterImage = page.getByRole("img", {
      name: "After cleanup",
      exact: true,
    });
    await expect(afterImage).toBeVisible();
    await expect
      .poll(
        () =>
          afterImage.evaluate(
            (image) =>
              image instanceof HTMLImageElement &&
              image.complete &&
              image.naturalWidth > 0,
          ),
        { timeout: 45_000 },
      )
      .toBe(true);
    const afterOnlyScreenshot = await page.screenshot({ fullPage: true });
    await writeFile(
      testInfo.outputPath("existing-saved-cleanup-after.png"),
      afterOnlyScreenshot,
    );
    const comparison = page.getByRole("slider", {
      name: "Before and after comparison",
      exact: true,
    });
    await comparison.fill("100");
    const beforeImage = page.getByRole("img", {
      name: "Before cleanup",
      exact: true,
    });
    await expect(beforeImage).toBeVisible();
    await expect
      .poll(
        () =>
          beforeImage.evaluate(
            (image) =>
              image instanceof HTMLImageElement &&
              image.complete &&
              image.naturalWidth > 0,
          ),
        { timeout: 45_000 },
      )
      .toBe(true);
    const beforeOnlyScreenshot = await page.screenshot({ fullPage: true });
    await writeFile(
      testInfo.outputPath("existing-saved-cleanup-before.png"),
      beforeOnlyScreenshot,
    );
    await comparison.fill("50");
    expect(postRequests).toEqual([]);
    const comparisonScreenshot = await page.screenshot({ fullPage: true });
    await writeFile(
      testInfo.outputPath("existing-saved-cleanup-comparison.png"),
      comparisonScreenshot,
    );
    await testInfo.attach("existing-saved-cleanup-comparison.png", {
      body: comparisonScreenshot,
      contentType: "image/png",
    });
    await testInfo.attach("existing-saved-cleanup-page.png", {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    });
    await assertTextureAndSeamQuality(
      before,
      activeVersionId as string,
      "existing-saved-cleanup",
    );
    await page.reload();
    await photoButton.click();
    await expect(photoButton).toHaveAttribute("aria-pressed", "true");
    const reloaded = await read();
    expect(reloaded.session?.activeCleanupVersionId).toBe(activeVersionId);
    const reloadedAfter = page.getByRole("img", {
      name: "After cleanup",
      exact: true,
    });
    const reloadedBefore = page.getByRole("img", {
      name: "Before cleanup",
      exact: true,
    });
    await expect(reloadedAfter).toHaveAttribute(
      "src",
      new RegExp(new URL(activeVersion?.assetUrl as string, baseUrl).pathname),
    );
    await expect(reloadedBefore).toHaveAttribute(
      "src",
      new RegExp(
        new URL(before.session?.baselineAssetUrl as string, baseUrl).pathname,
      ),
    );
    await expect(
      page.getByRole("slider", { name: "Before and after comparison" }),
    ).toHaveAttribute("aria-valuenow", "0");
    await expect(
      page.getByRole("status", { name: "Cleanup progress" }),
    ).toHaveCount(0);
    expect(postRequests).toEqual([]);
    return;
  }
  if (action === "inspect-persistence") {
    expect(signBId, "CLEANUP_E2E_SIGN_B_ID is required.").toBeTruthy();
    expect(photoBId, "CLEANUP_E2E_PHOTO_B_ID is required.").toBeTruthy();
    const activeVersionId = before.session?.activeCleanupVersionId;
    const activeVersion = before.versions?.find(
      (entry) => entry.id === activeVersionId,
    );
    expect(
      activeVersionId,
      "Photo A must already have one saved active Cleanup version.",
    ).toBeTruthy();
    expect(activeVersion?.assetUrl).toBeTruthy();
    expect(before.session?.baselineAssetUrl).toBeTruthy();
    expect(before.session?.baselinePhotoVersionId).toBe(photoVersionId);
    expect(activeVersion?.photoVersionId).toBe(photoVersionId);
    const activeJob = before.jobs?.find(
      (job) => job.id === activeVersion?.jobId,
    );
    expect(
      activeJob,
      "The active version must reference its saved job.",
    ).toBeTruthy();
    expect(activeJob?.status).toBe("SUCCEEDED");
    expect(activeJob?.cleanupVersionId).toBe(activeVersionId);
    expect(["GENERATE", "REFINE"]).toContain(activeJob?.operation);
    if (activeJob?.operation === "REFINE") {
      expect(activeJob.sourceCleanupVersionId).toBeTruthy();
      expect(activeJob.sourceCleanupVersionId).not.toBe(activeVersionId);
    }

    const signB = project.signs.find((entry) => entry.id === signBId);
    expect(signB, "Sign B must exist in the project workspace.").toBeTruthy();
    const photoBIndex = signB?.photos?.findIndex(
      (photo) => photo.id === photoBId,
    );
    expect(photoBIndex).toBeGreaterThanOrEqual(0);
    const photoB = signB?.photos?.[photoBIndex as number];
    expect(
      photoB,
      "Photo B must be present in the project workspace.",
    ).toBeTruthy();
    const photoBButton = page.getByRole("button", {
      name: `View ${signB?.name}, photo ${(photoBIndex as number) + 1}`,
      exact: true,
    });
    const expectImageSource = async (
      alt: "Before cleanup" | "After cleanup",
      assetUrl: string,
      requireLoaded = true,
    ) => {
      const image = page.getByRole("img", { name: alt, exact: true });
      try {
        await expect(image).toBeVisible({ timeout: 30_000 });
      } catch (failure) {
        throw new Error(
          `${alt} was not visible: ${failure instanceof Error ? failure.message : "IMAGE_NOT_VISIBLE"}; cleanupSessionReads=${JSON.stringify(await Promise.all(cleanupSessionReadResponses))}; cleanupSessionRequestFailures=${JSON.stringify(cleanupSessionRequestFailures)}`,
        );
      }
      await expect(image).toHaveAttribute(
        "src",
        new RegExp(new URL(assetUrl, baseUrl).pathname),
      );
      await expect(image).not.toHaveAttribute("src", /[?&]download=1(?:&|$)/);
      if (requireLoaded) {
        try {
          await expect
            .poll(
              () =>
                image.evaluate((element) =>
                  element instanceof HTMLImageElement && element.complete
                    ? element.naturalWidth
                    : 0,
                ),
              { timeout: 30_000, intervals: [250, 500, 1_000] },
            )
            .toBeGreaterThan(0);
        } catch (failure) {
          const expectedAsset = alt === "After cleanup" ? "after" : "before";
          const responses = (await Promise.all(imageResponses)).filter(
            (response) => response.asset === expectedAsset,
          );
          throw new Error(
            `${alt} failed to load: ${failure instanceof Error ? failure.message : "IMAGE_LOAD_TIMEOUT"}; responses=${JSON.stringify(responses)}; requestFailures=${JSON.stringify(imageRequestFailures)}`,
          );
        }
      }
      return image.evaluate(async (element) => {
        if (element instanceof HTMLImageElement) await element.decode();
        return Math.round(performance.now());
      });
    };
    const savedAfterPath = new URL(activeVersion?.assetUrl as string, baseUrl)
      .pathname;
    const savedBeforePath = new URL(
      before.session?.baselineAssetUrl as string,
      baseUrl,
    ).pathname;
    const captureImageTimings = async (phase: string) => {
      const paths = {
        after: savedAfterPath,
        before: savedBeforePath,
      };
      const timings = await page.evaluate((assetPaths) => {
        const entriesFor = (predicate: (url: URL) => boolean) =>
          performance
            .getEntriesByType("resource")
            .filter((entry) => {
              const url = new URL(entry.name);
              return predicate(url);
            })
            .map((entry) => ({
              startTimeMs: Math.round(entry.startTime),
              durationMs: Math.round(entry.duration),
              transferSizeBytes: (entry as PerformanceResourceTiming)
                .transferSize,
              encodedBodySizeBytes: (entry as PerformanceResourceTiming)
                .encodedBodySize,
              decodedBodySizeBytes: (entry as PerformanceResourceTiming)
                .decodedBodySize,
            }));
        return {
          after: entriesFor(
            (url) =>
              url.pathname === assetPaths.after &&
              url.searchParams.get("download") !== "1",
          ),
          beforeRoute: entriesFor(
            (url) =>
              url.pathname === assetPaths.before &&
              url.searchParams.get("download") !== "1",
          ),
          beforeStorage: entriesFor(
            (url) =>
              url.pathname.includes("/storage/v1/object/") &&
              url.pathname.endsWith(assetPaths.before.split("/").at(-1) ?? ""),
          ),
        };
      }, paths);
      return { phase, ...timings };
    };
    const observedImageTimings: Array<
      Awaited<ReturnType<typeof captureImageTimings>>
    > = [];

    await expect
      .poll(
        async () => {
          const capturedResponses = await Promise.all(imageResponses);
          return {
            target: capturedResponses.find(
              (response) =>
                response.asset === "after" &&
                response.stage === "authorized-redirect",
            ),
            capturedResponses,
          };
        },
        {
          timeout: 30_000,
          intervals: [250, 500, 1_000],
        },
      )
      .toMatchObject({
        target: { asset: "after", stage: "authorized-redirect" },
      });
    const afterImageResponse = (await Promise.all(imageResponses)).find(
      (response) =>
        response.asset === "after" && response.stage === "authorized-redirect",
    );
    expect(
      [200, 307].includes(afterImageResponse?.status ?? 0),
      `Saved After image request missing or failed: ${JSON.stringify({
        afterPath: savedAfterPath,
        capturedResponses: await Promise.all(imageResponses),
      })}`,
    ).toBe(true);
    const photoAAfterNavigationMs = await expectImageSource(
      "After cleanup",
      activeVersion?.assetUrl as string,
    );
    observedImageTimings.push(await captureImageTimings("initial-after"));
    await expectImageSource(
      "Before cleanup",
      before.session?.baselineAssetUrl as string,
      false,
    );
    const comparison = page.getByRole("slider", {
      name: "Before and after comparison",
      exact: true,
    });
    await expect(comparison).toHaveValue("0");
    await comparison.fill("100");
    const photoABeforeNavigationMs = await expectImageSource(
      "Before cleanup",
      before.session?.baselineAssetUrl as string,
    );
    observedImageTimings.push(await captureImageTimings("initial-before"));
    await comparison.fill("0");
    const photoBSwitchStartAt = await page.evaluate(() =>
      Math.round(performance.now()),
    );
    await photoBButton.click();
    await expect(photoBButton).toHaveAttribute("aria-pressed", "true");
    const photoBSessionUrl = new URL(
      `/api/projects/${encodeURIComponent(projectId)}/mockup/cleanup-session`,
      baseUrl,
    );
    photoBSessionUrl.searchParams.set("signId", signBId as string);
    photoBSessionUrl.searchParams.set("photoVersionId", photoBId as string);
    const photoBSessionResponse = await page.request.get(
      photoBSessionUrl.toString(),
    );
    expect(photoBSessionResponse.ok()).toBe(true);
    const photoBSession = (
      (await photoBSessionResponse.json()) as { workspace?: CleanupWorkspace }
    ).workspace as CleanupWorkspace;
    const photoBActiveVersion = photoBSession.versions?.find(
      (version) => version.id === photoBSession.session?.activeCleanupVersionId,
    );
    try {
      await expect(
        page.getByRole("status", { name: "Cleanup image loading" }),
      ).toHaveCount(0, { timeout: 15_000 });
    } catch (failure) {
      const imageState = await page.locator("img").evaluateAll((images) =>
        images.map((image) => ({
          alt: image.getAttribute("alt"),
          pathname: (() => {
            try {
              return new URL(image.currentSrc || image.src).pathname.replace(
                /\/assets\/[^/]+/,
                "/assets/:hash",
              );
            } catch {
              return "INVALID_URL";
            }
          })(),
          complete: image instanceof HTMLImageElement && image.complete,
          naturalWidth:
            image instanceof HTMLImageElement ? image.naturalWidth : 0,
        })),
      );
      throw new Error(
        `Photo B stayed in Loading latest image: ${failure instanceof Error ? failure.message : "IMAGE_LOADING_TIMEOUT"}; browserReadEvidence=${JSON.stringify(browserReadEvidence)}; imageState=${JSON.stringify(imageState)}; capturedAssetResponses=${JSON.stringify((await Promise.all(imageResponses)).map(({ asset, stage, status, durationMs, errorCode }) => ({ asset, stage, status, durationMs, errorCode })))}`,
      );
    }
    let photoBNavigationMs: number;
    if (photoBActiveVersion?.assetUrl) {
      photoBNavigationMs = await expectImageSource(
        "After cleanup",
        photoBActiveVersion.assetUrl,
      );
    } else {
      const photoBImage = page.getByRole("img", {
        name: `Site photo for ${signB?.name}`,
        exact: true,
      });
      await expect(photoBImage).toBeVisible();
      await expect
        .poll(
          () =>
            photoBImage.evaluate((element) =>
              element instanceof HTMLImageElement && element.complete
                ? element.naturalWidth
                : 0,
            ),
          { timeout: 30_000, intervals: [250, 500, 1_000] },
        )
        .toBeGreaterThan(0);
      photoBNavigationMs = await photoBImage.evaluate(async (image) => {
        if (image instanceof HTMLImageElement) await image.decode();
        return Math.round(performance.now());
      });
    }
    const photoBSwitchMs = photoBNavigationMs - photoBSwitchStartAt;
    const photoAAfterSwitchStartAt = await page.evaluate(() =>
      Math.round(performance.now()),
    );
    await photoButton.click();
    await expect(photoButton).toHaveAttribute("aria-pressed", "true");
    expect((await read()).session?.activeCleanupVersionId).toBe(
      activeVersionId,
    );
    const photoAAfterSwitchNavigationMs = await expectImageSource(
      "After cleanup",
      activeVersion?.assetUrl as string,
    );
    const photoAAfterSwitchMs =
      photoAAfterSwitchNavigationMs - photoAAfterSwitchStartAt;
    await expectImageSource(
      "Before cleanup",
      before.session?.baselineAssetUrl as string,
    );
    observedImageTimings.push(await captureImageTimings("after-photo-switch"));

    await page.reload();
    const photoAAfterReloadStartAt = await page.evaluate(() =>
      Math.round(performance.now()),
    );
    await photoButton.click();
    await expect(photoButton).toHaveAttribute("aria-pressed", "true");
    expect((await read()).session?.activeCleanupVersionId).toBe(
      activeVersionId,
    );
    const photoAAfterReloadNavigationMs = await expectImageSource(
      "After cleanup",
      activeVersion?.assetUrl as string,
    );
    const photoAAfterReloadMs =
      photoAAfterReloadNavigationMs - photoAAfterReloadStartAt;
    await expectImageSource(
      "Before cleanup",
      before.session?.baselineAssetUrl as string,
    );
    observedImageTimings.push(await captureImageTimings("after-reload"));
    expect(postRequests).toEqual([]);
    const imageResponseReport = (await Promise.all(imageResponses)).map(
      (response) => ({
        asset: response.asset,
        stage: response.stage,
        download: response.download,
        resourceType: response.resourceType,
        status: response.status,
        durationMs: response.durationMs,
        cacheControl: response.cacheControl,
        errorCode: response.errorCode,
        sourceLabel: response.sourceLabel,
      }),
    );
    const imageReadReport = {
      navigationToImageDecodeMs: {
        photoAAfter: photoAAfterNavigationMs,
        photoABefore: photoABeforeNavigationMs,
        photoBSwitch: photoBNavigationMs,
        switchAToB: photoBSwitchMs,
        photoAAfterSwitch: photoAAfterSwitchNavigationMs,
        switchBToA: photoAAfterSwitchMs,
        photoAAfterReload: photoAAfterReloadNavigationMs,
        reloadToPhotoA: photoAAfterReloadMs,
      },
      timings: observedImageTimings,
      apiReadEvidence: browserReadEvidence,
      imageResponses: imageResponseReport,
    };
    console.log(
      `CLEANUP_IMAGE_READ_METRICS ${JSON.stringify(imageReadReport)}`,
    );
    await testInfo.attach("cleanup-image-read-performance.json", {
      body: JSON.stringify(imageReadReport, null, 2),
      contentType: "application/json",
    });
    await testInfo.attach("cleanup-persistence-after-switch-reload.png", {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    });
    return;
  }
  if (action === "inspect") {
    const historicalFailure = page.getByText(
      "Cleanup could not finish. Your current photo is unchanged.",
      { exact: true },
    );
    await expect(historicalFailure).toHaveCount(0);
    await expect(
      page.getByRole("status", { name: "Cleanup progress" }),
    ).toHaveCount(0);
    await page.reload();
    await photoButton.click();
    await expect(photoButton).toHaveAttribute("aria-pressed", "true");
    await expect(historicalFailure).toHaveCount(0);
    await testInfo.attach("cleanup-historical-failure-hidden.png", {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    });
    return;
  }
  if (action === "refine-existing") {
    const sourceVersionId = before.session?.activeCleanupVersionId;
    const sourceVersion = before.versions?.find(
      (entry) => entry.id === sourceVersionId,
    );
    expect(
      sourceVersionId,
      "Photo must have a saved Cleanup version.",
    ).toBeTruthy();
    expect(sourceVersion?.assetUrl).toBeTruthy();
    const correctionText =
      "Remove any remaining sign material and light spill. Match the exposed wall's existing color, exposure, contrast, and natural texture continuously, with no visible retouching boundary.";
    const correctionRequest = page.waitForRequest((request) => {
      if (
        request.method() !== "POST" ||
        !request.url().includes("/mockup/cleanup-session")
      )
        return false;
      try {
        const body = request.postDataJSON() as {
          operation?: unknown;
          payload?: Record<string, unknown>;
        };
        return (
          body.operation === "REFINE" &&
          body.payload?.cleanupVersionId === sourceVersionId &&
          body.payload?.correctionGoal === "REPAIR_TEXTURE" &&
          body.payload?.correctionText === correctionText
        );
      } catch {
        return false;
      }
    });
    await page
      .getByRole("button", { name: "Cleanup options", exact: true })
      .click();
    const options = page.getByRole("dialog", { name: "Automatic Cleanup" });
    await expect(options).toBeVisible();
    await options
      .getByRole("combobox", { name: "Automatic repair goal" })
      .selectOption("REPAIR_TEXTURE");
    await options.locator("#automatic-cleanup-note").fill(correctionText);
    await options
      .getByRole("button", { name: "Repair automatically", exact: true })
      .click();
    const request = await correctionRequest;
    const requestBody = request.postDataJSON() as {
      payload: Record<string, unknown>;
    };
    expect(requestBody.payload).toMatchObject({
      photoVersionId,
      sessionId: before.session?.id,
      cleanupVersionId: sourceVersionId,
      correctionGoal: "REPAIR_TEXTURE",
      correctionText,
    });

    let latest: CleanupWorkspace | null = null;
    let refineJobId: string | null = null;
    let outcome = "";
    await expect
      .poll(
        async () => {
          const workspace = await read();
          const job = workspace.jobs?.find(
            (entry) => entry.id && !previousJobIds.has(entry.id),
          );
          if (!job) return "WAITING_FOR_JOB";
          refineJobId = job.id as string;
          if (["QUEUED", "RUNNING"].includes(job.status ?? ""))
            return job.status;
          latest = workspace;
          outcome = `${job.status}:${job.errorCode ?? ""}`;
          return outcome;
        },
        { timeout: 5 * 60_000, intervals: [1_000, 2_000, 5_000] },
      )
      .toMatch(/^(?:SUCCEEDED|FAILED|REJECTED|CANCELLED|STALE|MANUAL_REVIEW):/);
    expect(outcome).toMatch(/^SUCCEEDED:/);
    const completed = latest as CleanupWorkspace | null;
    const job = completed?.jobs?.find((entry) => entry.id === refineJobId);
    expect(job?.operation).toBe("REFINE");
    expect(job?.sourceCleanupVersionId).toBe(sourceVersionId);
    expect(job?.cleanupVersionId).toBeTruthy();
    expect(job?.cleanupVersionId).not.toBe(sourceVersionId);
    expect(completed?.session?.activeCleanupVersionId).toBe(
      job?.cleanupVersionId,
    );
    const refinedVersion = completed?.versions?.find(
      (entry) => entry.id === job?.cleanupVersionId,
    );
    expect(refinedVersion?.assetUrl).toBeTruthy();
    const resultResponse = await page.request.get(
      new URL(refinedVersion?.assetUrl as string, baseUrl).toString(),
    );
    expect(resultResponse.ok()).toBe(true);
    await assertTextureAndSeamQuality(
      completed as CleanupWorkspace,
      job?.cleanupVersionId as string,
      "cleanup-sign5-refined",
    );

    await page.reload();
    await photoButton.click();
    await expect(photoButton).toHaveAttribute("aria-pressed", "true");
    const reloaded = await read();
    expect(reloaded.session?.activeCleanupVersionId).toBe(
      job?.cleanupVersionId,
    );
    await expect(
      page.getByRole("img", { name: "After cleanup", exact: true }),
    ).toHaveAttribute(
      "src",
      new RegExp(new URL(refinedVersion?.assetUrl as string, baseUrl).pathname),
    );
    await expect(
      page.getByRole("img", { name: "Before cleanup", exact: true }),
    ).toHaveAttribute(
      "src",
      new RegExp(
        new URL(before.session?.baselineAssetUrl as string, baseUrl).pathname,
      ),
    );
    await expect(
      page.getByRole("status", { name: "Cleanup progress" }),
    ).toHaveCount(0);
    expect(postRequests).toHaveLength(1);
    await testInfo.attach("cleanup-sign5-refined-result.png", {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    });
    return;
  }
  const cleanupButton = page.getByRole("button", {
    name: "Cleanup",
    exact: true,
  });
  await expect(cleanupButton).toBeEnabled({ timeout: 30_000 });
  await cleanupButton.click();
  await expect(
    page.getByRole("status", { name: "Cleanup progress" }),
  ).toBeVisible();

  let terminal: CleanupWorkspace | null = null;
  let newJobId: string | null = null;
  let terminalOutcome = "";
  await expect
    .poll(
      async () => {
        const workspace = await read();
        const job = workspace.jobs?.find(
          (entry) => entry.id && !previousJobIds.has(entry.id),
        );
        if (!job) return "WAITING_FOR_JOB";
        newJobId = job.id as string;
        if (!["QUEUED", "RUNNING"].includes(job.status ?? "")) {
          terminal = workspace;
          terminalOutcome = `${job.status}:${job.errorCode ?? ""}`;
          return terminalOutcome;
        }
        return job.status;
      },
      { timeout: 5 * 60_000, intervals: [1_000, 2_000, 5_000] },
    )
    .toMatch(/^(?:SUCCEEDED|FAILED|REJECTED|CANCELLED|STALE|MANUAL_REVIEW):/);
  expect(terminalOutcome).toMatch(/^SUCCEEDED:/);

  const workspace = terminal as CleanupWorkspace | null;
  const job = workspace?.jobs?.find((entry) => entry.id === newJobId);
  expect(job?.cleanupVersionId).toBeTruthy();
  expect(workspace?.session?.activeCleanupVersionId).toBe(
    job?.cleanupVersionId,
  );
  const version = workspace?.versions?.find(
    (entry) => entry.id === job?.cleanupVersionId,
  );
  expect(version?.assetUrl).toBeTruthy();
  const result = await page.request.get(
    new URL(version?.assetUrl as string, baseUrl).toString(),
  );
  expect(result.ok()).toBe(true);
  await assertTextureAndSeamQuality(
    workspace as CleanupWorkspace,
    job?.cleanupVersionId as string,
    "cleanup-saved-result",
  );

  await page.reload();
  await photoButton.click();
  await expect(photoButton).toHaveAttribute("aria-pressed", "true");
  const after = page.getByRole("img", { name: "After cleanup", exact: true });
  await expect(after).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(() =>
      after.evaluate(
        (image) =>
          image instanceof HTMLImageElement &&
          image.complete &&
          image.naturalWidth > 0,
      ),
    )
    .toBe(true);
  await testInfo.attach("cleanup-saved-result.png", {
    body: await page.screenshot({ fullPage: true }),
    contentType: "image/png",
  });

  if (action !== "run-and-refine") return;

  const firstVersionId = job?.cleanupVersionId as string;
  const firstAssetUrl = version?.assetUrl as string;
  const baselineAssetUrl = workspace?.session?.baselineAssetUrl;
  expect(baselineAssetUrl).toBeTruthy();
  const beforeRefineJobIds = new Set(workspace?.jobs?.map((entry) => entry.id));
  const correctionText =
    "Remove any remaining sign shadow and blend the wall texture.";
  const correctionRequest = page.waitForRequest((request) => {
    if (
      request.method() !== "POST" ||
      !request.url().includes("/mockup/cleanup-session")
    )
      return false;
    try {
      const body = request.postDataJSON() as {
        operation?: unknown;
        payload?: Record<string, unknown>;
      };
      return (
        body.operation === "REFINE" &&
        body.payload?.correctionGoal === "REPAIR_TEXTURE" &&
        body.payload?.correctionText === correctionText
      );
    } catch {
      return false;
    }
  });
  await page
    .getByRole("button", { name: "Cleanup options", exact: true })
    .click();
  const options = page.getByRole("dialog", { name: "Automatic Cleanup" });
  await expect(options).toBeVisible();
  await options
    .getByRole("combobox", { name: "Automatic repair goal" })
    .selectOption("REPAIR_TEXTURE");
  await options.locator("#automatic-cleanup-note").fill(correctionText);
  await options
    .getByRole("button", { name: "Repair automatically", exact: true })
    .click();
  const refineRequest = await correctionRequest;
  const refineBody = refineRequest.postDataJSON() as {
    payload: Record<string, unknown>;
  };
  expect(refineBody.payload).toMatchObject({
    photoVersionId,
    sessionId: workspace?.session?.id,
    cleanupVersionId: firstVersionId,
    correctionGoal: "REPAIR_TEXTURE",
    correctionText,
  });

  let refinedWorkspace: CleanupWorkspace | null = null;
  let refinedJobId: string | null = null;
  let refinedOutcome = "";
  await expect
    .poll(
      async () => {
        const latest = await read();
        const refineJob = latest.jobs?.find(
          (entry) => entry.id && !beforeRefineJobIds.has(entry.id),
        );
        if (!refineJob) return "WAITING_FOR_JOB";
        refinedJobId = refineJob.id as string;
        if (["QUEUED", "RUNNING"].includes(refineJob.status ?? ""))
          return refineJob.status;
        refinedWorkspace = latest;
        refinedOutcome = `${refineJob.status}:${refineJob.errorCode ?? ""}`;
        return refinedOutcome;
      },
      { timeout: 5 * 60_000, intervals: [1_000, 2_000, 5_000] },
    )
    .toMatch(/^(?:SUCCEEDED|FAILED|REJECTED|CANCELLED|STALE|MANUAL_REVIEW):/);
  expect(refinedOutcome).toMatch(/^SUCCEEDED:/);
  const latest = refinedWorkspace as CleanupWorkspace | null;
  const refineJob = latest?.jobs?.find((entry) => entry.id === refinedJobId);
  expect(refineJob?.operation).toBe("REFINE");
  expect(refineJob?.sourceCleanupVersionId).toBe(firstVersionId);
  expect(refineJob?.cleanupVersionId).toBeTruthy();
  expect(refineJob?.cleanupVersionId).not.toBe(firstVersionId);
  expect(latest?.session?.activeCleanupVersionId).toBe(
    refineJob?.cleanupVersionId,
  );
  const refinedVersion = latest?.versions?.find(
    (entry) => entry.id === refineJob?.cleanupVersionId,
  );
  expect(refinedVersion?.assetUrl).toBeTruthy();
  expect(refinedVersion?.assetUrl).not.toBe(firstAssetUrl);
  await assertTextureAndSeamQuality(
    latest as CleanupWorkspace,
    refineJob?.cleanupVersionId as string,
    "cleanup-refined-saved-result",
  );

  await page.reload();
  await photoButton.click();
  await expect(photoButton).toHaveAttribute("aria-pressed", "true");
  const reloaded = await read();
  expect(reloaded.session?.activeCleanupVersionId).toBe(
    refineJob?.cleanupVersionId,
  );
  const beforeImage = page.getByRole("img", {
    name: "Before cleanup",
    exact: true,
  });
  const latestAfter = page.getByRole("img", {
    name: "After cleanup",
    exact: true,
  });
  await expect(beforeImage).toHaveAttribute(
    "src",
    new RegExp(new URL(baselineAssetUrl as string, baseUrl).pathname),
  );
  await expect(latestAfter).toHaveAttribute(
    "src",
    new RegExp(new URL(refinedVersion?.assetUrl as string, baseUrl).pathname),
  );
  await expect(
    page.getByRole("status", { name: "Cleanup progress" }),
  ).toHaveCount(0);
  await testInfo.attach("cleanup-refined-saved-result.png", {
    body: await page.screenshot({ fullPage: true }),
    contentType: "image/png",
  });
});
