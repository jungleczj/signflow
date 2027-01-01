import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { expect, test, type Page, type Route } from "playwright/test";

import { addCookieHeader, baseUrl } from "./helpers";

const projectId = "42";
const signId = "8";
const photoAId = "72";
const photoBId = "73";
const cleanupAId = "22";
const cleanupBId = "23";
const originalAHash = "a".repeat(64);
const originalBHash = "b".repeat(64);
const cleanAHash = "c".repeat(64);
const cleanBHash = "d".repeat(64);
const artworkAHash = "9".repeat(64);
const artworkBHash = "8".repeat(64);
const artworkBId = "14";

function image(color: string, width = 400, height = 300) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="${color}"/></svg>`,
  );
}

function artworkImage(width = 200, height = 80) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#fff"/><circle cx="${height / 2}" cy="${height / 2}" r="${height / 4}" fill="#111"/><rect x="${height}" y="${height / 3}" width="${width - height - 4}" height="${height / 3}" fill="#111"/></svg>`,
  );
}

function paddedArtworkImage(width = 200, height = 80) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect x="40" y="20" width="120" height="40" rx="8" fill="#111"/></svg>`,
  );
}

function staleMetadataPaddedArtworkImage() {
  return Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="40"><rect x="40" y="10" width="120" height="20" rx="4" fill="#111"/></svg>',
  );
}

function sourceAspectArtworkImage() {
  return Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="195.000000" height="41.359375" viewBox="0 0 195 41.3594"><circle cx="20" cy="20" r="20" fill="#4D6BFE"/><rect x="60" y="0" width="135" height="41.3594" fill="#4D6BFE"/></svg>',
  );
}

function transparentArtworkWithResidual() {
  return '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="80"><rect x="20" y="10" width="130" height="60" fill="#dadada"/><rect x="65" y="20" width="75" height="40" fill="#fff"/></svg>';
}

function multipartFileBytes(
  body: Buffer,
  contentType: string | undefined,
  fieldName: string,
): Buffer | null {
  const boundary = /(?:^|;)\s*boundary=(?:"([^"]+)"|([^;]+))/i.exec(
    contentType ?? "",
  );
  const boundaryValue = boundary?.[1] ?? boundary?.[2]?.trim();
  if (!boundaryValue) return null;

  const delimiter = Buffer.from(`--${boundaryValue}`);
  const headerSeparator = Buffer.from("\r\n\r\n");
  let partStart = body.indexOf(delimiter);
  while (partStart >= 0) {
    const headerStart = partStart + delimiter.length + 2;
    const headerEnd = body.indexOf(headerSeparator, headerStart);
    if (headerEnd < 0) return null;
    const headers = body.subarray(headerStart, headerEnd).toString("latin1");
    const nextPartStart = body.indexOf(
      delimiter,
      headerEnd + headerSeparator.length,
    );
    if (nextPartStart < 0) return null;

    if (new RegExp(`name="${fieldName}"(?:;|\\s|$)`).test(headers)) {
      const contentStart = headerEnd + headerSeparator.length;
      const contentEnd = nextPartStart - 2;
      return contentEnd >= contentStart
        ? body.subarray(contentStart, contentEnd)
        : null;
    }
    partStart = nextPartStart;
  }
  return null;
}

async function installTask35Fixture(
  page: Page,
  options: Readonly<{
    allowArtworkUpload?: boolean;
    savedGenerationId?: string;
    legacyArtwork?: boolean;
    restoreSavedComposition?: boolean;
    savedArtworkPlacement?: boolean;
    savedPerCardSpecifications?: boolean;
    omitSavedArtworkRecord?: boolean;
    alphaPaddedArtwork?: boolean;
    staleArtworkDimensions?: boolean;
    sourceAspectArtwork?: boolean;
    sourceAspectArtworkSvg?: string;
    jobIdOnlyReadback?: boolean;
  }> = {},
) {
  // The fixture serves a local workspace and has no remote Realtime session.
  await page.routeWebSocket(/supabase\.co/, (socket) => socket.close());
  await addCookieHeader(
    page.context(),
    "sb-cqgahycxekkmjgowwldo-auth-token.0=task35-artwork-fixture",
  );
  await page.addInitScript(
    ({ projectId, signId, photoBId, artworkBId }) => {
      window.localStorage.setItem(
        `signflow:mockup-artworks:${projectId}:${signId}:${photoBId}`,
        JSON.stringify([artworkBId]),
      );
    },
    { projectId, signId, photoBId, artworkBId },
  );

  const writes: string[] = [];
  const artworkUploads: Array<Record<string, string | boolean | null>> = [];
  const artworkUploadFiles: Buffer[] = [];
  let uploadedArtwork: Record<string, unknown> | null = null;
  const appended: Record<string, unknown>[] = [];
  const filesByHash = new Map<string, Buffer>();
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
  let generationCleared = false;
  await page.route("**/api/projects/project-assets", async (route) => {
    const request = route.request();
    if (!options.allowArtworkUpload || request.method() !== "POST") {
      writes.push(`${request.method()} /api/projects/project-assets`);
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ code: "TASK_35_FIXTURE_BLOCKED_WRITE" }),
      });
      return;
    }
    const bodyBytes = await request.postDataBuffer();
    const body = bodyBytes?.toString("latin1") ?? "";
    const field = (name: string) =>
      body.match(new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r\\n]*)`))?.[1] ??
      null;
    const upload = {
      mode: field("mode"),
      projectId: field("projectId"),
      signId: field("signId"),
      photoVersionId: field("photoVersionId"),
      expectedCurrentGenerationId: field("expectedCurrentGenerationId"),
      replaceArtworkVersionId: field("replaceArtworkVersionId"),
      imagePng: /Content-Type: image\/png/i.test(body),
    };
    artworkUploads.push(upload);
    const uploadedFile = bodyBytes
      ? multipartFileBytes(bodyBytes, request.headers()["content-type"], "file")
      : null;
    if (!uploadedFile)
      throw new Error("Artwork fixture expected an uploaded file");
    artworkUploadFiles.push(uploadedFile);
    const hash = createHash("sha256").update(uploadedFile).digest("hex");
    filesByHash.set(hash, uploadedFile);
    writes.push(`${request.method()} /api/projects/project-assets`);
    if (upload.mode === "keep-current-append") {
      const id = String(95 + appended.length);
      appended.push({
        id,
        photo_version_id: photoAId,
        content_hash: hash,
        mime_type: "image/png",
        width_pixels: 200,
        height_pixels: 80,
        created_at: "2026-11-03T00:00:00Z",
      });
      await route.fulfill({
        status: 201,
        json: { assetVersionId: id, assetHash: hash, contentType: "image/png" },
      });
      return;
    }
    generationCleared = true;
    uploadedArtwork = {
      id: "95",
      photo_version_id: photoAId,
      content_hash: hash,
      mime_type: "image/png",
      width_pixels: 180,
      height_pixels: 70,
      created_at: "2026-11-03T00:00:00Z",
    };
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        assetVersionId: "95",
        assetHash: hash,
        assignmentId: `7:${projectId}:${signId}:${photoAId}:95`,
      }),
    });
  });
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
          body: JSON.stringify({ code: "TASK_35_FIXTURE_BLOCKED_WRITE" }),
        });
        return;
      }

      if (url.pathname.endsWith("/budget-estimate")) {
        await route.fulfill({ json: { saved: null } });
        return;
      }
      if (url.pathname.endsWith("/local-sign-codes")) {
        await route.fulfill({
          json: { codes: null, availability: "SIGN_LOCATION_REQUIRED" },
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
                client_name: "Task 35 artwork fixture",
                name: "Artwork interactions",
                notes: "",
                origin: "MANUAL",
                current_milestone: "details_complete",
                version: 1,
              },
              signs: [
                {
                  id: signId,
                  name: "Main storefront",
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
                  name: "Main storefront",
                  photos: [
                    {
                      id: photoAId,
                      cleanupSessionId: "12",
                      activeCleanupVersionId: cleanupAId,
                      content_hash: originalAHash,
                      mime_type: "image/svg+xml",
                      width_pixels: 400,
                      height_pixels: 300,
                      created_at: "2026-11-01T00:00:00Z",
                    },
                    {
                      id: photoBId,
                      cleanupSessionId: "14",
                      activeCleanupVersionId: cleanupBId,
                      content_hash: originalBHash,
                      mime_type: "image/svg+xml",
                      width_pixels: 400,
                      height_pixels: 300,
                      created_at: "2026-11-01T00:01:00Z",
                    },
                  ],
                  measurements: [
                    {
                      id: "30",
                      photo_version_id: photoAId,
                      accuracy: "FIELD_CALIBRATED",
                      pixels_per_inch: 10,
                      real_length_inches: 40,
                      verification_error_percent: 0,
                      dimensionKind: "WIDTH",
                      coreMeasurement: true,
                      created_at: "2026-11-01T00:02:00Z",
                    },
                    {
                      id: "31",
                      photo_version_id: photoBId,
                      accuracy: "FIELD_CALIBRATED",
                      pixels_per_inch: 12,
                      real_length_inches: 36,
                      verification_error_percent: 0,
                      dimensionKind: "WIDTH",
                      coreMeasurement: true,
                      created_at: "2026-11-01T00:02:30Z",
                    },
                  ],
                  artworks: [
                    ...(uploadedArtwork
                      ? []
                      : options.omitSavedArtworkRecord
                        ? []
                        : [
                            {
                              id: "13",
                              photo_version_id: options.legacyArtwork
                                ? null
                                : photoAId,
                              content_hash: artworkAHash,
                              mime_type: "image/svg+xml",
                              width_pixels:
                                options.staleArtworkDimensions ||
                                options.sourceAspectArtwork
                                  ? 1000
                                  : 200,
                              height_pixels:
                                options.staleArtworkDimensions ||
                                options.sourceAspectArtwork
                                  ? 400
                                  : 80,
                              created_at: "2026-11-01T00:03:00Z",
                            },
                          ]),
                    {
                      id: "14",
                      photo_version_id: photoBId,
                      content_hash: artworkBHash,
                      mime_type: "image/svg+xml",
                      width_pixels: 240,
                      height_pixels: 96,
                      created_at: "2026-11-01T00:04:00Z",
                    },
                    ...(uploadedArtwork ? [uploadedArtwork] : []),
                    ...appended,
                  ],
                  cleanups: [
                    {
                      id: cleanupAId,
                      status: "SUCCEEDED",
                      clean_plate_hash: cleanAHash,
                      created_at: "2026-11-01T00:05:00Z",
                      sessionOwned: true,
                    },
                    {
                      id: cleanupBId,
                      status: "SUCCEEDED",
                      clean_plate_hash: cleanBHash,
                      created_at: "2026-11-01T00:06:00Z",
                      sessionOwned: true,
                    },
                  ],
                  concepts: [],
                  generatedMockups:
                    !generationCleared &&
                    options.savedGenerationId &&
                    options.jobIdOnlyReadback
                      ? [
                          {
                            photoVersionId: photoAId,
                            activeCleanupVersionId: cleanupAId,
                            latestJobId: options.savedGenerationId,
                            latestStatus: "SUCCEEDED",
                            latestCreatedAt: "2026-11-01T00:07:00Z",
                            currentJobId: options.savedGenerationId,
                            currentCleanupVersionId: cleanupAId,
                            currentAt: "2026-11-01T00:07:00Z",
                            dayAsset: {
                              contentHash: cleanAHash,
                              mimeType: "image/webp",
                              widthPixels: 400,
                              heightPixels: 300,
                              createdAt: "2026-11-01T00:07:00Z",
                            },
                            nightAsset: null,
                          },
                        ]
                      : [],
                },
              ],
            },
            capabilities: {
              generateMockups: true,
              imageCleanup: { available: true, code: "AVAILABLE" },
            },
          }),
        });
        return;
      }

      if (url.pathname.endsWith("/mockup/cleanup-session")) {
        const photoVersionId = url.searchParams.get("photoVersionId");
        const isPhotoA = photoVersionId === photoAId;
        const photoId = isPhotoA ? photoAId : photoBId;
        const originalHash = isPhotoA ? originalAHash : originalBHash;
        const cleanHash = isPhotoA ? cleanAHash : cleanBHash;
        const cleanupVersionId = isPhotoA ? cleanupAId : cleanupBId;
        const sessionId = isPhotoA ? "12" : "14";
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            workspace: {
              projectId,
              organizationId: "7",
              signId,
              photoVersionId: photoId,
              sourceCurrent: true,
              session: {
                id: sessionId,
                revision: 2,
                status: "APPLIED",
                baselinePhotoVersionId: photoId,
                baselineContentHash: originalHash,
                activeCleanupVersionId: cleanupVersionId,
                sourceCurrent: true,
              },
              jobs: [
                {
                  id: isPhotoA ? "35" : "36",
                  sessionId,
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
                  jobId: isPhotoA ? "35" : "36",
                  sessionId,
                  photoVersionId: photoId,
                  contentHash: cleanHash,
                  mimeType: "image/png",
                  widthPixels: 400,
                  heightPixels: 300,
                  removeMask: [],
                  keepMask: [],
                  createdAt: "2026-11-01T00:05:00Z",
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
        const photoVersionId = url.searchParams.get("photoVersionId");
        const jobId = url.searchParams.get("jobId");
        const currentJob =
          !generationCleared &&
          options.savedGenerationId &&
          (options.jobIdOnlyReadback
            ? jobId === options.savedGenerationId
            : photoVersionId === photoAId)
            ? {
                id: options.savedGenerationId,
                status: "SUCCEEDED",
                cleanupVersionId: cleanupAId,
                dayUrl: `/api/projects/${projectId}/assets/${cleanAHash}`,
                nightUrl: null,
                ...(options.restoreSavedComposition
                  ? {
                      spec: {
                        signType: "Dimensional Letters",
                        fabrication:
                          "Fabricate only the selected sign construction",
                        material: "Aluminum",
                        mounting: "Flush Mount",
                        lighting: "Non-illuminated",
                        face: {
                          enabled: true,
                          color: { source: "CUSTOM", srgb: "#123456" },
                        },
                        return: {
                          enabled: false,
                          color: { source: "ARTWORK" },
                        },
                        led: {
                          enabled: false,
                          color: { source: "ARTWORK" },
                        },
                        backer: { enabled: false },
                      },
                      nightView: false,
                      artworkVersionId: "13",
                      ...(options.savedPerCardSpecifications
                        ? {
                            cardTextLines: [
                              {
                                id: "line-one",
                                text: "CAFE",
                                signType: "Channel Letters",
                                fontFamily: "Inter",
                                fontWeight: 400,
                                outline: 0,
                                spacing: 0,
                                lighting: "Halo",
                                mount: "Raceway Mount",
                                material: "Acrylic",
                                faceColor: "#112233",
                                returnColor: "#334455",
                                ledColor: "#ffffff",
                                placement: {
                                  centerX: 0.5,
                                  centerY: 0.5,
                                  widthRatio: 0.5,
                                  heightRatio: 0.2,
                                  rotationDegrees: 0,
                                },
                              },
                            ],
                            cardTextArtworkVersionIds: ["13"],
                            renderedArtworkVersionIds: ["13"],
                            renderedTextLineIds: ["line-one"],
                            cardElements: [
                              {
                                kind: "artwork",
                                id: "13",
                                artworkVersionId: "13",
                                spec: {
                                  signType: "Dimensional Letters",
                                  fabrication:
                                    "Fabricate only the selected sign construction",
                                  material: "Aluminum",
                                  mounting: "Flush Mount",
                                  lighting: "Non-illuminated",
                                  face: {
                                    enabled: true,
                                    color: {
                                      source: "CUSTOM",
                                      srgb: "#123456",
                                    },
                                  },
                                  return: {
                                    enabled: false,
                                    color: { source: "ARTWORK" },
                                  },
                                  led: {
                                    enabled: false,
                                    color: { source: "ARTWORK" },
                                  },
                                  backer: { enabled: false },
                                },
                                confirmedDimensions: {
                                  widthInches: 36,
                                  heightInches: 12,
                                  accuracy: "FIELD_CALIBRATED",
                                },
                              },
                              {
                                kind: "text",
                                id: "line-one",
                                artworkVersionId: "13",
                                spec: {
                                  signType: "Channel Letters",
                                  fabrication:
                                    "Fabricate only the selected sign construction",
                                  material: "Acrylic",
                                  mounting: "Raceway Mount",
                                  lighting: "Halo",
                                  face: {
                                    enabled: true,
                                    color: {
                                      source: "CUSTOM",
                                      srgb: "#112233",
                                    },
                                  },
                                  return: {
                                    enabled: true,
                                    color: {
                                      source: "CUSTOM",
                                      srgb: "#334455",
                                    },
                                  },
                                  led: {
                                    enabled: true,
                                    color: {
                                      source: "CUSTOM",
                                      srgb: "#ffffff",
                                    },
                                  },
                                  backer: { enabled: false },
                                },
                                confirmedDimensions: {
                                  widthInches: 20,
                                  heightInches: 8,
                                  accuracy: "CALIBRATION_REVIEW_REQUIRED",
                                },
                              },
                            ],
                          }
                        : {}),
                      ...(options.savedArtworkPlacement
                        ? {
                            renderedArtworkVersionIds: ["13"],
                            renderedTextLineIds: [],
                            placement: {
                              centerX: 0.5,
                              centerY: 0.5,
                              widthRatio: 0.3,
                              heightRatio: 0.16,
                              rotationDegrees: 0,
                            },
                          }
                        : {}),
                    }
                  : {}),
                errorCode: null,
              }
            : null;
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ job: currentJob, traceId: "task35-fixture" }),
        });
        return;
      }

      const addedFile = filesByHash.get(url.pathname.split("/").at(-1) ?? "");
      if (addedFile) {
        await route.fulfill({
          status: 200,
          contentType: "image/png",
          body: addedFile,
        });
        return;
      }
      const asset = new Map([
        [originalAHash, image("#dc2626")],
        [originalBHash, image("#d97706")],
        [cleanAHash, image("#16a34a")],
        [cleanBHash, image("#0f766e")],
        [
          artworkAHash,
          options.sourceAspectArtwork
            ? Buffer.from(
                options.sourceAspectArtworkSvg ??
                  sourceAspectArtworkImage().toString(),
              )
            : options.staleArtworkDimensions
              ? staleMetadataPaddedArtworkImage()
              : options.alphaPaddedArtwork
                ? paddedArtworkImage(200, 80)
                : artworkImage(200, 80),
        ],
        [artworkBHash, artworkImage(240, 96)],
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
        body: JSON.stringify({ code: "TASK_35_FIXTURE_ROUTE_NOT_FOUND" }),
      });
    },
  );

  return { writes, artworkUploads, artworkUploadFiles };
}

