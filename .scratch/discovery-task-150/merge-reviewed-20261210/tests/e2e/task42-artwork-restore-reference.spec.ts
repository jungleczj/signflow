import { expect, test, type Page } from "playwright/test";

import { addCookieHeader, baseUrl } from "./helpers";

const projectId = "42";
const signId = "8";
const photoId = "72";
const otherPhotoId = "73";
const jobId = "85";
const photoHash = "a".repeat(64);
const artworkHash = "b".repeat(64);
const dayHash = "c".repeat(64);
const editedHash = "d".repeat(64);
const otherArtworkHash = "e".repeat(64);
const archiveKey = `signflow:mockup-generation-archived:${projectId}:${signId}:${photoId}:original`;

const image = (color: string, width = 400, height = 300) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="white"/><rect x="20" y="10" width="${width - 40}" height="${height - 20}" fill="${color}"/></svg>`,
  );

async function installFixture(page: Page) {
  await addCookieHeader(
    page.context(),
    "sb-cqgahycxekkmjgowwldo-auth-token.0=task42-restore-fixture",
  );
  let replaced = false;
  const uploads: Array<Record<string, string | null>> = [];
  const restores: Array<Record<string, unknown>> = [];
  const blockedWrites: string[] = [];
  const savedJob = {
    id: jobId,
    status: "SUCCEEDED",
    cleanupVersionId: null,
    dayUrl: `/api/projects/${projectId}/assets/${dayHash}`,
    nightUrl: null,
    nightView: false,
    artworkVersionId: "13",
    errorCode: null,
  };
  const asset = (id: string, hash: string, photoVersionId?: string) => ({
    id,
    ...(photoVersionId ? { photo_version_id: photoVersionId } : {}),
    content_hash: hash,
    mime_type: "image/svg+xml",
    width_pixels: 400,
    height_pixels: 300,
    created_at: "2026-11-11T00:00:00Z",
  });
  const images = new Map([
    [photoHash, image("#f5f5f4")],
    [artworkHash, image("#172554", 200, 80)],
    [dayHash, image("#facc15")],
    [editedHash, image("#64748b", 180, 60)],
    [otherArtworkHash, image("#f87171", 240, 96)],
  ]);
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (
      request.method() === "POST" &&
      url.pathname === "/api/projects/project-assets"
    ) {
      const body = request.postDataBuffer()?.toString("latin1") ?? "";
      const field = (name: string) =>
        body.match(new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r\\n]*)`))?.[1] ??
        null;
      uploads.push({
        mode: field("mode"),
        photoVersionId: field("photoVersionId"),
        expectedCurrentGenerationId: field("expectedCurrentGenerationId"),
        replaceArtworkVersionId: field("replaceArtworkVersionId"),
      });
      replaced = true;
      await route.fulfill({ json: { assetVersionId: "95" } });
      return;
    }
    if (
      request.method() === "PUT" &&
      url.pathname === `/api/projects/${projectId}/mockup/generation`
    ) {
      restores.push(request.postDataJSON() as Record<string, unknown>);
      replaced = false;
      await route.fulfill({
        json: {
          jobId,
          artworkVersionId: "13",
          restored: true,
          replayed: false,
          traceId: "task42-restore-fixture",
        },
      });
      return;
    }
    if (request.method() !== "GET") {
      blockedWrites.push(`${request.method()} ${url.pathname}`);
      await route.fulfill({ status: 405, body: "Unexpected fixture write" });
      return;
    }
    if (url.pathname === `/api/projects/${projectId}`) {
      await route.fulfill({
        json: {
          workspace: {
            project: {
              id: projectId,
              organization_id: "7",
              client_name: "Task 42 restore fixture",
              name: "Artwork replacement",
              notes: "",
              origin: "MANUAL",
              current_milestone: "details_complete",
              version: 1,
            },
            signs: [{ id: signId, name: "Main storefront", pin_label: "S8" }],
            sites: [],
            contacts: [],
            surveyors: [],
            maps: [],
            opportunityLinks: [],
            stageEvents: [],
          },
        },
      });
      return;
    }
    if (url.pathname === `/api/projects/${projectId}/mockup`) {
      await route.fulfill({
        json: {
          workspace: {
            projectId,
            organizationId: "7",
            signs: [
              {
                id: signId,
                name: "Main storefront",
                photos: [
                  asset(photoId, photoHash),
                  asset(otherPhotoId, photoHash),
                ],
                measurements: [],
                artworks: [
                  asset(
                    replaced ? "95" : "13",
                    replaced ? editedHash : artworkHash,
                    photoId,
                  ),
                  asset("14", otherArtworkHash, otherPhotoId),
                ],
                cleanups: [],
                concepts: [],
                generatedMockups: replaced
                  ? []
                  : [
                      {
                        photoVersionId: photoId,
                        activeCleanupVersionId: null,
                        latestJobId: jobId,
                        latestStatus: "SUCCEEDED",
                        latestCreatedAt: "2026-11-11T00:00:00Z",
                        currentJobId: jobId,
                        currentCleanupVersionId: null,
                        currentAt: "2026-11-11T00:00:00Z",
                        dayAsset: {
                          contentHash: dayHash,
                          mimeType: "image/svg+xml",
                          widthPixels: 400,
                          heightPixels: 300,
                          createdAt: "2026-11-11T00:00:00Z",
                        },
                        nightAsset: null,
                      },
                    ],
              },
            ],
          },
          capabilities: {
            imageCleanup: { available: true, code: "AVAILABLE" },
          },
        },
      });
      return;
    }
    if (url.pathname.endsWith("/mockup/cleanup-session")) {
      await route.fulfill({
        json: {
          workspace: {
            projectId,
            organizationId: "7",
            signId,
            photoVersionId: url.searchParams.get("photoVersionId"),
            sourceCurrent: true,
            session: null,
            jobs: [],
            candidates: [],
            versions: [],
            capability: { available: true, code: "AVAILABLE" },
            operationCapabilities: {
              detect: { available: true, code: "AVAILABLE" },
              refine: { available: true, code: "AVAILABLE" },
            },
            writesApproved: false,
          },
        },
      });
      return;
    }
    if (url.pathname.endsWith("/mockup/generation")) {
      await route.fulfill({
        json: {
          job:
            url.searchParams.get("jobId") === jobId ||
            (!replaced && url.searchParams.get("photoVersionId") === photoId)
              ? savedJob
              : null,
        },
      });
      return;
    }
    const hash = url.pathname.match(/\/assets\/([a-f0-9]{64})$/)?.[1];
    const bytes = hash ? images.get(hash) : undefined;
    await route.fulfill({
      status: bytes ? 200 : 404,
      contentType: bytes ? "image/svg+xml" : "application/json",
      body: bytes ?? JSON.stringify({ code: "FIXTURE_ROUTE_NOT_FOUND" }),
    });
  });
  return { uploads, restores, blockedWrites };
}

