import { createRequire } from "node:module";

import { expect, test } from "playwright/test";

import { mockupWorkspaceFromApi } from "../../apps/web/src/lib/projects/mockup-read-model";
import {
  eraseQualityAccepted,
  eraseQualityLimits,
  maskMarginPx,
  scoreErase,
} from "../../apps/web/src/lib/projects/cleanup-v2-core/pixels";
import {
  assessDirectCleanupBlend,
  inferDirectCleanupRegion,
} from "../../apps/web/src/lib/projects/cleanup-v2-core/direct-quality";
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

const explicitlyAuthorized =
  process.env.RUN_CLEANUP_E2E === "I_AM_THE_PRODUCT_OWNER";
const projectId = process.env.CLEANUP_E2E_PROJECT_ID ?? "11";
const requestedSignId = process.env.CLEANUP_E2E_SIGN_ID;
const requestedPhotoAId = process.env.CLEANUP_E2E_PHOTO_A_ID;
const requestedPhotoBId = process.env.CLEANUP_E2E_PHOTO_B_ID;
const savedAuthState = process.env.CLEANUP_E2E_STORAGE_STATE;

if (savedAuthState) test.use({ storageState: savedAuthState });

type CleanupApiWorkspace = {
  projectId?: string;
  signId?: string;
  photoVersionId?: string;
  session?: {
    revision?: number;
    status?: string;
    baselinePhotoVersionId?: string;
    baselineContentHash?: string;
    baselineAssetUrl?: string;
    activeCleanupVersionId?: string | null;
  } | null;
  jobs?: Array<{
    id?: string;
    operation?: string;
    status?: string;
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

test.describe("Cleanup real authenticated journeys", () => {
  test.skip(
    !explicitlyAuthorized,
    "Run with RUN_CLEANUP_E2E=I_AM_THE_PRODUCT_OWNER to save real Cleanup versions and call Gemini.",
  );

  test("persists cleanup across photo switching and reload, then refines the latest image over the original baseline", async ({
    page,
  }, testInfo) => {
    test.setTimeout(20 * 60_000);
    const projectUrl = new URL(
      `/projects/${encodeURIComponent(projectId)}/mockups/new`,
      baseUrl,
    ).toString();
    const projectPath = new URL(projectUrl).pathname;
    const appOrigin = new URL(baseUrl).origin;
    const signInPath = (url: URL) =>
      /^\/(?:login|sign-in)(?:\/|$)/.test(url.pathname);

    await page.goto(projectUrl);
    const accessRequired = page.getByRole("heading", {
      name: "Project access required",
      exact: true,
    });
    const photoButtons = page.locator('button[aria-label^="View "]');
    await expect
      .poll(
        async () =>
          signInPath(new URL(page.url())) ||
          (await accessRequired.count()) > 0 ||
          (await photoButtons.count()) > 0,
        { timeout: 30_000 },
      )
      .toBe(true);
    const signInLink = page.getByRole("link", { name: "Sign in", exact: true });
    if ((await signInLink.count()) > 0 || signInPath(new URL(page.url()))) {
      console.log(
        "Sign in in the opened Playwright browser to continue. Do not share your password or verification code.",
      );
      const loginUrl = new URL("/login", baseUrl);
      loginUrl.searchParams.set("next", projectUrl);
      await page.goto(loginUrl.toString());
      await page.waitForURL(
        (url) => url.origin === appOrigin && url.pathname === projectPath,
        {
          timeout: 2 * 60_000,
        },
      );
    }
    await page.goto(projectUrl);
    await expect(page).not.toHaveURL(/\/(?:login|sign-in)(?:\?|$)/);

    const projectApiUrl = new URL(
      `/api/projects/${encodeURIComponent(projectId)}/mockup`,
      baseUrl,
    ).toString();
    console.log(`Checking signed-in access to Project ${projectId}.`);
    let projectResponse: Awaited<ReturnType<typeof page.request.get>> | null =
      null;
    await expect
      .poll(
        async () => {
          projectResponse = await page.request.get(projectApiUrl);
          const status = projectResponse.status();
          if (status >= 500)
            throw new Error(`Mockup read model failed with HTTP ${status}.`);
          return projectResponse.ok();
        },
        {
          timeout: 2 * 60_000,
          intervals: [1_000, 2_000, 5_000],
          message: `Sign in to the Playwright browser and open Project ${projectId}; its API must return HTTP 200.`,
        },
      )
      .toBe(true);
    expect(
      projectResponse?.ok(),
      "The authenticated mockup read model must be available.",
    ).toBeTruthy();
    const projectBody = (await projectResponse!.json()) as {
      workspace?: unknown;
    };
    const projectWorkspace = mockupWorkspaceFromApi(projectBody.workspace);
    const sign = projectWorkspace.signs.find((entry) => {
      if (requestedSignId && entry.id !== requestedSignId) return false;
      const readablePhotos = entry.photos?.filter(
        (photo) => photo.id && photo.assetUrl,
      );
      return (
        (readablePhotos?.length ?? 0) >= 2 &&
        (!requestedPhotoAId ||
          readablePhotos?.some((photo) => photo.id === requestedPhotoAId)) &&
        (!requestedPhotoBId ||
          readablePhotos?.some((photo) => photo.id === requestedPhotoBId))
      );
    });
    expect(
      sign,
      "The same sign must contain two readable Survey photos for A → B → A Cleanup verification.",
    ).toBeTruthy();
    const eligiblePhotos = sign?.photos?.filter(
      (photo) => photo.id && photo.assetUrl,
    );
    expect(eligiblePhotos?.length).toBeGreaterThanOrEqual(2);
    const photoAId = (requestedPhotoAId ?? eligiblePhotos?.[0]?.id) as string;
    const otherPhoto = eligiblePhotos?.find(
      (photo) =>
        photo.id !== photoAId &&
        (!requestedPhotoBId || photo.id === requestedPhotoBId),
    );
    expect(
      otherPhoto,
      "Photo B must be a second readable photo under the same sign as Photo A.",
    ).toBeTruthy();
    const photoBId = otherPhoto?.id as string;
    expect(photoAId).not.toBe(photoBId);
    const photoAIndex = sign?.photos?.findIndex(
      (photo) => photo.id === photoAId,
    ) as number;
    const photoBIndex = sign?.photos?.findIndex(
      (photo) => photo.id === photoBId,
    ) as number;

    const photoButton = (signName: string, index: number) =>
      page.getByRole("button", {
        name: `View ${signName}, photo ${index + 1}`,
        exact: true,
      });
    const selectPhoto = async (signName: string, index: number) => {
      const button = photoButton(signName, index);
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
    };
    const cleanupRead = async (signId: string, photoVersionId: string) => {
      const url = new URL(
        `/api/projects/${encodeURIComponent(projectId)}/mockup/cleanup-session`,
        baseUrl,
      );
      url.searchParams.set("signId", signId);
      url.searchParams.set("photoVersionId", photoVersionId);
      const response = await page.request.get(url.toString());
      expect(
        response.ok(),
        `Cleanup read model for photo ${photoVersionId} must be available.`,
      ).toBeTruthy();
      const body = (await response.json()) as {
        workspace?: CleanupApiWorkspace;
      };
      expect(body.workspace?.projectId).toBe(projectId);
      expect(body.workspace?.signId).toBe(signId);
      expect(body.workspace?.photoVersionId).toBe(photoVersionId);
      return body.workspace as CleanupApiWorkspace;
    };
    const assertTextureAndSeamQuality = async (
      workspace: CleanupApiWorkspace,
      cleanupVersionId: string,
      artifactLabel: string,
    ) => {
      const version = workspace.versions?.find(
        (entry) => entry.id === cleanupVersionId,
      );
      expect(
        version,
        `${artifactLabel} must expose its persisted version.`,
      ).toBeTruthy();
      expect(version?.widthPixels).toBeGreaterThan(0);
      expect(version?.heightPixels).toBeGreaterThan(0);
      expect(workspace.session?.baselineAssetUrl).toBeTruthy();
      expect(version?.assetUrl).toBeTruthy();

      const [baselineResponse, resultResponse] = await Promise.all([
        page.request.get(
          new URL(
            workspace.session?.baselineAssetUrl as string,
            baseUrl,
          ).toString(),
        ),
        page.request.get(
          new URL(version?.assetUrl as string, baseUrl).toString(),
        ),
      ]);
      expect(
        baselineResponse.ok(),
        `${artifactLabel} baseline image must be readable.`,
      ).toBeTruthy();
      expect(
        resultResponse.ok(),
        `${artifactLabel} result image must be readable.`,
      ).toBeTruthy();
      const [baseline, result] = await Promise.all([
        sharp(await baselineResponse.body())
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true }),
        sharp(await resultResponse.body())
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true }),
      ]);
      const width = version?.widthPixels as number;
      const height = version?.heightPixels as number;
      expect(baseline.info).toMatchObject({ width, height, channels: 4 });
      expect(result.info).toMatchObject({ width, height, channels: 4 });
      const storedPolygons = version?.removeMask ?? [];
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
        `${artifactLabel} must contain one localized image edit that can be measured for texture and seam continuity.`,
      ).toBeTruthy();
      const polygons =
        storedPolygons.length > 0
          ? storedPolygons
          : (inferredRegion?.polygons as ReadonlyArray<
              ReadonlyArray<Readonly<{ x: number; y: number }>>
            >);
      // Legacy masked versions store the original sign polygon and grow it at
      // compositing time. Direct full-frame versions have no mask; their
      // inferred rectangle already encloses the changed pixels, so score its
      // actual boundary without shifting the samples farther out.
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
      const accepted =
        legacyBoundaryAccepted && (directBlend?.accepted ?? true);
      await testInfo.attach(`${artifactLabel}-texture-seam-quality.json`, {
        body: JSON.stringify(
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
        ),
        contentType: "application/json",
      });
      expect(
        accepted,
        `${artifactLabel} has a visible seam, color step, outside edit, or texture mismatch: ${JSON.stringify({ resultScore, limits, directBlend })}`,
      ).toBe(true);
    };
    const selectedImageUrl = async (
      alt: "Before cleanup" | "After cleanup",
    ) => {
      const image = page.getByRole("img", { name: alt, exact: true });
      await expect(image).toBeVisible();
      await expect
        .poll(() =>
          image.evaluate(
            (element) =>
              element instanceof HTMLImageElement &&
              element.complete &&
              element.naturalWidth > 0,
          ),
        )
        .toBe(true);
      const src = await image.getAttribute("src");
      expect(src, `${alt} image must have a persisted asset URL.`).toBeTruthy();
      return new URL(src as string, baseUrl).pathname;
    };
    const assetPath = (assetUrl: string) => new URL(assetUrl, baseUrl).pathname;
    const waitForActiveVersion = async (
      photoVersionId: string,
      previousVersionId: string | null | undefined,
      expectedOperation: "GENERATE" | "REFINE" = "GENERATE",
    ) => {
      let latest: CleanupApiWorkspace | null = null;
      await expect
        .poll(
          async () => {
            latest = await cleanupRead(sign?.id as string, photoVersionId);
            const activeId = latest.session?.activeCleanupVersionId;
            return activeId && activeId !== previousVersionId ? activeId : null;
          },
          { timeout: 300_000, intervals: [1_000, 2_000, 5_000] },
        )
        .toBeTruthy();
      const workspace = latest as CleanupApiWorkspace;
      const activeId = workspace.session?.activeCleanupVersionId;
      expect(activeId).toBeTruthy();
      const activeVersion = workspace.versions?.find(
        (version) => version.id === activeId,
      );
      expect(activeVersion?.photoVersionId).toBe(photoVersionId);
      expect(activeVersion?.contentHash).toBeTruthy();
      expect(activeVersion?.contentHash).not.toBe(
        workspace.session?.baselineContentHash,
      );
      expect(workspace.session?.baselinePhotoVersionId).toBe(photoVersionId);
      expect(activeVersion?.assetUrl).toBeTruthy();
      const completedJob = workspace.jobs?.find(
        (job) => job.id === activeVersion?.jobId,
      );
      expect(completedJob?.operation).toBe(expectedOperation);
      expect(completedJob?.status).toBe("SUCCEEDED");
      return {
        workspace,
        activeId: activeId as string,
        assetUrl: activeVersion?.assetUrl as string,
        completedJob,
      };
    };

    await page.goto(
      new URL(
        `/projects/${encodeURIComponent(projectId)}/mockups/new?signId=${encodeURIComponent(sign?.id as string)}`,
        baseUrl,
      ).toString(),
    );
    await expect(page).not.toHaveURL(/\/(?:login|sign-in)(?:\?|$)/);
    await expect(
      page.getByRole("group", { name: "Project site photos" }),
    ).toBeVisible();
    await selectPhoto(sign?.name as string, photoAIndex);
    await expect(
      page.getByRole("region", { name: `Photo for ${sign?.name}` }),
    ).toBeVisible();
    const initialA = await cleanupRead(sign?.id as string, photoAId);
    const activeInitialJob = initialA.jobs?.find(
      (job) => job.status === "QUEUED" || job.status === "RUNNING",
    );
    expect(
      activeInitialJob,
      activeInitialJob
        ? `Photo ${photoAId} is occupied by Cleanup job ${activeInitialJob.id} (${activeInitialJob.operation}/${activeInitialJob.status}); resolve it before a paid run.`
        : undefined,
    ).toBeUndefined();
    const originalBaselineUrl =
      initialA.session?.baselineAssetUrl ??
      sign?.photos?.find((photo) => photo.id === photoAId)?.assetUrl;
    expect(originalBaselineUrl).toBeTruthy();

    const cleanupButton = page.getByRole("button", {
      name: "Cleanup",
      exact: true,
    });
    await expect(cleanupButton).toBeEnabled();
    await cleanupButton.click();
    await expect(
      page.getByRole("status", { name: "Cleanup progress" }),
    ).toContainText("Removing the sign");
    const previousAId = initialA.session?.activeCleanupVersionId;
    const firstA = await waitForActiveVersion(
      photoAId,
      previousAId,
      previousAId ? "REFINE" : "GENERATE",
    );
    if (previousAId)
      expect(firstA.completedJob?.sourceCleanupVersionId).toBe(previousAId);
    await expect
      .poll(() => selectedImageUrl("Before cleanup"))
      .toBe(assetPath(originalBaselineUrl as string));
    await expect
      .poll(() => selectedImageUrl("After cleanup"))
      .toBe(assetPath(firstA.assetUrl));
    await page.screenshot({
      path: testInfo.outputPath("cleanup-first-result.png"),
      fullPage: true,
    });
    await assertTextureAndSeamQuality(
      firstA.workspace,
      firstA.activeId,
      "cleanup-first-result",
    );

    await selectPhoto(sign?.name as string, photoBIndex);
    const beforeB = await cleanupRead(sign?.id as string, photoBId);
    const photoBAssetUrl = otherPhoto?.assetUrl as string;
    await expect(
      page.getByRole("img", { name: `Site photo for ${sign?.name}` }),
    ).toHaveAttribute("src", new RegExp(assetPath(photoBAssetUrl)));

    await selectPhoto(sign?.name as string, photoAIndex);
    const afterReturningToA = await cleanupRead(sign?.id as string, photoAId);
    expect(afterReturningToA.session?.activeCleanupVersionId).toBe(
      firstA.activeId,
    );
    const afterReturningToB = await cleanupRead(sign?.id as string, photoBId);
    expect(afterReturningToB.session?.activeCleanupVersionId ?? null).toBe(
      beforeB.session?.activeCleanupVersionId ?? null,
    );
    await expect
      .poll(() => selectedImageUrl("Before cleanup"))
      .toBe(assetPath(originalBaselineUrl as string));
    await expect
      .poll(() => selectedImageUrl("After cleanup"))
      .toBe(assetPath(firstA.assetUrl));

    await page.reload();
    await selectPhoto(sign?.name as string, photoAIndex);
    const reloadedA = await cleanupRead(sign?.id as string, photoAId);
    expect(reloadedA.session?.activeCleanupVersionId).toBe(firstA.activeId);
    await expect
      .poll(() => selectedImageUrl("Before cleanup"))
      .toBe(assetPath(originalBaselineUrl as string));
    await expect
      .poll(() => selectedImageUrl("After cleanup"))
      .toBe(assetPath(firstA.assetUrl));

    const correctionRequests: Array<{
      operation: string;
      payload: Record<string, unknown>;
    }> = [];
    page.on("request", (request) => {
      if (
        request.method() !== "POST" ||
        !request.url().includes("/mockup/cleanup-session")
      )
        return;
      try {
        const body = request.postDataJSON() as {
          operation?: unknown;
          payload?: Record<string, unknown>;
        };
        if (body.operation === "REFINE" && body.payload)
          correctionRequests.push({
            operation: body.operation,
            payload: body.payload,
          });
      } catch {
        // Ignore unrelated or non-JSON requests.
      }
    });
    await page
      .getByRole("button", { name: "Cleanup options", exact: true })
      .click();
    const options = page.getByRole("dialog", { name: "Automatic Cleanup" });
    await expect(options).toBeVisible();
    await expect(options.getByText("Confirm the detected target")).toHaveCount(
      0,
    );
    await expect(options.getByRole("button", { name: /detect/i })).toHaveCount(
      0,
    );
    const correctionText =
      "Remove any remaining sign shadow and blend the wall texture.";
    await options
      .getByRole("combobox", { name: "Automatic repair goal" })
      .selectOption("REPAIR_TEXTURE");
    await options.locator("#automatic-cleanup-note").fill(correctionText);
    await options
      .getByRole("button", { name: "Repair automatically", exact: true })
      .click();
    await expect
      .poll(
        () =>
          correctionRequests.some(
            (request) =>
              request.operation === "REFINE" &&
              request.payload.correctionGoal === "REPAIR_TEXTURE" &&
              request.payload.correctionText === correctionText &&
              request.payload.cleanupVersionId === firstA.activeId,
          ),
        { timeout: 300_000, intervals: [1_000, 2_000, 5_000] },
      )
      .toBe(true);
    const refinedA = await waitForActiveVersion(
      photoAId,
      firstA.activeId,
      "REFINE",
    );
    expect(refinedA.completedJob?.sourceCleanupVersionId).toBe(firstA.activeId);
    expect(refinedA.activeId).not.toBe(firstA.activeId);
    await expect
      .poll(() => selectedImageUrl("Before cleanup"))
      .toBe(assetPath(originalBaselineUrl as string));
    await expect
      .poll(() => selectedImageUrl("After cleanup"))
      .toBe(assetPath(refinedA.assetUrl));
    await page.screenshot({
      path: testInfo.outputPath("cleanup-refined-result.png"),
      fullPage: true,
    });
    await assertTextureAndSeamQuality(
      refinedA.workspace,
      refinedA.activeId,
      "cleanup-refined-result",
    );

    await page
      .getByRole("button", { name: "Cleanup options", exact: true })
      .click();
    await expect(options).toBeVisible();
    const secondCorrectionText =
      "Remove any remaining bottom shadow without changing the storefront.";
    await options
      .getByRole("combobox", { name: "Automatic repair goal" })
      .selectOption("REPAIR_SEAM");
    await options.locator("#automatic-cleanup-note").fill(secondCorrectionText);
    await options
      .getByRole("button", { name: "Repair automatically", exact: true })
      .click();
    await expect
      .poll(
        () =>
          correctionRequests.some(
            (request) =>
              request.operation === "REFINE" &&
              request.payload.correctionGoal === "REPAIR_SEAM" &&
              request.payload.correctionText === secondCorrectionText &&
              request.payload.cleanupVersionId === refinedA.activeId,
          ),
        { timeout: 300_000, intervals: [1_000, 2_000, 5_000] },
      )
      .toBe(true);
    const latestA = await waitForActiveVersion(
      photoAId,
      refinedA.activeId,
      "REFINE",
    );
    expect(latestA.completedJob?.sourceCleanupVersionId).toBe(
      refinedA.activeId,
    );
    await expect
      .poll(() => selectedImageUrl("Before cleanup"))
      .toBe(assetPath(originalBaselineUrl as string));
    await expect
      .poll(() => selectedImageUrl("After cleanup"))
      .toBe(assetPath(latestA.assetUrl));
    await page.screenshot({
      path: testInfo.outputPath("cleanup-second-refinement.png"),
      fullPage: true,
    });
    await assertTextureAndSeamQuality(
      latestA.workspace,
      latestA.activeId,
      "cleanup-second-refinement",
    );

    await selectPhoto(sign?.name as string, photoBIndex);
    await selectPhoto(sign?.name as string, photoAIndex);
    const afterLatestSwitch = await cleanupRead(sign?.id as string, photoAId);
    expect(afterLatestSwitch.session?.activeCleanupVersionId).toBe(
      latestA.activeId,
    );
    await expect
      .poll(() => selectedImageUrl("Before cleanup"))
      .toBe(assetPath(originalBaselineUrl as string));
    await expect
      .poll(() => selectedImageUrl("After cleanup"))
      .toBe(assetPath(latestA.assetUrl));

    await page.reload();
    await selectPhoto(sign?.name as string, photoAIndex);
    const afterLatestReload = await cleanupRead(sign?.id as string, photoAId);
    expect(afterLatestReload.session?.activeCleanupVersionId).toBe(
      latestA.activeId,
    );
    await expect
      .poll(() => selectedImageUrl("Before cleanup"))
      .toBe(assetPath(originalBaselineUrl as string));
    await expect
      .poll(() => selectedImageUrl("After cleanup"))
      .toBe(assetPath(latestA.assetUrl));
  });
});