async function removeControlGeometry(page: Page, artworkId: string) {
  return page.evaluate((id) => {
    const artwork = document.querySelector<HTMLElement>(
      `[data-artwork-id="${id}"]`,
    );
    const button = artwork?.querySelector<HTMLElement>(
      `[data-artwork-remove="${id}"]`,
    );
    const visibleBounds = artwork?.querySelector<HTMLElement>(
      "[data-visible-artwork-bounds]",
    );
    const photoFrame = artwork?.closest<HTMLElement>("[data-photo-frame]");
    if (!artwork || !button || !visibleBounds || !photoFrame) return null;
    const bounds = (element: HTMLElement) => {
      const rect = element.getBoundingClientRect();
      return {
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
      };
    };
    return {
      attachedToArtwork: button.parentElement === visibleBounds,
      corner: button.dataset.removeCorner,
      artwork: bounds(visibleBounds),
      button: bounds(button),
      photo: bounds(photoFrame),
    };
  }, artworkId);
}

function expectRemoveControlBoundToArtwork(
  geometry: Awaited<ReturnType<typeof removeControlGeometry>>,
  context: string,
) {
  expect(
    geometry,
    `${context}: artwork and its × control must exist`,
  ).not.toBeNull();
  if (!geometry) return;
  expect(
    geometry.attachedToArtwork,
    `${context}: × must be attached to the selected 2D artwork, not the photo layer`,
  ).toBe(true);
  expect(
    geometry.corner,
    `${context}: × must occupy a corner of the selected artwork`,
  ).toMatch(/^(top|bottom)-(left|right)$/);
  expect(geometry.button.left).toBeGreaterThanOrEqual(
    geometry.artwork.left - 1,
  );
  expect(geometry.button.top).toBeGreaterThanOrEqual(geometry.artwork.top - 1);
  expect(geometry.button.right).toBeLessThanOrEqual(geometry.artwork.right + 1);
  expect(geometry.button.bottom).toBeLessThanOrEqual(
    geometry.artwork.bottom + 1,
  );
  expect(
    Math.abs(geometry.button.right - geometry.photo.right) <= 8 &&
      Math.abs(geometry.button.top - geometry.photo.top) <= 8,
    `${context}: × must not be anchored to the photo's upper-right corner`,
  ).toBe(false);
}