for (const entry of ["upload", "crop"] as const) {
  test(`Task 42 ${entry} replacement creates its own restore reference and restores the matched pair`, async ({
    page,
  }) => {
    const { uploads, restores, blockedWrites } = await installFixture(page);
    await page.goto(
      `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
    );
    await expect(page.locator('img[alt="After cleanup"]')).toHaveAttribute(
      "src",
      new RegExp(dayHash),
    );
    expect(
      await page.evaluate((key) => localStorage.getItem(key), archiveKey),
    ).toBeNull();

    if (entry === "upload") {
      await page.getByLabel("Upload Artwork", { exact: true }).setInputFiles({
        name: "replacement.svg",
        mimeType: "image/svg+xml",
        buffer: image("#64748b", 180, 60),
      });
    } else {
      await page.getByRole("button", { name: "Crop artwork" }).click();
      await page
        .getByRole("button", { name: "Resize crop right" })
        .press("Shift+ArrowLeft");
      await page.getByRole("button", { name: "Apply Crop" }).click();
    }
    const confirmation = page.getByRole("alertdialog", {
      name: "Replace saved mockup",
    });
    await expect(confirmation).toBeVisible();
    await confirmation
      .getByRole("button", { name: "Keep Current Mockup" })
      .click();
    expect(uploads).toEqual([]);
    expect(
      await page.evaluate((key) => localStorage.getItem(key), archiveKey),
    ).toBeNull();

    if (entry === "upload") {
      await page.getByLabel("Upload Artwork", { exact: true }).setInputFiles({
        name: "replacement.svg",
        mimeType: "image/svg+xml",
        buffer: image("#64748b", 180, 60),
      });
    } else {
      await page.getByRole("button", { name: "Apply Crop" }).click();
    }
    await confirmation.getByRole("button", { name: "Replace Artwork" }).click();
    await expect(
      page.getByRole("button", { name: "Restore removed mockup" }),
    ).toBeVisible();
    expect(uploads).toHaveLength(1);
    expect(uploads[0]).toMatchObject({
      mode: entry === "upload" ? "replace" : "replace-assignment",
      photoVersionId: photoId,
      expectedCurrentGenerationId: jobId,
    });
    expect(
      await page.evaluate((key) => localStorage.getItem(key), archiveKey),
    ).toBe(jobId);

    await page
      .getByRole("button", { name: "View Main storefront, photo 2" })
      .click();
    await expect(
      page.getByRole("region", { name: "Composition", exact: true }),
    ).toHaveCount(1);
    await expect(page.locator('[data-artwork-id="14"]')).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Restore removed mockup" }),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: "View Main storefront, photo 1" })
      .click();
    await expect(
      page.getByRole("region", { name: "Composition", exact: true }),
    ).toHaveCount(1);
    await page.reload();
    const restore = page.getByRole("button", {
      name: "Restore removed mockup",
    });
    await expect(restore).toBeVisible();
    page.once("dialog", (dialog) => dialog.accept());
    await restore.click();
    await expect(page.locator('img[alt="After cleanup"]')).toHaveAttribute(
      "src",
      new RegExp(dayHash),
    );
    await expect(restore).toHaveCount(0);
    expect(restores).toEqual([
      {
        signId,
        photoVersionId: photoId,
        jobId,
        expectedCurrentGenerationId: null,
        expectedCurrentArtworkVersionIds: ["95"],
      },
    ]);
    expect(
      await page.evaluate((key) => localStorage.getItem(key), archiveKey),
    ).toBeNull();
    expect(blockedWrites).toEqual([]);
  });
}
