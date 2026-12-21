import { describe, expect, it } from "vitest";

import { currentCoreMeasurementForPhoto } from "../../../app/projects/[projectId]/survey-status-model";
import { mockupWorkspaceFromApi } from "./mockup-read-model";

describe("mockupWorkspaceFromApi", () => {
  it("reads a saved review candidate separately without inventing an accepted current pointer", () => {
    const hash = "f".repeat(64);
    const workspace = mockupWorkspaceFromApi({
      projectId: "12",
      organizationId: "4",
      signs: [
        {
          id: "7",
          name: "Main",
          photos: [],
          measurements: [],
          artworks: [],
          cleanups: [],
          concepts: [],
          generatedMockups: [
            {
              photoVersionId: "21",
              activeCleanupVersionId: null,
              latestJobId: "111",
              latestStatus: "MANUAL_REVIEW",
              latestCreatedAt: "2026-12-14T04:00:00Z",
              currentJobId: null,
              currentCleanupVersionId: null,
              currentAt: null,
              dayAsset: null,
              nightAsset: null,
              available: {
                jobId: "111",
                status: "MANUAL_REVIEW",
                cleanupVersionId: null,
                createdAt: "2026-12-14T04:01:00Z",
                faceColor: null,
                dayAsset: {
                  contentHash: hash,
                  mimeType: "image/png",
                  widthPixels: 1200,
                  heightPixels: 800,
                  createdAt: "2026-12-14T04:01:00Z",
                },
                nightAsset: null,
              },
            },
          ],
        },
      ],
    });
    const generation = workspace.signs[0]!.generatedMockups![0]!;
    expect(generation.currentJobId).toBeNull();
    expect(generation.dayAsset).toBeNull();
    expect(generation.available).toMatchObject({
      jobId: "111",
      status: "MANUAL_REVIEW",
      dayAsset: { hash, assetUrl: `/api/projects/12/assets/${hash}` },
    });
  });
  it("normalizes persisted versions and uses the authenticated asset route", () => {
    const hash = "a".repeat(64);
    const workspace = mockupWorkspaceFromApi({
      projectId: "12",
      organizationId: "4",
      signs: [
        {
          id: "7",
          name: "Main storefront",
          photos: [
            {
              id: 21,
              stateVersion: 7,
              content_hash: hash,
              mime_type: "image/png",
              width_pixels: 1200,
              height_pixels: 800,
              created_at: "2026-09-21T00:00:00Z",
            },
          ],
          measurements: [
            {
              id: 22,
              photo_version_id: 21,
              accuracy: "FIELD_CALIBRATED",
              pixels_per_inch: 10,
              real_length_inches: 120,
              verification_error_percent: 1.2,
              created_at: "2026-09-21T00:01:00Z",
            },
          ],
          artworks: [
            {
              id: "23",
              photo_version_id: "21",
              content_hash: "c".repeat(64),
              mime_type: "image/svg+xml",
              width_pixels: null,
              height_pixels: null,
              created_at: "2026-09-21T00:02:00Z",
            },
          ],
          cleanups: [],
          concepts: [],
        },
      ],
    });

    expect(workspace.signs[0]?.photos[0]).toMatchObject({
      id: "21",
      stateVersion: 7,
      widthPixels: 1200,
      assetUrl: `/api/projects/12/assets/${hash}`,
    });
    expect(workspace.signs[0]?.measurements[0]?.accuracy).toBe(
      "FIELD_CALIBRATED",
    );
    expect(workspace.signs[0]?.artworks[0]).toMatchObject({
      id: "23",
      photoVersionId: "21",
    });
    expect(workspace.imageCleanup).toBeNull();
  });

  it("exposes project-scoped display proxy fallbacks while preserving signed image URLs", () => {
    const photoHash = "f".repeat(64);
    const activeCleanupHash = "1".repeat(64);
    const historicalCleanupHash = "2".repeat(64);
    const signedPhotoUrl =
      "https://storage.example/storage/v1/render/image/sign/project-assets/4/photo";
    const signedCleanupUrl =
      "https://storage.example/storage/v1/render/image/sign/project-assets/4/cleanup";
    const workspace = mockupWorkspaceFromApi({
      projectId: "42",
      organizationId: "4",
      assetDisplayUrls: {
        [photoHash]: signedPhotoUrl,
        [activeCleanupHash]: signedCleanupUrl,
      },
      signs: [
        {
          id: "7",
          name: "Main storefront",
          photos: [
            {
              id: "91",
              cleanupSessionId: "101",
              activeCleanupVersionId: "201",
              content_hash: photoHash,
              mime_type: "image/jpeg",
              width_pixels: 2400,
              height_pixels: 1600,
              created_at: "2026-10-30T00:00:00Z",
            },
          ],
          measurements: [],
          artworks: [
            {
              id: "93",
              photo_version_id: "91",
              content_hash: "3".repeat(64),
              mime_type: "image/png",
              width_pixels: 800,
              height_pixels: 300,
              created_at: "2026-10-30T00:02:00Z",
            },
          ],
          cleanups: [
            {
              id: "201",
              photo_version_id: "91",
              status: "SUCCEEDED",
              clean_plate_hash: activeCleanupHash,
              created_at: "2026-10-30T00:03:00Z",
              sessionOwned: true,
            },
            {
              id: "200",
              status: "SUCCEEDED",
              clean_plate_hash: historicalCleanupHash,
              created_at: "2026-10-29T00:03:00Z",
              sessionOwned: true,
            },
            {
              id: "199",
              status: "FAILED",
              clean_plate_hash: null,
              created_at: "2026-10-28T00:03:00Z",
              sessionOwned: true,
            },
          ],
          concepts: [],
        },
      ],
    });

    expect(workspace.signs[0]?.photos[0]).toMatchObject({
      assetUrl: signedPhotoUrl,
      fallbackAssetUrl: `/api/projects/42/assets/${photoHash}?variant=display`,
    });
    expect(workspace.signs[0]?.artworks[0]?.fallbackAssetUrl).toBeUndefined();
    expect(workspace.signs[0]?.cleanups).toEqual([
      expect.objectContaining({
        id: "201",
        photoVersionId: "91",
        assetUrl: signedCleanupUrl,
        fallbackAssetUrl: `/api/projects/42/assets/${activeCleanupHash}?variant=display`,
      }),
      expect.objectContaining({
        id: "200",
        assetUrl: `/api/projects/42/assets/${historicalCleanupHash}`,
        fallbackAssetUrl: null,
      }),
      expect.objectContaining({
        id: "199",
        assetUrl: null,
        fallbackAssetUrl: null,
      }),
    ]);
  });

  it("hydrates generated Day/Night assets through the authorized project asset route", () => {
    const dayHash = "4".repeat(64);
    const nightHash = "5".repeat(64);
    const workspace = mockupWorkspaceFromApi({
      projectId: "42",
      organizationId: "4",
      signs: [
        {
          id: "7",
          name: "Main storefront",
          photos: [],
          measurements: [],
          artworks: [],
          cleanups: [],
          concepts: [],
          generatedMockups: [
            {
              photoVersionId: "91",
              activeCleanupVersionId: "201",
              latestJobId: "301",
              latestStatus: "SUCCEEDED",
              latestCreatedAt: "2026-11-01T00:01:00Z",
              currentJobId: "301",
              currentCleanupVersionId: "201",
              currentAt: "2026-11-01T00:02:00Z",
              dayAsset: {
                contentHash: dayHash,
                mimeType: "image/png",
                widthPixels: 1200,
                heightPixels: 800,
                createdAt: "2026-11-01T00:02:00Z",
              },
              nightAsset: {
                contentHash: nightHash,
                mimeType: "image/png",
                widthPixels: 1200,
                heightPixels: 800,
                createdAt: "2026-11-01T00:02:00Z",
              },
            },
          ],
        },
      ],
    });

    expect(workspace.signs[0]?.generatedMockups?.[0]).toMatchObject({
      currentJobId: "301",
      dayAsset: {
        hash: dayHash,
        assetUrl: `/api/projects/42/assets/${dayHash}`,
      },
      nightAsset: {
        hash: nightHash,
        assetUrl: `/api/projects/42/assets/${nightHash}`,
      },
    });
  });

  it("keeps each Cleanup pointer attached to its own Survey photo", () => {
    const hash = "e".repeat(64);
    const workspace = mockupWorkspaceFromApi({
      projectId: "12",
      organizationId: "4",
      signs: [
        {
          id: "7",
          name: "Main storefront",
          photos: [
            {
              id: "31",
              cleanupSessionId: "101",
              activeCleanupVersionId: "201",
              content_hash: hash,
              mime_type: "image/jpeg",
              width_pixels: 800,
              height_pixels: 600,
              created_at: "2026-10-24T00:00:00Z",
            },
            {
              id: "32",
              cleanupSessionId: "102",
              activeCleanupVersionId: null,
              content_hash: hash,
              mime_type: "image/jpeg",
              width_pixels: 800,
              height_pixels: 600,
              created_at: "2026-10-24T00:01:00Z",
            },
          ],
          measurements: [],
          artworks: [],
          cleanups: [],
          concepts: [],
        },
      ],
    });

    expect(
      workspace.signs[0]?.photos.map((photo) => ({
        id: photo.id,
        cleanupSessionId: photo.cleanupSessionId,
        activeCleanupVersionId: photo.activeCleanupVersionId,
      })),
    ).toEqual([
      { id: "31", cleanupSessionId: "101", activeCleanupVersionId: "201" },
      { id: "32", cleanupSessionId: "102", activeCleanupVersionId: null },
    ]);
  });

  it("rejects malformed or cross-project-shaped projections", () => {
    expect(() => mockupWorkspaceFromApi({ projectId: "x", signs: [] })).toThrow(
      "MOCKUP_WORKSPACE_INVALID",
    );
    expect(() =>
      mockupWorkspaceFromApi({
        projectId: "12",
        organizationId: "4",
        signs: [{ id: "7" }],
      }),
    ).toThrow("MOCKUP_WORKSPACE_INVALID");
  });

  it("preserves the root Survey photo id and unverified measurement state", () => {
    const hash = "b".repeat(64);
    const workspace = mockupWorkspaceFromApi({
      projectId: "12",
      organizationId: "4",
      signs: [
        {
          id: "7",
          name: "Main",
          photos: [
            {
              id: "31",
              originalPhotoVersionId: "21",
              content_hash: hash,
              mime_type: "image/jpeg",
              width_pixels: 800,
              height_pixels: 600,
              created_at: "2026-10-04T00:00:00Z",
            },
          ],
          measurements: [
            {
              id: "22",
              photo_version_id: "31",
              accuracy: "CALIBRATION_REVIEW_REQUIRED",
              pixels_per_inch: 10,
              real_length_inches: 120,
              verification_error_percent: null,
              dimensionKind: "WIDTH",
              coreMeasurement: true,
              created_at: "2026-10-04T00:01:00Z",
            },
          ],
          artworks: [],
          cleanups: [],
          concepts: [],
        },
      ],
    });
    expect(workspace.signs[0].photos[0].originalPhotoVersionId).toBe("21");
    expect(
      workspace.signs[0].measurements[0].verificationErrorPercent,
    ).toBeNull();
    expect(workspace.signs[0].measurements[0]).toMatchObject({
      dimensionKind: "WIDTH",
      coreMeasurement: true,
      realLengthInches: 120,
    });
    expect(
      currentCoreMeasurementForPhoto(workspace.signs[0], "31"),
    ).toMatchObject({
      accuracy: "CALIBRATION_REVIEW_REQUIRED",
      dimensionKind: "WIDTH",
      coreMeasurement: true,
    });
  });

  it("rejects malformed Survey readiness metadata without changing legacy measurement compatibility", () => {
    const hash = "d".repeat(64);
    const workspace = (measurement: Record<string, unknown>) => ({
      projectId: "12",
      organizationId: "4",
      signs: [
        {
          id: "7",
          name: "Main",
          photos: [
            {
              id: "31",
              content_hash: hash,
              mime_type: "image/jpeg",
              width_pixels: 800,
              height_pixels: 600,
              created_at: "2026-10-04T00:00:00Z",
            },
          ],
          measurements: [
            {
              id: "22",
              photo_version_id: "31",
              accuracy: "CALIBRATION_REVIEW_REQUIRED",
              pixels_per_inch: 10,
              real_length_inches: 120,
              verification_error_percent: null,
              created_at: "2026-10-04T00:01:00Z",
              ...measurement,
            },
          ],
          artworks: [],
          cleanups: [],
          concepts: [],
        },
      ],
    });

    expect(() =>
      mockupWorkspaceFromApi(
        workspace({
          dimensionKind: "DEPTH",
          coreMeasurement: true,
        }),
      ),
    ).toThrow("MOCKUP_WORKSPACE_INVALID");
    expect(() =>
      mockupWorkspaceFromApi(
        workspace({
          dimensionKind: "WIDTH",
          coreMeasurement: "yes",
        }),
      ),
    ).toThrow("MOCKUP_WORKSPACE_INVALID");

    expect(
      mockupWorkspaceFromApi(workspace({})).signs[0].measurements[0],
    ).toMatchObject({ dimensionKind: null, coreMeasurement: false });
  });

  it("preserves Survey photo counts across the workspace refetch that follows Restore", () => {
    const hash = "c".repeat(64);
    const workspace = mockupWorkspaceFromApi({
      projectId: "12",
      organizationId: "4",
      surveyPhotoCounts: {
        activePhotos: 3,
        measuredPhotos: 2,
        coreMeasuredPhotos: 1,
      },
      signs: [
        {
          id: "7",
          name: "Main",
          photos: [
            {
              id: "31",
              originalPhotoVersionId: "21",
              content_hash: hash,
              mime_type: "image/jpeg",
              width_pixels: 800,
              height_pixels: 600,
              created_at: "2026-10-04T00:00:00Z",
            },
          ],
          measurements: [],
          artworks: [],
          cleanups: [],
          concepts: [],
        },
      ],
    });

    expect(workspace.surveyPhotoCounts).toEqual({
      activePhotos: 3,
      measuredPhotos: 2,
      coreMeasuredPhotos: 1,
    });
  });
});