test("Task 35 edits and removes 2D artwork only on the current photo", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const { writes } = await installTask35Fixture(page);

  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  const artwork = page.locator(`[data-artwork-id="13"]`);
  await expect(
    page.getByRole("img", { name: "2D artwork preview" }),
  ).toBeVisible();

  await artwork.dblclick();
  await expect(artwork).toHaveAttribute("data-selected", "true");
  await expect(artwork.locator("[data-visible-artwork-bounds]")).toHaveCSS(
    "border-color",
    "rgb(14, 165, 233)",
  );
  const resizeHandles = artwork.locator("[data-resize-handle]");
  await expect(resizeHandles).toHaveCount(8);
  for (const handle of await resizeHandles.all()) {
    await expect(handle).toBeVisible();
    await expect(handle).toHaveCSS("border-radius", "50%");
    await expect(handle).toHaveCSS("background-color", "rgb(255, 255, 255)");
  }
  await expect(
    page.getByRole("button", { name: "Remove 2D artwork 1" }),
  ).toBeVisible();
  const dimensionMarker = page.getByTestId("sign-dimension-marker");
  await expect(dimensionMarker).toBeVisible();
  const dimensionBadge = dimensionMarker.getByRole("form", {
    name: "Edit sign dimensions inline",
  });
  await expect(dimensionBadge).toHaveCSS("font-size", "12px");
  await expect(dimensionBadge).toHaveCSS("min-height", "28px");
  await expect(dimensionBadge).toHaveCSS("padding", "4px 8px");
  expect(
    await dimensionBadge.evaluate((element) => {
      const badge = element as HTMLElement;
      return badge.scrollWidth <= badge.clientWidth;
    }),
    "the compact blue dimension label must not clip its contents",
  ).toBe(true);

  const placementKey = `signflow:mockup-artwork-placement:${projectId}:${photoAId}`;
  const originalStyle = await artwork.getAttribute("style");
  const originalLeft = Number(originalStyle?.match(/left:\s*([\d.]+)%/)?.[1]);
  const originalTop = Number(originalStyle?.match(/top:\s*([\d.]+)%/)?.[1]);
  const artworkBox = await artwork.boundingBox();
  expect(artworkBox).not.toBeNull();
  const dragStart = {
    x: (artworkBox?.x ?? 0) + (artworkBox?.width ?? 0) / 2,
    y: (artworkBox?.y ?? 0) + (artworkBox?.height ?? 0) / 2,
  };
  await page.mouse.move(dragStart.x, dragStart.y);
  await page.mouse.down();
  await page.mouse.move(dragStart.x + 32, dragStart.y + 30, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(() =>
      artwork.evaluate((element) =>
        Number.parseFloat((element as HTMLElement).style.left),
      ),
    )
    .toBeGreaterThan(originalLeft);
  await expect
    .poll(() =>
      artwork.evaluate((element) =>
        Number.parseFloat((element as HTMLElement).style.top),
      ),
    )
    .toBeGreaterThan(originalTop);
  await expect
    .poll(() =>
      page.evaluate((key) => {
        const value = JSON.parse(localStorage.getItem(key) ?? "{}");
        return value["13"]?.x;
      }, placementKey),
    )
    .toBeGreaterThan(0.5);
  expectRemoveControlBoundToArtwork(
    await removeControlGeometry(page, "13"),
    "after dragging 2D artwork",
  );

  const beforeHandleResize = await artwork.evaluate((element) => {
    const overlay = element as HTMLElement;
    return {
      left: Number.parseFloat(overlay.style.left),
      width: Number.parseFloat(overlay.style.width),
    };
  });
  const rightHandle = artwork.getByRole("button", {
    name: "Resize artwork 1 from right",
  });
  const rightHandleBox = await rightHandle.boundingBox();
  expect(rightHandleBox).not.toBeNull();
  if (rightHandleBox) {
    await page.mouse.move(
      rightHandleBox.x + rightHandleBox.width / 2,
      rightHandleBox.y + rightHandleBox.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      rightHandleBox.x + rightHandleBox.width / 2 + 24,
      rightHandleBox.y + rightHandleBox.height / 2,
      { steps: 4 },
    );
    await page.mouse.up();
  }
  await expect
    .poll(() =>
      artwork.evaluate((element) =>
        Number.parseFloat((element as HTMLElement).style.width),
      ),
    )
    .toBeGreaterThan(beforeHandleResize.width);
  await expect
    .poll(() =>
      artwork.evaluate((element) =>
        Number.parseFloat((element as HTMLElement).style.left),
      ),
    )
    .toBeGreaterThan(beforeHandleResize.left);
  expectRemoveControlBoundToArtwork(
    await removeControlGeometry(page, "13"),
    "after resizing from the right-side blue handle",
  );

  const dimensions = page.getByRole("button", {
    name: "Estimated sign dimensions. Double-click to edit inline.",
  });
  await dimensions.dblclick();
  const dimensionForm = page.getByRole("form", {
    name: "Edit sign dimensions inline",
  });
  await expect(dimensionForm).toBeVisible();
  await expect(dimensionForm).toHaveCSS("font-size", "12px");
  await expect(dimensionForm).toHaveCSS("min-height", "28px");
  await expect(dimensionForm).toHaveCSS("padding", "4px 8px");
  expect(
    await dimensionForm.evaluate((element) => {
      const form = element as HTMLElement;
      return form.scrollHeight <= form.clientHeight;
    }),
    "inline dimension inputs must fit inside the compact blue label",
  ).toBe(true);
  await page.getByRole("spinbutton", { name: "Sign width (IN)" }).fill("30");
  await page.getByRole("spinbutton", { name: "Sign height (IN)" }).fill("12");
  await page
    .getByRole("spinbutton", { name: "Sign height (IN)" })
    .press("Enter");
  await expect(dimensionForm).toHaveCount(0);

  const dimensionKey = `signflow:mockup-dimensions:${projectId}:${signId}:${photoAId}`;
  await expect
    .poll(() =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? "null"),
        dimensionKey,
      ),
    )
    .toMatchObject({ widthInches: 30, heightInches: 12 });
  await expect
    .poll(() =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? "{}"),
        placementKey,
      ),
    )
    .toMatchObject({ "13": { width: 0.75 } });
  expectRemoveControlBoundToArtwork(
    await removeControlGeometry(page, "13"),
    "after resizing 2D artwork",
  );

  await page
    .getByRole("button", { name: "View Main storefront, photo 2" })
    .click();
  await expect(page.locator(`[data-artwork-id="14"]`)).toBeVisible();
  await expect(page.locator(`[data-artwork-id="13"]`)).toHaveCount(0);
  await page
    .getByRole("button", { name: "View Main storefront, photo 1" })
    .click();
  await expect(artwork).toBeVisible();
  await artwork.dblclick();
  await expect(artwork).toHaveAttribute("data-selected", "true");
  const removeButton = page.getByRole("button", {
    name: "Remove 2D artwork 1",
  });
  const reducedMotionDurationSeconds = await removeButton.evaluate((element) =>
    getComputedStyle(element)
      .transitionDuration.split(",")
      .map((duration) => {
        const value = Number.parseFloat(duration);
        return duration.trim().endsWith("ms") ? value / 1000 : value;
      })
      .reduce((maximum, duration) => Math.max(maximum, duration), 0),
  );
  expect(reducedMotionDurationSeconds).toBeLessThanOrEqual(0.001);

  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
  });
  await expect(artwork).toHaveAttribute("data-selected", "false");
  await expect(artwork.locator("[data-resize-handle]")).toHaveCount(0);
  await artwork.focus();
  expect(
    await artwork.evaluate((element) => document.activeElement === element),
  ).toBe(true);
  await page.keyboard.press("Enter");
  await expect(artwork).toHaveAttribute("data-selected", "true");
  await expect(artwork.locator("[data-resize-handle]")).toHaveCount(8);
  const displayedDimensionBadge = dimensionMarker.locator(
    '[class*="dimensionBadge"]',
  );

  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(artwork).toBeVisible();
    await expect(removeButton).toBeVisible();
    await expect(page.getByTestId("sign-dimension-marker")).toBeVisible();
    const badgeBox = await displayedDimensionBadge.boundingBox();
    expect(badgeBox).not.toBeNull();
    expect(
      badgeBox?.height,
      `${width}×${height} displayed dimension label must remain a single compact row`,
    ).toBeLessThanOrEqual(30);
    expect(
      await displayedDimensionBadge.evaluate((element) => {
        const badge = element as HTMLElement;
        return (
          badge.scrollWidth <= badge.clientWidth &&
          badge.scrollHeight <= badge.clientHeight
        );
      }),
      `${width}×${height} dimension label must not clip its contents`,
    ).toBe(true);
    const markerLayout = await dimensionMarker.evaluate((element) => {
      const marker = element.getBoundingClientRect();
      const photoFrame = element.closest<HTMLElement>("[data-photo-frame]");
      const frame = photoFrame?.getBoundingClientRect();
      const overallElement = photoFrame?.querySelector<HTMLElement>(
        '[aria-label^="Overall:"]',
      );
      const overallCollisionPosition =
        overallElement?.getAttribute("data-collision-position") ?? null;
      const overallOffsetX = overallElement?.style.getPropertyValue(
        "--overall-label-offset-x",
      );
      const overallOffsetY = overallElement?.style.getPropertyValue(
        "--overall-label-offset-y",
      );
      let overallRect: DOMRect | null = null;
      let defaultOverallRect: DOMRect | null = null;
      if (overallElement) {
        overallRect = overallElement.getBoundingClientRect();
        overallElement.removeAttribute("data-collision-position");
        overallElement.style.removeProperty("--overall-label-offset-x");
        overallElement.style.removeProperty("--overall-label-offset-y");
        defaultOverallRect = overallElement.getBoundingClientRect();
        if (overallCollisionPosition) {
          overallElement.setAttribute(
            "data-collision-position",
            overallCollisionPosition,
          );
        }
        if (overallOffsetX) {
          overallElement.style.setProperty(
            "--overall-label-offset-x",
            overallOffsetX,
          );
        }
        if (overallOffsetY) {
          overallElement.style.setProperty(
            "--overall-label-offset-y",
            overallOffsetY,
          );
        }
      }
      const dimensionCapsule = element.querySelector<HTMLElement>(
        '[class*="dimensionBadge"]',
      );
      const dimensionCapsuleRect = dimensionCapsule?.getBoundingClientRect();
      const gridBadge = document
        .querySelector<HTMLElement>('[class*="gridBadge"]')
        ?.getBoundingClientRect();
      const unitControl = document
        .querySelector<HTMLElement>('[aria-label="Display unit"]')
        ?.getBoundingClientRect();
      const unitControlElement = document.querySelector<HTMLElement>(
        '[aria-label="Display unit"]',
      );
      const collisionPosition =
        unitControlElement?.getAttribute("data-collision-position") ?? null;
      let defaultUnitControl: DOMRect | null = null;
      if (unitControlElement) {
        unitControlElement.removeAttribute("data-collision-position");
        defaultUnitControl = unitControlElement.getBoundingClientRect();
        if (collisionPosition) {
          unitControlElement.setAttribute(
            "data-collision-position",
            collisionPosition,
          );
        }
      }
      const overlaps = (a: DOMRect, b: DOMRect) =>
        a.left < b.right &&
        a.right > b.left &&
        a.top < b.bottom &&
        a.bottom > b.top;
      const rectValues = (rect: DOMRect | null | undefined) =>
        rect
          ? {
              left: rect.left,
              top: rect.top,
              right: rect.right,
              bottom: rect.bottom,
            }
          : null;
      const overallOverlapsCapsule = Boolean(
        overallRect &&
          dimensionCapsuleRect &&
          overlaps(overallRect, dimensionCapsuleRect),
      );
      const overallOverlapsUnit = Boolean(
        overallRect && unitControl && overlaps(overallRect, unitControl),
      );
      const overallOverlapsGrid = Boolean(
        overallRect && gridBadge && overlaps(overallRect, gridBadge),
      );
      const defaultOverallCollides = Boolean(
        defaultOverallRect &&
          ((dimensionCapsuleRect &&
            overlaps(defaultOverallRect, dimensionCapsuleRect)) ||
            (defaultUnitControl &&
              overlaps(defaultOverallRect, defaultUnitControl)) ||
            (gridBadge && overlaps(defaultOverallRect, gridBadge))),
      );
      return {
        marker: {
          left: marker.left,
          top: marker.top,
          right: marker.right,
          bottom: marker.bottom,
        },
        frame: frame
          ? {
              left: frame.left,
              top: frame.top,
              right: frame.right,
              bottom: frame.bottom,
            }
          : null,
        defaultOverallCollides,
        overallCollisionPosition,
        overallOverlapsCapsule,
        overallOverlapsUnit,
        overallOverlapsGrid,
        overallRect: rectValues(overallRect),
        defaultOverallRect: rectValues(defaultOverallRect),
        unitControl: rectValues(unitControl),
        defaultUnitControl: rectValues(defaultUnitControl),
        unitControlCollisionPosition: collisionPosition,
      };
    });
    expect(
      markerLayout.frame,
      `${width}×${height} photo frame must exist`,
    ).not.toBeNull();
    if (markerLayout.frame) {
      expect(
        markerLayout.marker.left,
        `${width}×${height} label must stay inside the image`,
      ).toBeGreaterThanOrEqual(markerLayout.frame.left - 1);
      expect(
        markerLayout.marker.right,
        `${width}×${height} label must stay inside the image`,
      ).toBeLessThanOrEqual(markerLayout.frame.right + 1);
      expect(
        markerLayout.marker.top,
        `${width}×${height} label must stay inside the image`,
      ).toBeGreaterThanOrEqual(markerLayout.frame.top - 1);
      expect(
        markerLayout.marker.bottom,
        `${width}×${height} label must stay inside the image`,
      ).toBeLessThanOrEqual(markerLayout.frame.bottom + 1);
    }
    expect(
      markerLayout.unitControlCollisionPosition,
      `${width}×${height} must keep the unit selector in its default position: ${JSON.stringify(markerLayout)}`,
    ).toBeNull();
    expect(
      markerLayout.unitControl,
      `${width}×${height} must not relocate the unit selector: ${JSON.stringify(markerLayout)}`,
    ).toEqual(markerLayout.defaultUnitControl);
    if (markerLayout.defaultOverallCollides) {
      expect(
        markerLayout.overallCollisionPosition,
        `${width}×${height} blocked Overall placement must receive a collision position: ${JSON.stringify(markerLayout)}`,
      ).toBeTruthy();
      expect(
        markerLayout.overallOverlapsCapsule,
        `${width}×${height} relocated Overall must clear the dimension capsule: ${JSON.stringify(markerLayout)}`,
      ).toBe(false);
      expect(
        markerLayout.overallOverlapsUnit,
        `${width}×${height} relocated Overall must clear the unchanged unit selector: ${JSON.stringify(markerLayout)}`,
      ).toBe(false);
      expect(
        markerLayout.overallOverlapsGrid,
        `${width}×${height} relocated Overall must clear the grid badge: ${JSON.stringify(markerLayout)}`,
      ).toBe(false);
    } else {
      expect(
        markerLayout.overallCollisionPosition,
        `${width}×${height} Overall has no collision attribute when its default placement is clear: ${JSON.stringify(markerLayout)}`,
      ).toBeNull();
      expect(
        markerLayout.overallRect,
        `${width}×${height} Overall stays at its default coordinates without a collision: ${JSON.stringify(markerLayout)}`,
      ).toEqual(markerLayout.defaultOverallRect);
    }
    const unitChoice = page.getByRole("button", { name: "CM", exact: true });
    const unitChoiceBox = await unitChoice.boundingBox();
    expect(unitChoiceBox).not.toBeNull();
    await expect
      .poll(() =>
        unitChoice.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          const hit = document.elementFromPoint(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2,
          );
          return Boolean(hit && (hit === element || element.contains(hit)));
        }),
      )
      .toBe(true);
    await unitChoice.click();
    await expect(unitChoice).toHaveAttribute("aria-pressed", "true");
    await expect(artwork).toHaveAttribute("data-selected", "false");
    await artwork.dblclick();
    await expect(artwork).toHaveAttribute("data-selected", "true");
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth + 1,
      ),
      `${width}×${height} page must not overflow horizontally`,
    ).toBe(true);
    await expect
      .poll(
        () =>
          removeButton.evaluate((element) => {
            const rect = element.getBoundingClientRect();
            const hit = document.elementFromPoint(
              rect.left + rect.width / 2,
              rect.top + rect.height / 2,
            );
            return Boolean(hit && (hit === element || element.contains(hit)));
          }),
        { message: `${width}×${height} delete control must remain unobscured` },
      )
      .toBe(true);
    expectRemoveControlBoundToArtwork(
      await removeControlGeometry(page, "13"),
      `at ${width}×${height}`,
    );
    console.info(
      `Task35 responsive delete corner ${width}×${height}`,
      JSON.stringify(
        await removeButton.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          const hit = document.elementFromPoint(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2,
          );
          return {
            corner: element.getAttribute("data-remove-corner"),
            button: {
              x: rect.x,
              y: rect.y,
              width: rect.width,
              height: rect.height,
            },
            hitClassName: String((hit as HTMLElement | null)?.className ?? ""),
            hitLabel: hit?.getAttribute("aria-label") ?? null,
          };
        }),
      ),
    );
    await page.screenshot({
      path: `.scratch/mockup-editor/evaluation/task35-${width}x${height}.png`,
    });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const comparison = page.getByRole("slider", {
    name: "Before and after comparison",
  });
  await expect(comparison).toBeVisible();
  const comparisonBox = await comparison.boundingBox();
  expect(comparisonBox).not.toBeNull();
  if (comparisonBox) {
    const initialValue = Number(await comparison.getAttribute("aria-valuenow"));
    const y = comparisonBox.y + comparisonBox.height / 2;
    await page.mouse.move(comparisonBox.x + comparisonBox.width * 0.85, y);
    await page.mouse.down();
    await page.mouse.move(comparisonBox.x + comparisonBox.width * 0.7, y);
    await page.mouse.up();
    await expect
      .poll(() => comparison.getAttribute("aria-valuenow"))
      .not.toBe(String(initialValue));
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  const deleteHitTest = await page.evaluate(() => {
    const button = document.querySelector<HTMLElement>(
      '[data-artwork-remove="13"]',
    );
    const dayToggle = [
      ...document.querySelectorAll<HTMLElement>("button"),
    ].find((candidate) => candidate.textContent?.trim() === "Day");
    if (!button) return { receivesHit: false, error: "remove button missing" };
    const rect = button.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const hit = document.elementFromPoint(x, y) as HTMLElement | null;
    const box = (element: HTMLElement | null | undefined) => {
      if (!element) return null;
      const bounds = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        tag: element.tagName,
        className: String(element.className),
        ariaLabel: element.getAttribute("aria-label"),
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
        zIndex: style.zIndex,
        position: style.position,
        pointerEvents: style.pointerEvents,
      };
    };
    return {
      receivesHit: Boolean(hit && (hit === button || button.contains(hit))),
      clickPoint: { x, y },
      button: box(button),
      hit: box(hit),
      dayToggle: box(dayToggle),
    };
  });
  console.info("Task35 remove control hit-test", JSON.stringify(deleteHitTest));
  expect(
    deleteHitTest.receivesHit,
    "The selected artwork's remove corner must remain the top hit target above photo and shell controls.",
  ).toBe(true);

  await page.getByRole("button", { name: "Remove 2D artwork 1" }).click();
  await expect(artwork).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? "null"),
        `signflow:mockup-artworks:${projectId}:${signId}:${photoAId}`,
      ),
    )
    .toEqual([]);
  await expect
    .poll(() =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? "null"),
        `signflow:mockup-artworks:${projectId}:${signId}:${photoBId}`,
      ),
    )
    .toEqual([artworkBId]);

  expect(writes).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("Front view paints a viewBox-only SVG inside the measured outline", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1470, height: 900 });
  const { writes } = await installTask35Fixture(page, {
    sourceAspectArtwork: true,
    sourceAspectArtworkSvg: await readFile(
      "signflow-logo-lockup-titlecase.svg",
      "utf8",
    ),
  });
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}&photoId=${photoAId}`,
  );
  const diagram = page.getByRole("img", { name: /^Front view of / });
  const outline = diagram.locator("[data-sign-outline]");
  await expect(outline).toBeVisible();
  await diagram.screenshot({ path: testInfo.outputPath("front-view.png") });
  // A loaded SVG image and its dimension lines can both be visible in the
  // DOM while Chrome paints zero artwork pixels in the outlined rectangle.
  const { data, info } = await sharp(await outline.screenshot())
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  expect(info.width / info.height).toBeCloseTo(5.54, 0);
  const ink = [0, 0, 0, 0];
  for (let i = 0; i < data.length; i += 3) {
    if (data[i] < 80 && data[i + 1] < 80 && data[i + 2] < 80) {
      const column = Math.floor((((i / 3) % info.width) * 4) / info.width);
      ink[column] += 1;
    }
  }
  for (const count of ink)
    expect(count).toBeGreaterThan(info.width * info.height * 0.02);
  expect(writes).toEqual([]);
});

test("Composition and Night View sit between the photo actions and sign specifications", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { writes } = await installTask35Fixture(page);
  await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`);
  const actions = page.getByRole("group", { name: "Mockup actions" });
  const composition = page.getByRole("region", { name: "Composition" });
  const night = page.getByRole("region", { name: "Night View" });
  const generate = page.getByRole("button", { name: "Generate Mockup", exact: true });
  const specs = page.getByRole("region", { name: "Sign Specifications", exact: true });
  const heading = composition.getByRole("heading", { name: "Composition" });
  await expect(specs).toBeVisible();
  await expect(heading).toBeInViewport();
  await expect(generate).toBeVisible();
  for (const [width, height] of [
    [1440, 900], [1280, 720], [768, 1024], [390, 844], [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    const boxes = await Promise.all(
      [actions, composition, night, generate, specs].map((section) => section.boundingBox()),
    );
    for (let i = 1; i < boxes.length; i++) {
      const previous = boxes[i - 1]!;
      expect(previous.y + previous.height).toBeLessThanOrEqual(boxes[i]!.y + 1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: testInfo.outputPath(`cards-${width}.png`), fullPage: true });
  }
  const toggle = night.getByRole("switch", { name: "Generate night view" });
  const selected = await toggle.getAttribute("aria-checked");
  const collapse = composition.getByRole("button", { name: "Collapse", exact: true });
  await collapse.focus();
  await page.keyboard.press("Enter");
  await expect(composition).toHaveAttribute("data-expanded", "false");
  await actions.getByRole("button", { name: "Hide Editor" }).click();
  await expect(specs).toHaveCount(0);
  await expect(composition).toBeVisible();
  await expect(toggle).toBeVisible();
  await expect(generate).toBeVisible();
  await actions.getByRole("button", { name: "Show Editor" }).click();
  await expect(specs).toBeInViewport();
  await expect(composition).toHaveAttribute("data-expanded", "false");
  await expect(toggle).toHaveAttribute("aria-checked", selected!);
  expect(writes).toEqual([]);
  expect(errors).toEqual([]);
});

test("2D logo updates specifications on upload and resize without generating a mockup", async ({
  page,
}) => {
  const { writes } = await installTask35Fixture(page, {
    allowArtworkUpload: true,
    omitSavedArtworkRecord: true,
  });
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  const card = page.locator("[data-proposal-details]");
  await expect(card).toContainText("No artwork available");
  await page
    .getByLabel("Upload Artwork")
    .first()
    .setInputFiles({
      name: "logo.png",
      mimeType: "image/png",
      buffer: await sharp(staleMetadataPaddedArtworkImage()).png().toBuffer(),
    });
  const logo = page.locator('[data-artwork-id="95"]');
  await expect(logo).toBeVisible();
  await expect(page.locator("[data-overall-dimension-label]")).toContainText(
    "14.9in × 2.5in",
  );
  await expect(card).toContainText("1 ft 2.88 in W × 2.48 in H");
  await expect(card).toContainText("0.26 sq ft");
  await expect(card.locator("[data-artwork-source]")).toBeVisible();
  await expect(card.getByRole("button", { name: "Export CAD" })).toBeEnabled();
  await logo.dblclick();
  const width = page.getByRole("spinbutton", { name: "Sign width (IN)" });
  await width.fill("12");
  await width.press("Enter");
  await expect(card).toContainText("1 ft W × 2 in H");
  await expect(card).toContainText("0.17 sq ft");
  await page
    .getByRole("button", { name: "View Main storefront, photo 2" })
    .click();
  await expect(card).toContainText("1 ft 8.67 in W × 8.27 in H");
  await page
    .getByRole("button", { name: "View Main storefront, photo 1" })
    .click();
  await expect(card).toContainText("1 ft W × 2 in H");
  await page
    .getByRole("button", { name: "Remove artwork", exact: true })
    .click();
  await expect(card).toContainText("No artwork available");
  await expect(card).toContainText("Dimensions not available");
  expect(writes).toEqual(["POST /api/projects/project-assets"]);
});

test("saved mockup keeps its size and adds a card and row per extra 2D logo", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error")
      errors.push(message.text() + " " + message.location().url);
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { writes, artworkUploads } = await installTask35Fixture(page, {
    allowArtworkUpload: true,
    savedGenerationId: "56",
    jobIdOnlyReadback: true,
    restoreSavedComposition: true,
    savedArtworkPlacement: true,
  });
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  const details = page.locator("[data-proposal-details]");
  const rows = details.locator("tbody tr");
  const cards = details.getByRole("region", { name: /^Sign Specifications/ });
  await expect(details).toContainText("1 ft W × 4.8 in H");
  await expect(cards).toHaveCount(1);
  const downloadCad = async () => {
    const download = page.waitForEvent("download");
    await details.getByRole("button", { name: "Export CAD" }).click();
    return readFile(await (await download).path(), "utf8");
  };
  const update = page.getByRole("button", { name: "Update Mockup", exact: true });
  await expect(update).toBeVisible();
  const night = page.getByRole("region", { name: "Night View" });
  expect((await night.boundingBox())!.y).toBeLessThan((await update.boundingBox())!.y);
  expect((await update.boundingBox())!.y).toBeLessThan((await cards.first().boundingBox())!.y);
  const originalCad = await downloadCad();
  expect(originalCad).toContain("FRONT");
  const append = async (file: Buffer) => {
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Add another artwork" }).click();
    await (
      await chooser
    ).setFiles({ name: "another.png", mimeType: "image/png", buffer: file });
  };
  await append(await sharp(paddedArtworkImage()).png().toBuffer());
  await expect(page.locator('[data-artwork-id="13"]')).toHaveCount(0);
  const second = page.locator('[data-artwork-id="95"]');
  await expect(second).toBeVisible();
  await expect(cards).toHaveCount(2);
  await expect(rows).toHaveCount(2);
  await expect(cards.nth(1)).toContainText("7.44 in W × 2.48 in H");
  await expect(rows.nth(1)).toContainText("7.44 in");
  await append(await sharp(artworkImage()).png().toBuffer());
  await expect(cards).toHaveCount(3);
  await expect(rows).toHaveCount(3);
  await expect(cards.nth(2)).toContainText("8.27 in W × 3.31 in H");
  await expect(rows.nth(0)).toContainText("4.8 in");
  await expect(rows.nth(1)).toContainText("7.44 in");
  await expect(details.locator("[data-artwork-source]")).toHaveCount(3);
  const appendedCad = await downloadCad();
  expect(appendedCad).not.toEqual(originalCad);
  expect(appendedCad).toContain("3 ELEMENTS");
  const frontWidths = appendedCad
    .split(/\r?\n0\r?\nLINE\r?\n/)
    .slice(1)
    .flatMap((entity) => {
      const lines = entity.split(/\r?\n/);
      const fields = new Map<string, string>();
      for (
        let index = 0;
        index + 1 < lines.length && lines[index] !== "0";
        index += 2
      )
        fields.set(lines[index]!, lines[index + 1]!);
      return fields.get("8") === "FRONT" &&
        fields.get("20") === fields.get("21")
        ? [Math.abs(Number(fields.get("11")) - Number(fields.get("10")))]
        : [];
    });
  for (const expected of [12, 7.44, 8.2667])
    expect(
      frontWidths.some((width) => Math.abs(width - expected) < 0.0002),
    ).toBe(true);
  const originalViewport = page.viewportSize()!;
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(cards.nth(2)).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await details.screenshot({
      path: testInfo.outputPath(`specifications-${width}.png`),
      animations: "disabled",
    });
  }
  await page.setViewportSize(originalViewport);
  await second.evaluate((node) =>
    node.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  const third = page.locator('[data-artwork-id="96"]');
  await third.focus();
  await expect(third).toBeFocused();
  await third.press("ArrowLeft");
  await expect(rows.nth(2)).toContainText("8.27 in");
  const [box2, box3] = await Promise.all([
    second.boundingBox(),
    third.boundingBox(),
  ]);
  expect(
    Math.abs(box2!.x + box2!.width / 2 - box3!.x - box3!.width / 2),
  ).toBeGreaterThanOrEqual((box2!.width + box3!.width) / 2);
  await second.dblclick();
  const width = page.getByRole("spinbutton", { name: "Sign width (IN)" });
  await width.fill("6");
  await width.press("Enter");
  await expect(rows.nth(1)).toContainText("6 in");
  await expect(rows.nth(2)).toContainText("8.27 in");
  await page.reload();
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toContainText("6 in");
  await expect(cards).toHaveCount(3);
  await page
    .getByRole("button", { name: "Remove artwork", exact: true })
    .nth(1)
    .click();
  await expect(cards).toHaveCount(2);
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("4.8 in");
  await expect(rows.nth(1)).toContainText("8.27 in");
  expect(
    artworkUploads.map((x) => [x.mode, x.expectedCurrentGenerationId]),
  ).toEqual([
    ["keep-current-append", "56"],
    ["keep-current-append", "56"],
  ]);
  expect(writes).toEqual(Array(2).fill("POST /api/projects/project-assets"));
  expect(errors).toEqual([]);
});

test("saved text and artwork keep independent two-column specifications and fabrication drafts", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { writes } = await installTask35Fixture(page, {
    savedGenerationId: "56",
    jobIdOnlyReadback: true,
    restoreSavedComposition: true,
    savedArtworkPlacement: true,
    savedPerCardSpecifications: true,
  });
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  const details = page.locator("[data-proposal-details]");
  const cards = details.getByRole("region", { name: /^Sign Specifications/ });
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText("3 ft W × 1 ft H");
  await expect(cards.nth(0)).toContainText("Aluminum");
  await expect(cards.nth(0)).toContainText("Non-illuminated");
  await expect(cards.nth(1)).toContainText("1 ft 8 in W × 8 in H");
  await expect(cards.nth(1)).toContainText("Acrylic");
  await expect(cards.nth(1)).toContainText("Halo");
  await expect(cards.nth(1)).not.toContainText("Aluminum");
  await expect(cards.nth(1).getByRole("img", { name: "Front view of Line 1: CAFE" })).toContainText("CAFE");
  await expect(cards.nth(1).locator("[data-artwork-source]")).toHaveCount(0);
  for (const card of [cards.nth(0), cards.nth(1)]) {
    await expect(
      card.getByRole("heading", { name: "Front view", exact: true }),
    ).toBeVisible();
    await expect(
      card.getByRole("heading", { name: "Cross-section detail", exact: true }),
    ).toBeVisible();
  }
  await cards
    .nth(0)
    .getByRole("textbox", { name: "Depth (in)", exact: true })
    .fill("5");
  await cards
    .nth(0)
    .getByRole("textbox", { name: "Return material", exact: true })
    .fill("Aluminum return");
  await cards
    .nth(1)
    .getByRole("textbox", { name: "Depth (in)", exact: true })
    .fill("2");
  await cards
    .nth(1)
    .getByRole("textbox", { name: "Return material", exact: true })
    .fill("Steel return");
  await expect(cards.nth(0)).toContainText("DEPTH: 5 in");
  await expect(cards.nth(1)).toContainText("DEPTH: 2 in");
  await expect(details.locator("tbody tr")).toHaveCount(2);
  await expect(
    details.getByRole("region", { name: "Price estimate", exact: true }),
  ).toHaveCount(1);
  await page.reload();
  await expect(
    cards.nth(0).getByRole("textbox", { name: "Depth (in)", exact: true }),
  ).toHaveValue("5");
  await expect(
    cards.nth(1).getByRole("textbox", { name: "Depth (in)", exact: true }),
  ).toHaveValue("2");
  await expect(
    cards.nth(0).getByRole("textbox", { name: "Return material", exact: true }),
  ).toHaveValue("Aluminum return");
  await expect(
    cards.nth(1).getByRole("textbox", { name: "Return material", exact: true }),
  ).toHaveValue("Steel return");
  const depth = cards
    .nth(1)
    .getByRole("textbox", { name: "Depth (in)", exact: true });
  await depth.focus();
  await expect(depth).toBeFocused();
  await depth.press("Tab");
  await expect(
    cards.nth(1).getByRole("textbox", { name: "Return material", exact: true }),
  ).toBeFocused();
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await details.screenshot({
      path: testInfo.outputPath(`per-card-specifications-${width}.png`),
      animations: "disabled",
    });
  }
  expect(errors).toEqual([]);
  expect(writes).toEqual([]);
});

test("Task 45 uses loaded artwork bounds for the blue size capsule and selection", async ({
  page,
}) => {
  const { writes } = await installTask35Fixture(page, {
    staleArtworkDimensions: true,
  });

  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  const artwork = page.locator(`[data-artwork-id="13"]`);
  const artworkImageLocator = page.getByRole("img", {
    name: "2D artwork preview",
  });
  await expect(artworkImageLocator).toBeVisible();
  await expect
    .poll(() =>
      artwork.evaluate((element) => {
        const [width, height] = getComputedStyle(element)
          .aspectRatio.split("/")
          .map(Number);
        return width / height;
      }),
    )
    .toBeCloseTo(5, 4);

  await artwork.dblclick();
  await expect(artwork).toHaveAttribute("data-selected", "true");
  const visibleBounds = artwork.locator("[data-visible-artwork-bounds]");
  await expect(visibleBounds).toHaveAttribute(
    "style",
    /left: 20%; top: 25%; width: 60%; height: 50%/,
  );
  const dimensionMarker = page.getByTestId("sign-dimension-marker");
  await expect(dimensionMarker).toBeVisible();
  await expect(
    dimensionMarker.getByRole("form", { name: "Edit sign dimensions inline" }),
  ).toBeVisible();
  await page.screenshot({
    path: ".scratch/mockup-editor/evaluation/task45-visible-alpha-bounds.png",
    fullPage: true,
  });

  await page
    .getByRole("button", { name: "View Main storefront, photo 2" })
    .click();
  const secondArtwork = page.locator(`[data-artwork-id="14"]`);
  await expect(secondArtwork).toBeVisible();
  await secondArtwork.dblclick();
  await expect(secondArtwork).toHaveAttribute("data-selected", "true");
  const secondDimensionMarker = page.getByTestId("sign-dimension-marker");
  await expect(secondDimensionMarker).toBeVisible();
  await expect(
    secondDimensionMarker.getByRole("form", {
      name: "Edit sign dimensions inline",
    }),
  ).toBeVisible();

  await page
    .getByRole("button", { name: "View Main storefront, photo 1" })
    .click();
  await expect(artwork).toBeVisible();
  await artwork.dblclick();
  await expect(artwork).toHaveAttribute("data-selected", "true");
  const returnedDimensionMarker = page.getByTestId("sign-dimension-marker");
  await expect(returnedDimensionMarker).toBeVisible();
  await expect(
    returnedDimensionMarker.getByRole("form", {
      name: "Edit sign dimensions inline",
    }),
  ).toBeVisible();
  expect(writes).toEqual([]);
});

test("Task 45 uses the uploaded SVG aspect ratio instead of stale asset dimensions", async ({
  page,
}) => {
  const sourceLogoPath = process.env.TASK45_SOURCE_LOGO_PATH;
  const sourceLogoSvg = sourceLogoPath
    ? await readFile(sourceLogoPath, "utf8")
    : undefined;
  const { writes } = await installTask35Fixture(page, {
    sourceAspectArtwork: true,
    ...(sourceLogoSvg ? { sourceAspectArtworkSvg: sourceLogoSvg } : {}),
  });
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );

  const artwork = page.locator(`[data-artwork-id="13"]`);
  const artworkImage = page.getByRole("img", { name: "2D artwork preview" });
  await expect(artworkImage).toBeVisible();
  await expect
    .poll(() =>
      artwork.evaluate((element) => {
        const [width, height] = getComputedStyle(element)
          .aspectRatio.split("/")
          .map(Number);
        return width / height;
      }),
    )
    .toBeCloseTo(195 / 41, 3);

  await artwork.dblclick();
  await expect(artwork).toHaveAttribute("data-selected", "true");
  const visibleBounds = artwork.locator("[data-visible-artwork-bounds]");
  await expect(visibleBounds).toHaveAttribute(
    "style",
    /left: 0%; top: 0%; width: 100%; height: 100%/,
  );
  const dimensionMarker = page.getByTestId("sign-dimension-marker");
  await expect(dimensionMarker).toBeVisible();
  await expect(
    dimensionMarker.getByRole("form", { name: "Edit sign dimensions inline" }),
  ).toBeVisible();
  expect(writes).toEqual([]);

  for (const viewport of [
    { width: 360, height: 800 },
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1280, height: 720 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    const geometry = await page.evaluate(() => {
      const photo = document.querySelector<HTMLElement>("[data-photo-frame]");
      const artwork = document.querySelector<HTMLElement>(
        '[data-artwork-id="13"] [data-visible-artwork-bounds]',
      );
      const badge = document.querySelector<HTMLElement>(
        '[data-testid="sign-dimension-marker"]',
      );
      const overall = document.querySelector<HTMLElement>(
        "[data-overall-dimension-label]",
      );
      const unitSelector = document.querySelector<HTMLElement>(
        '[aria-label="Display unit"]',
      );
      if (!photo || !artwork || !badge || !overall || !unitSelector) {
        return {
          photo: photo ? { left: 0, right: 0, width: 0, height: 0 } : null,
          artwork: artwork ? { left: 0, right: 0, width: 0, height: 0 } : null,
          badge: badge ? { left: 0, right: 0, width: 0, height: 0 } : null,
          overall: overall ? { left: 0, top: 0, right: 0, bottom: 0 } : null,
          unitSelector: unitSelector
            ? { left: 0, top: 0, right: 0, bottom: 0 }
            : null,
        };
      }
      const rect = (element: HTMLElement) => {
        const { left, top, right, bottom, width, height } =
          element.getBoundingClientRect();
        return { left, top, right, bottom, width, height };
      };
      return {
        photo: rect(photo),
        artwork: rect(artwork),
        badge: rect(badge),
        overall: rect(overall),
        unitSelector: rect(unitSelector),
      };
    });
    expect(geometry.photo, `photo at ${viewport.width}px`).not.toBeNull();
    expect(geometry.artwork, `artwork at ${viewport.width}px`).not.toBeNull();
    expect(
      geometry.badge,
      `dimension label at ${viewport.width}px`,
    ).not.toBeNull();
    expect(
      geometry.overall,
      `Overall label at ${viewport.width}px`,
    ).not.toBeNull();
    expect(
      geometry.unitSelector,
      `unit selector at ${viewport.width}px`,
    ).not.toBeNull();
    if (
      !geometry.photo ||
      !geometry.artwork ||
      !geometry.badge ||
      !geometry.overall ||
      !geometry.unitSelector
    )
      continue;
    expect(geometry.artwork.left).toBeGreaterThanOrEqual(
      geometry.photo.left - 1,
    );
    expect(geometry.artwork.right).toBeLessThanOrEqual(
      geometry.photo.right + 1,
    );
    expect(geometry.badge.left).toBeGreaterThanOrEqual(geometry.photo.left - 1);
    expect(geometry.badge.right).toBeLessThanOrEqual(geometry.photo.right + 1);
    const overallOverlapsUnitSelector =
      geometry.overall.left < geometry.unitSelector.right &&
      geometry.overall.right > geometry.unitSelector.left &&
      geometry.overall.top < geometry.unitSelector.bottom &&
      geometry.overall.bottom > geometry.unitSelector.top;
    expect(
      overallOverlapsUnitSelector,
      `${viewport.width}px Overall label must not cover unit selector: ${JSON.stringify(geometry)}`,
    ).toBe(false);
    expect(geometry.artwork.width / geometry.artwork.height).toBeCloseTo(
      195 / 41.359375,
      2,
    );
    const dimensionRect = await artwork
      .getByTestId("sign-dimension-marker")
      .boundingBox();
    const visibleLogoRect = await visibleBounds.boundingBox();
    expect(dimensionRect).not.toBeNull();
    expect(visibleLogoRect).not.toBeNull();
    for (const control of [
      page.getByRole("button", { name: "Cleanup", exact: true }),
      page.getByRole("button", { name: "Original", exact: true }),
      page.getByRole("button", { name: "Day", exact: true }),
      page.getByRole("button", { name: "Night", exact: true }),
      page.getByRole("button", { name: "Group", exact: true }),
    ]) {
      const controlRect = await control.boundingBox();
      expect(controlRect).not.toBeNull();
      if (!controlRect || !dimensionRect || !visibleLogoRect) continue;
      const overlapsCapsule =
        dimensionRect.x < controlRect.x + controlRect.width &&
        dimensionRect.x + dimensionRect.width > controlRect.x &&
        dimensionRect.y < controlRect.y + controlRect.height &&
        dimensionRect.y + dimensionRect.height > controlRect.y;
      const overlapsLogo =
        visibleLogoRect.x < controlRect.x + controlRect.width &&
        visibleLogoRect.x + visibleLogoRect.width > controlRect.x &&
        visibleLogoRect.y < controlRect.y + controlRect.height &&
        visibleLogoRect.y + visibleLogoRect.height > controlRect.y;
      const controlName = (await control.textContent())?.trim() ?? "control";
      expect(
        overlapsCapsule || overlapsLogo,
        `${viewport.width}px ${controlName} overlaps artwork UI: ${JSON.stringify({ dimensionRect, visibleLogoRect, controlRect })}`,
      ).toBe(false);
    }
    for (const labelText of ["Before", "After"]) {
      const labelRect = await page
        .getByText(labelText, { exact: true })
        .boundingBox();
      expect(labelRect).not.toBeNull();
      if (!labelRect) continue;
      for (const control of [
        page.getByRole("button", { name: "Cleanup", exact: true }),
        page.getByRole("button", { name: "Original", exact: true }),
        page.getByRole("button", { name: "Day", exact: true }),
        page.getByRole("button", { name: "Night", exact: true }),
        page.getByRole("button", { name: "Group", exact: true }),
      ]) {
        const controlRect = await control.boundingBox();
        expect(controlRect).not.toBeNull();
        if (!controlRect) continue;
        const overlapsLabel =
          labelRect.x < controlRect.x + controlRect.width &&
          labelRect.x + labelRect.width > controlRect.x &&
          labelRect.y < controlRect.y + controlRect.height &&
          labelRect.y + labelRect.height > controlRect.y;
        expect(
          overlapsLabel,
          `${viewport.width}px card controls must not cover the ${labelText} note`,
        ).toBe(false);
      }
    }
    await page.screenshot({
      path: `.scratch/mockup-editor/evaluation/task45-user-logo-selection-${viewport.width}.png`,
      fullPage: true,
    });
  }
});

test("Task 41 keeps all photo action labels on one row at supported viewports", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const writes: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const fixture = await installTask35Fixture(page);
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) {
      writes.push(`${request.method()} ${new URL(request.url()).pathname}`);
      await route.abort("blockedbyclient");
      return;
    }
    await route.fallback();
  });
  await page.emulateMedia({ reducedMotion: "reduce" });

  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(
      `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
    );

    const actionBar = page.getByRole("group", { name: "Mockup actions" });
    await expect(actionBar).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await actionBar.scrollIntoViewIfNeeded();
    await expect(actionBar.locator("button")).toHaveCount(8);
    expect(
      await actionBar
        .locator("button")
        .evaluateAll((buttons) =>
          buttons.map((button) => (button as HTMLButtonElement).disabled),
        ),
    ).toEqual([false, false, false, false, false, false, false, false]);
    const measurements = await actionBar
      .locator("button")
      .evaluateAll((buttons) =>
        buttons.map((button) => {
          const element = button as HTMLButtonElement;
          const label = element.querySelector("span:not([aria-hidden='true'])");
          const buttonBox = element.getBoundingClientRect();
          const labelBox = label?.getBoundingClientRect();
          return {
            text: element.innerText.trim().replace(/\s+/g, " "),
            left: buttonBox.left,
            right: buttonBox.right,
            top: buttonBox.top,
            bottom: buttonBox.bottom,
            labelLeft: labelBox?.left ?? null,
            labelRight: labelBox?.right ?? null,
            labelTop: labelBox?.top ?? null,
            labelBottom: labelBox?.bottom ?? null,
            scrollWidth: element.scrollWidth,
            clientWidth: element.clientWidth,
            transitionDuration: getComputedStyle(element).transitionDuration,
            whiteSpace: label ? getComputedStyle(label).whiteSpace : null,
            iconVisible: [
              ...element.querySelectorAll("svg, [aria-hidden='true']"),
            ].some((icon) => getComputedStyle(icon).display !== "none"),
          };
        }),
      );
    expect(measurements.map(({ text }) => text)).toEqual([
      "Download",
      "Close Deal",
      "Share",
      "Build Proposal",
      "Hide Editor",
      "Refine",
      "New Mockup",
      "Delete",
    ]);
    expect(
      await actionBar.evaluate((element) => element.scrollWidth),
    ).toBeLessThanOrEqual(
      await actionBar.evaluate((element) => element.clientWidth),
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      `${width}px page must not overflow horizontally`,
    ).toBeLessThanOrEqual(width);
    for (const item of measurements) {
      expect(
        item.top,
        `${width}px ${item.text} stays on the same action row`,
      ).toBe(measurements[0].top);
      expect(item.whiteSpace).toBe("nowrap");
      for (const duration of item.transitionDuration.split(",")) {
        const milliseconds =
          parseFloat(duration) * (duration.trim().endsWith("ms") ? 1 : 1000);
        expect(milliseconds).toBeLessThanOrEqual(0.01);
      }
      if (width < 768) expect(item.iconVisible).toBe(false);
      expect(
        item.labelLeft,
        `${width}px ${item.text} left edge`,
      ).toBeGreaterThanOrEqual(item.left);
      expect(
        item.labelRight,
        `${width}px ${item.text} right edge`,
      ).toBeLessThanOrEqual(item.right);
      expect(
        item.labelTop,
        `${width}px ${item.text} stays in toolbar row`,
      ).toBeGreaterThanOrEqual(item.top);
      expect(
        item.labelBottom,
        `${width}px ${item.text} stays in toolbar row`,
      ).toBeLessThanOrEqual(item.bottom);
      expect(
        item.scrollWidth,
        `${width}px ${item.text} fits its button`,
      ).toBeLessThanOrEqual(item.clientWidth);
    }
    const buttons = actionBar.locator("button");
    await buttons.first().focus();
    await page.keyboard.press("Shift+Tab");
    for (let index = 0; index < measurements.length; index += 1) {
      await page.keyboard.press("Tab");
      const button = buttons.nth(index);
      await expect(button).toBeFocused();
      expect(
        await button.evaluate((element) => {
          const style = getComputedStyle(element);
          return (
            element.matches(":focus-visible") &&
            style.outlineStyle !== "none" &&
            parseFloat(style.outlineWidth) > 0
          );
        }),
        `${width}px ${measurements[index].text} has a visible keyboard focus`,
      ).toBe(true);
      await page.keyboard.press("Enter");
      if (measurements[index].text === "Build Proposal") {
        await expect(page).toHaveURL(
          new RegExp(
            `/projects/${projectId}/proposal\\?signId=${signId}&photoId=${photoAId}$`,
          ),
        );
        await page.goBack();
        await expect(actionBar).toBeVisible();
        await actionBar.getByRole("button", { name: "Build Proposal" }).focus();
      }
    }
    expect(writes).toEqual([]);
    expect(fixture.writes).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    await page.screenshot({
      path: `.scratch/mockup-editor/evaluation/task41-contract-2026-11-16/toolbar-${width}x${height}.png`,
    });
  }
});

async function shrinkCropSelection(page: Page) {
  const selection = page.getByTestId("artwork-crop-selection");
  const before = await selection.boundingBox();
  const handle = page.getByRole("button", { name: "Resize crop right" });
  const handleBox = await handle.boundingBox();
  expect(before).not.toBeNull();
  expect(handleBox).not.toBeNull();
  if (!before || !handleBox) return;
  const start = {
    x: handleBox.x + handleBox.width / 2,
    y: handleBox.y + handleBox.height / 2,
  };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x - 36, start.y, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(() =>
      selection.evaluate((element) => (element as HTMLElement).style.width),
    )
    .not.toBe(`${before.width}px`);
}

async function shrinkCropSelectionBottom(page: Page) {
  const selection = page.getByTestId("artwork-crop-selection");
  const before = await selection.boundingBox();
  const handle = page.getByRole("button", {
    name: "Resize crop bottom",
    exact: true,
  });
  const handleBox = await handle.boundingBox();
  expect(before).not.toBeNull();
  expect(handleBox).not.toBeNull();
  if (!before || !handleBox) return;
  const start = {
    x: handleBox.x + handleBox.width / 2,
    y: handleBox.y + handleBox.height / 2,
  };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x, start.y - 24, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(() =>
      selection.evaluate((element) => (element as HTMLElement).style.height),
    )
    .not.toBe(`${before.height}px`);
}

async function offsetCropSelection(page: Page) {
  const selection = page.getByTestId("artwork-crop-selection");
  const before = await selection.boundingBox();
  expect(before).not.toBeNull();
  if (!before) return;
  const start = {
    x: before.x + before.width / 2,
    y: before.y + before.height / 2,
  };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 10, start.y + 8, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(() =>
      selection.evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        return `${bounds.x},${bounds.y}`;
      }),
    )
    .not.toBe(`${before.x},${before.y}`);
}

test("Task 43 crops artwork, saves only to the selected photo, and cancel discards edits", async ({
  page,
}) => {
  const { writes, artworkUploads, artworkUploadFiles } =
    await installTask35Fixture(page, {
      allowArtworkUpload: true,
    });
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  const placementKey = `signflow:mockup-artwork-placement:${projectId}:${photoAId}`;
  await page.evaluate((key) => {
    window.localStorage.setItem(
      key,
      JSON.stringify({ "13": { x: 0.42, y: 0.33, width: 0.5 } }),
    );
  }, placementKey);

  const cropButton = page.getByRole("button", { name: "Crop artwork" });
  await cropButton.click();
  const dialog = page.getByRole("dialog", { name: "Edit Artwork" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByAltText("Artwork to crop")).toHaveAttribute(
    "crossorigin",
    "anonymous",
  );
  await expect(
    dialog.getByRole("button", { name: "Apply Crop" }),
  ).toBeDisabled();
  await expect(
    dialog.getByRole("button", { name: "Remove Background" }),
  ).toBeEnabled();
  await expect(
    dialog.getByRole("button", { name: "Reset Crop" }),
  ).toBeEnabled();
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    const layout = await dialog.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      return {
        left: bounds.left,
        right: bounds.right,
        top: bounds.top,
        bottom: bounds.bottom,
        viewportWidth: document.documentElement.clientWidth,
        viewportHeight: document.documentElement.clientHeight,
        pageWidth: document.documentElement.scrollWidth,
      };
    });
    expect(
      layout.left,
      `${width}x${height}: dialog stays in viewport`,
    ).toBeGreaterThanOrEqual(0);
    expect(
      layout.right,
      `${width}x${height}: dialog stays in viewport`,
    ).toBeLessThanOrEqual(width + 1);
    expect(
      layout.top,
      `${width}x${height}: dialog stays in viewport`,
    ).toBeGreaterThanOrEqual(0);
    expect(
      layout.bottom,
      `${width}x${height}: dialog stays in viewport`,
    ).toBeLessThanOrEqual(height + 1);
    expect(
      layout.pageWidth,
      `${width}x${height}: page has no horizontal overflow`,
    ).toBeLessThanOrEqual(layout.viewportWidth + 1);
    for (const label of [
      "Apply Crop",
      "Remove Background",
      "Reset Crop",
      "Cancel",
    ]) {
      await expect(dialog.getByRole("button", { name: label })).toBeVisible();
    }
    await page.screenshot({
      path: `.scratch/mockup-editor/evaluation/task43-crop-${width}x${height}.png`,
    });
  }
  await shrinkCropSelection(page);

  const rightCropHandle = page.getByRole("button", {
    name: "Resize crop right",
  });
  const selectionBeforeKeyboardResize = await page
    .getByTestId("artwork-crop-selection")
    .boundingBox();
  expect(selectionBeforeKeyboardResize).not.toBeNull();
  await rightCropHandle.focus();
  await page.keyboard.press("ArrowLeft");
  const selectionAfterKeyboardResize = await page
    .getByTestId("artwork-crop-selection")
    .boundingBox();
  expect(selectionAfterKeyboardResize).not.toBeNull();
  expect(selectionAfterKeyboardResize!.x).toBeCloseTo(
    selectionBeforeKeyboardResize!.x,
    0,
  );
  expect(selectionAfterKeyboardResize!.width).toBeLessThan(
    selectionBeforeKeyboardResize!.width,
  );

  const croppedWidth = await page
    .getByTestId("artwork-crop-selection")
    .evaluate((element) => (element as HTMLElement).style.width);
  await dialog.getByRole("button", { name: "Reset Crop" }).click();
  await expect
    .poll(() =>
      page
        .getByTestId("artwork-crop-selection")
        .evaluate((element) => (element as HTMLElement).style.width),
    )
    .not.toBe(croppedWidth);
  await shrinkCropSelection(page);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  expect(artworkUploads).toEqual([]);
  await expect(cropButton).toBeFocused();

  await cropButton.click();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(artworkUploads).toEqual([]);
  await expect(cropButton).toBeFocused();

  await cropButton.click();
  await dialog.getByRole("button", { name: "Close artwork editor" }).click();
  await expect(dialog).toBeHidden();
  expect(artworkUploads).toEqual([]);
  await expect(cropButton).toBeFocused();

  await cropButton.click();
  await shrinkCropSelection(page);
  await shrinkCropSelectionBottom(page);
  await offsetCropSelection(page);
  const expectedCropBounds = await dialog.evaluate((element) => {
    const stage = element.querySelector<HTMLElement>(
      '[data-testid="artwork-crop-stage"]',
    );
    const selection = element.querySelector<HTMLElement>(
      '[data-testid="artwork-crop-selection"]',
    );
    const image = element.querySelector<HTMLImageElement>(
      'img[alt="Artwork to crop"]',
    );
    if (!stage || !selection || !image) return null;
    const stageRect = stage.getBoundingClientRect();
    const selectionRect = selection.getBoundingClientRect();
    const scale = Math.min(
      stage.clientWidth / image.naturalWidth,
      stage.clientHeight / image.naturalHeight,
    );
    const imageWidth = image.naturalWidth * scale;
    const imageHeight = image.naturalHeight * scale;
    const imageLeft = (stage.clientWidth - imageWidth) / 2;
    const imageTop = (stage.clientHeight - imageHeight) / 2;
    const normalizedX =
      (selectionRect.left - stageRect.left - imageLeft) / imageWidth;
    const normalizedY =
      (selectionRect.top - stageRect.top - imageTop) / imageHeight;
    const normalizedWidth = selectionRect.width / imageWidth;
    const normalizedHeight = selectionRect.height / imageHeight;
    const clamp = (value: number) => Math.min(1, Math.max(0, value));
    const left = Math.min(
      image.naturalWidth - 1,
      Math.floor(clamp(normalizedX) * image.naturalWidth),
    );
    const top = Math.min(
      image.naturalHeight - 1,
      Math.floor(clamp(normalizedY) * image.naturalHeight),
    );
    const right = Math.max(
      left + 1,
      Math.min(
        image.naturalWidth,
        Math.ceil(clamp(normalizedX + normalizedWidth) * image.naturalWidth),
      ),
    );
    const bottom = Math.max(
      top + 1,
      Math.min(
        image.naturalHeight,
        Math.ceil(clamp(normalizedY + normalizedHeight) * image.naturalHeight),
      ),
    );
    return {
      left,
      top,
      width: right - left,
      height: bottom - top,
    };
  });
  expect(expectedCropBounds).not.toBeNull();
  expect(expectedCropBounds!.left).toBeGreaterThan(0);
  expect(expectedCropBounds!.top).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Apply Crop" }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => artworkUploads.length).toBe(1);
  expect(artworkUploads[0]).toMatchObject({
    mode: "replace-assignment",
    projectId,
    signId,
    photoVersionId: photoAId,
    expectedCurrentGenerationId: "",
    replaceArtworkVersionId: "13",
    imagePng: true,
  });
  expect(writes).toEqual(["POST /api/projects/project-assets"]);
  expect(artworkUploadFiles).toHaveLength(1);
  const cropped = await sharp(artworkUploadFiles[0]!)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  expect(cropped.info).toMatchObject({
    width: expectedCropBounds!.width,
    height: expectedCropBounds!.height,
    channels: 4,
  });
  const croppedPixel = (x: number, y: number) => {
    const offset = (y * cropped.info.width + x) * cropped.info.channels;
    return [...cropped.data.subarray(offset, offset + cropped.info.channels)];
  };
  expect(croppedPixel(5, 5), "crop preserves its white background").toEqual([
    255, 255, 255, 255,
  ]);
  expect(croppedPixel(40, 40), "crop preserves the circular logo mark").toEqual(
    [17, 17, 17, 255],
  );
  expect(croppedPixel(100, 40), "crop preserves the lettering").toEqual([
    17, 17, 17, 255,
  ]);
  expect(croppedPixel(cropped.info.width - 2, 40)).toEqual([17, 17, 17, 255]);
  expect(
    croppedPixel(22 - expectedCropBounds!.left, 40 - expectedCropBounds!.top),
    "nonzero horizontal and vertical crop origin maps back to the source logo",
  ).toEqual([17, 17, 17, 255]);
  expect(
    croppedPixel(40 - expectedCropBounds!.left, 22 - expectedCropBounds!.top),
    "nonzero vertical crop origin maps back to the source logo",
  ).toEqual([17, 17, 17, 255]);
  await expect(page.locator('[data-artwork-id="95"]')).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? "{}"),
        placementKey,
      ),
    )
    .toMatchObject({ "95": { x: 0.42, y: 0.33, width: 0.5 } });

  await page
    .getByRole("button", { name: "View Main storefront, photo 2" })
    .click();
  await expect(page.locator('[data-artwork-id="14"]')).toBeVisible();
  await expect(page.locator('[data-artwork-id="95"]')).toHaveCount(0);
  await page
    .getByRole("button", { name: "View Main storefront, photo 1" })
    .click();
  await expect(page.locator('[data-artwork-id="95"]')).toBeVisible();

  await page.reload();
  await expect(page.locator('[data-artwork-id="95"]')).toBeVisible();
  await page
    .getByRole("button", { name: "View Main storefront, photo 2" })
    .click();
  await expect(page.locator('[data-artwork-id="14"]')).toBeVisible();
  await expect(page.locator('[data-artwork-id="95"]')).toHaveCount(0);
  await page
    .getByRole("button", { name: "View Main storefront, photo 1" })
    .click();
  await expect(page.locator('[data-artwork-id="95"]')).toBeVisible();
  expect(artworkUploads).toHaveLength(1);
  expect(writes).toEqual(["POST /api/projects/project-assets"]);
});

test("Task 43 keeps the old artwork after a failed save and supports cancel or safe retry", async ({
  page,
}) => {
  const { writes, artworkUploads } = await installTask35Fixture(page, {
    allowArtworkUpload: true,
  });
  let failedRequests = 0;
  let postAttempts = 0;
  await page.route("**/api/projects/project-assets", async (route) => {
    if (route.request().method() === "POST") {
      postAttempts += 1;
      if (failedRequests < 2) {
        failedRequests += 1;
        await route.abort();
        return;
      }
    }
    await route.fallback();
  });

  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  const cropButton = page.getByRole("button", { name: "Crop artwork" });
  const oldArtwork = page.locator('[data-artwork-id="13"]');
  const newArtwork = page.locator('[data-artwork-id="95"]');

  const openAndApply = async () => {
    await cropButton.click();
    const dialog = page.getByRole("dialog", { name: "Edit Artwork" });
    await shrinkCropSelection(page);
    await dialog.getByRole("button", { name: "Apply Crop" }).click();
    await expect(dialog.getByRole("alert")).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Retry save" }),
    ).toBeVisible();
    await expect(oldArtwork).toBeVisible();
    await expect(newArtwork).toHaveCount(0);
    await expect(dialog).toBeVisible();
  };

  await openAndApply();
  expect(artworkUploads).toEqual([]);
  expect(writes).toEqual([]);
  await page
    .getByRole("dialog", { name: "Edit Artwork" })
    .getByRole("button", { name: "Cancel" })
    .click();
  await expect(page.getByRole("dialog", { name: "Edit Artwork" })).toBeHidden();
  await expect(oldArtwork).toBeVisible();
  await expect(newArtwork).toHaveCount(0);

  await openAndApply();
  await page
    .getByRole("dialog", { name: "Edit Artwork" })
    .getByRole("button", { name: "Retry save" })
    .click();
  await expect(page.getByRole("dialog", { name: "Edit Artwork" })).toBeHidden();
  await expect(newArtwork).toBeVisible();
  await expect(oldArtwork).toHaveCount(0);
  expect(postAttempts).toBe(3);
  expect(failedRequests).toBe(2);
  expect(artworkUploads).toHaveLength(1);
  expect(artworkUploads[0]).toMatchObject({
    mode: "replace-assignment",
    photoVersionId: photoAId,
    replaceArtworkVersionId: "13",
  });
  expect(writes).toEqual(["POST /api/projects/project-assets"]);
});

test("Task 43 asks before replacing artwork that has an active saved 3D mockup", async ({
  page,
}) => {
  const generationId = "85";
  const { artworkUploads } = await installTask35Fixture(page, {
    allowArtworkUpload: true,
    savedGenerationId: generationId,
    jobIdOnlyReadback: true,
  });
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  await expect(
    page.getByRole("button", { name: "Adjust 3D sign position and size" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Crop artwork" }).click();
  await shrinkCropSelection(page);
  await page.getByRole("button", { name: "Apply Crop" }).click();

  const confirmation = page.getByRole("alertdialog", {
    name: "Replace saved mockup",
  });
  await expect(confirmation).toBeVisible();
  await expect(
    confirmation.getByRole("button", { name: "Keep Current Mockup" }),
  ).toBeVisible();
  expect(artworkUploads).toEqual([]);
  await confirmation
    .getByRole("button", { name: "Keep Current Mockup" })
    .click();
  await expect(confirmation).toHaveCount(0);
  await expect(
    page.getByRole("dialog", { name: "Edit Artwork" }),
  ).toBeVisible();
  expect(artworkUploads).toEqual([]);

  await page.getByRole("button", { name: "Apply Crop" }).click();
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole("button", { name: "Replace Artwork" }).click();
  await expect(page.getByRole("dialog", { name: "Edit Artwork" })).toBeHidden();
  await expect.poll(() => artworkUploads.length).toBe(1);
  expect(artworkUploads[0]).toMatchObject({
    mode: "replace-assignment",
    photoVersionId: photoAId,
    expectedCurrentGenerationId: generationId,
    replaceArtworkVersionId: "13",
    imagePng: true,
  });
  await expect(
    page.getByRole("button", { name: "Adjust 3D sign position and size" }),
  ).toHaveCount(0);
});

test("Task 44 restores saved Composition and legacy Artwork per photo", async ({
  page,
}) => {
  const { writes } = await installTask35Fixture(page, {
    savedGenerationId: "86",
    legacyArtwork: true,
    restoreSavedComposition: true,
  });
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );

  const composition = page.locator('section[aria-label="Composition"]');
  await expect(composition).toHaveAttribute("data-expanded", "true");
  await expect(
    composition.getByText("Add artwork or text to start building your sign"),
  ).toHaveCount(0);
  await expect(
    composition.getByRole("button", { name: "Dimensional Letters" }),
  ).toBeVisible();
  await expect(
    composition.getByRole("button", { name: "Aluminum" }),
  ).toBeVisible();
  await expect(
    composition.getByRole("button", { name: "Flush Mount" }),
  ).toBeVisible();
  await expect(
    composition.getByRole("button", { name: "Non-illuminated" }),
  ).toBeVisible();
  await expect(
    composition.getByRole("switch", { name: "Face fabrication" }),
  ).toHaveAttribute("aria-checked", "true");
  await expect(
    composition.getByRole("textbox", { name: "Face color", exact: true }),
  ).toHaveValue("#123456");
  await expect(
    page.getByRole("switch", { name: "Generate night view" }),
  ).toHaveAttribute("aria-checked", "false");
  await expect(
    composition.getByRole("button", { name: "Crop artwork" }),
  ).toBeVisible();

  await page
    .getByRole("button", { name: "View Main storefront, photo 2" })
    .click();
  await expect(
    composition.getByRole("button", { name: "Channel Letters" }),
  ).toBeVisible();
  await expect(
    composition.getByRole("button", { name: "Crop artwork" }),
  ).toBeVisible();

  await page
    .getByRole("button", { name: "View Main storefront, photo 1" })
    .click();
  await expect(
    composition.getByRole("button", { name: "Dimensional Letters" }),
  ).toBeVisible();
  await expect(
    composition.getByRole("button", { name: "Crop artwork" }),
  ).toBeVisible();
  expect(writes).toEqual([]);
});

test("Task 44 shows saved sign attributes when its Artwork record is missing", async ({
  page,
}) => {
  const { writes } = await installTask35Fixture(page, {
    savedGenerationId: "86",
    restoreSavedComposition: true,
    omitSavedArtworkRecord: true,
  });
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );

  const composition = page.locator('section[aria-label="Composition"]');
  await expect(composition).toHaveAttribute("data-expanded", "true");
  await expect(
    composition.getByText("Add artwork or text to start building your sign"),
  ).toHaveCount(0);
  await expect(
    composition.getByRole("button", { name: "Dimensional Letters" }),
  ).toBeVisible();
  await expect(
    composition.getByRole("button", { name: "Aluminum" }),
  ).toBeVisible();
  await expect(
    composition.getByRole("button", { name: "Flush Mount" }),
  ).toBeVisible();
  await expect(
    composition.getByRole("button", { name: "Non-illuminated" }),
  ).toBeVisible();
  await expect(
    composition.getByRole("switch", { name: "Face fabrication" }),
  ).toHaveAttribute("aria-checked", "true");
  await expect(
    composition.getByRole("textbox", { name: "Face color", exact: true }),
  ).toHaveValue("#123456");
  await expect(
    page.getByRole("switch", { name: "Generate night view" }),
  ).toHaveAttribute("aria-checked", "false");
  expect(writes).toEqual([]);
});

test("Task 43 removes edge-connected background and saves the result as PNG", async ({
  page,
}) => {
  const { writes, artworkUploads, artworkUploadFiles } =
    await installTask35Fixture(page, {
      allowArtworkUpload: true,
    });
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  await page.getByRole("button", { name: "Crop artwork" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit Artwork" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Remove Background" }).click();
  await expect(dialog).toBeHidden();
  expect(artworkUploads).toHaveLength(1);
  expect(artworkUploads[0]).toMatchObject({
    mode: "replace-assignment",
    photoVersionId: photoAId,
    replaceArtworkVersionId: "13",
    imagePng: true,
    expectedCurrentGenerationId: "",
  });
  expect(artworkUploadFiles).toHaveLength(1);
  const decoded = await sharp(artworkUploadFiles[0]!)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  expect(decoded.info).toMatchObject({ width: 200, height: 80, channels: 4 });
  const alphaAt = (x: number, y: number) =>
    decoded.data[(y * decoded.info.width + x) * decoded.info.channels + 3];
  expect(alphaAt(0, 0), "edge-connected white background is transparent").toBe(
    0,
  );
  expect(
    alphaAt(40, 40),
    "foreground logo mark remains opaque",
  ).toBeGreaterThan(0);
  expect(
    alphaAt(100, 40),
    "foreground lettering remains opaque",
  ).toBeGreaterThan(0);
  expect(artworkUploads).toHaveLength(1);
  expect(writes).toEqual(["POST /api/projects/project-assets"]);
});

for (const viewport of [
  { width: 360, height: 800 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
])
  test(`Task 127 crops then removes an interior remnant at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const browserErrors: string[] = [];
    page.on("pageerror", (error) => browserErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") browserErrors.push(message.text());
    });
    const { artworkUploads, artworkUploadFiles } = await installTask35Fixture(
      page,
      {
        allowArtworkUpload: true,
        sourceAspectArtwork: true,
        sourceAspectArtworkSvg: transparentArtworkWithResidual(),
      },
    );
    await page.goto(
      `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
    );
    await page.getByRole("button", { name: "Crop artwork" }).click();
    const dialog = page.getByRole("dialog", { name: "Edit Artwork" });
    await expect(dialog).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    expect(
      await dialog.evaluate((element) =>
        element.contains(document.activeElement),
      ),
    ).toBe(true);
    await shrinkCropSelection(page);
    await dialog.getByRole("button", { name: "Apply Crop" }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => artworkUploads.length).toBe(1);

    await page.getByRole("button", { name: "Crop artwork" }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Remove Background" }).click();
    await expect(
      dialog.getByText(/Click an unwanted background remnant/),
    ).toBeVisible();
    const selection = await dialog
      .getByTestId("artwork-crop-selection")
      .boundingBox();
    expect(selection).not.toBeNull();
    if (!selection) return;
    await page.mouse.click(
      selection.x + selection.width * 0.15,
      selection.y + selection.height * 0.35,
    );
    await expect(
      dialog.getByAltText("Preview of background removal"),
    ).toBeVisible();
    expect(artworkUploads).toHaveLength(1);
    await dialog.getByRole("button", { name: "Save removal" }).click();
    await expect(dialog).toBeHidden();
    expect(artworkUploads).toHaveLength(2);

    const output = await sharp(artworkUploadFiles[1]!)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const alphaAt = (x: number, y: number) =>
      output.data[(y * output.info.width + x) * 4 + 3];
    expect(alphaAt(25, 25), "selected gray remnant is transparent").toBe(0);
    expect(alphaAt(100, 30), "white artwork survives").toBe(255);
    expect(browserErrors).toEqual([]);
  });

test("Task 35 frames the visible logo and opens its inline dimensions on double-click", async ({
  page,
}) => {
  const { writes } = await installTask35Fixture(page, {
    alphaPaddedArtwork: true,
  });
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  const artwork = page.locator('[data-artwork-id="13"]');
  const visibleBounds = artwork.locator("[data-visible-artwork-bounds]");
  await expect(artwork).toBeVisible();
  await expect
    .poll(() =>
      visibleBounds.evaluate((element) => {
        const style = (element as HTMLElement).style;
        return [style.left, style.top, style.width, style.height];
      }),
    )
    .toEqual(["20%", "25%", "60%", "50%"]);

  const artworkBox = await artwork.boundingBox();
  const visibleBox = await visibleBounds.boundingBox();
  expect(artworkBox).not.toBeNull();
  expect(visibleBox).not.toBeNull();
  expect(Math.abs(visibleBox!.width - artworkBox!.width * 0.6)).toBeLessThan(2);
  expect(Math.abs(visibleBox!.height - artworkBox!.height * 0.5)).toBeLessThan(
    2,
  );

  await artwork.dblclick({
    position: { x: artworkBox!.width / 2, y: artworkBox!.height / 2 },
  });
  await expect(artwork).toHaveAttribute("data-selected", "true");
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(artwork).toHaveAttribute("data-selected", "true");
    await expect(
      page.getByRole("spinbutton", { name: "Sign width (IN)" }),
    ).toBeVisible();
    await expect(visibleBounds).toHaveCSS("border-color", "rgb(14, 165, 233)");
    await expect
      .poll(async () => {
        const outer = await artwork.boundingBox();
        const visible = await visibleBounds.boundingBox();
        if (!outer || !visible) return Number.POSITIVE_INFINITY;
        return Math.max(
          Math.abs(visible.width - outer.width * 0.6),
          Math.abs(visible.height - outer.height * 0.5),
        );
      })
      .toBeLessThan(2);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      ),
      `${width}x${height} page must not overflow horizontally`,
    ).toBe(true);
    await page.screenshot({
      path: `.scratch/mockup-editor/evaluation/task35-alpha-${width}x${height}.png`,
    });
  }
  await expect(
    page.getByRole("button", { name: "Remove 2D artwork 1" }),
  ).toBeVisible();
  expect(writes).toEqual([]);
});

test("flat sizing accepts independent calibrated dimensions and preserves unedited axes", async ({page}) => {
  const {writes} = await installTask35Fixture(page);
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`);
  const layer = page.locator('[data-artwork-id="13"]');
  const frame = layer.locator("[data-visible-artwork-bounds]");
  const toolbar = page.getByRole("toolbar", {name:"Sign editing"});
  const signType = toolbar.getByLabel("Sign type", {exact:true});
  await frame.click();
  await signType.selectOption("Banner (Beta)");
  const marker = page.getByRole("button", {name:"Estimated sign dimensions. Double-click to edit inline."});
  const width = page.getByLabel("Sign width (IN)");
  const height = page.getByLabel("Sign height (IN)");
  await marker.dblclick();
  await width.fill("20");
  await height.fill("12");
  await height.press("Enter");
  await expect(layer).toHaveCSS("height", /.+px/);
  const check = async (w:number, h:number) => {
    await expect.poll(async () => layer.evaluate(node => [
      Number.parseFloat(node.style.width),
      Number.parseFloat(node.style.height),
    ])).toEqual([w, h]);
    const box = (await frame.boundingBox())!;
    const image = (await layer.getByAltText("2D artwork preview", {exact:true}).boundingBox())!;
    expect(Math.abs(image.width-box.width)).toBeLessThan(1);
    expect(Math.abs(image.height-box.height)).toBeLessThan(1);
  };
  await check(50,40);
  await marker.dblclick();
  await height.fill("6");
  await height.press("Enter");
  await check(50,20);
  await marker.dblclick();
  await width.fill("16");
  await width.press("Enter");
  await check(40,20);
  await page.reload();
  await check(40,20);
  await frame.click();
  await signType.selectOption("Channel Letters");
  await expect.poll(async () => layer.evaluate(node=>node.style.height)).toBe("");
  expect(writes).toEqual([]);
});
