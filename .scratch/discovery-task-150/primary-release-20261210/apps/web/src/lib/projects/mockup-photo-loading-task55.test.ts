import { describe, expect, it } from "vitest";
import {
  handleMockupWorkspace,
  type MockupHttpDependencies,
} from "./mockup-http";
import { mockupWorkspaceFromApi } from "./mockup-read-model";
import { reuseWorkspaceDisplayUrls } from "./mockup-workspace-display";
import type { MockupGenerationJob } from "./mockup-generation-client";

const photoHash = "a".repeat(64);
const dayHash = "d".repeat(64);
const nightHash = "e".repeat(64);
const unusedHash = "f".repeat(64);
const signedUrl = (hash: string, width: number) =>
  `https://storage.example/storage/v1/render/image/sign/project-assets/7/${hash}?width=${width}`;

function workspace() {
  return {
    projectId: "42",
    organizationId: "7",
    assetThumbnailUrls: { [unusedHash]: signedUrl(unusedHash, 128) },
    signs: [
      {
        id: "8",
        name: "Storefront",
        photos: [
          {
            id: "72",
            cleanupSessionId: null,
            activeCleanupVersionId: null,
            content_hash: photoHash,
            mime_type: "image/jpeg",
            width_pixels: 2400,
            height_pixels: 1600,
            created_at: "2026-11-14T00:00:00Z",
          },
        ],
        measurements: [],
        artworks: [],
        cleanups: [],
        concepts: [],
        generatedMockups: [
          {
            photoVersionId: "72",
            activeCleanupVersionId: null,
            latestJobId: "88",
            latestStatus: "SUCCEEDED",
            latestCreatedAt: "2026-11-14T00:00:00Z",
            currentJobId: "88",
            currentCleanupVersionId: null,
            currentAt: "2026-11-14T00:00:00Z",
            dayAsset: {
              contentHash: dayHash,
              mimeType: "image/png",
              widthPixels: 2400,
              heightPixels: 1600,
              createdAt: "2026-11-14T00:00:00Z",
            },
            nightAsset: {
              contentHash: nightHash,
              mimeType: "image/png",
              widthPixels: 2400,
              heightPixels: 1600,
              createdAt: "2026-11-14T00:00:00Z",
            },
          },
        ],
      },
    ],
  };
}

describe("task 55 authorized photo renditions", () => {
  it("signs every thumbnail but only the selected photo's large renditions", async () => {
    const value = workspace();
    value.signs[0]!.photos.push({
      ...value.signs[0]!.photos[0]!,
      id: "73",
      content_hash: unusedHash,
    });
    const calls: Array<{ assetHash: string; width: number }> = [];
    const response = await handleMockupWorkspace(
      new Request("https://signflow.test/api/projects/42/mockup", {
        headers: {
          "x-mockup-display-scope": "selected",
          "x-mockup-sign-id": "8",
          "x-mockup-photo-id": "73",
        },
      }),
      "42",
      {
        verifiedActorUserId: async () => "user-1",
        findActiveMembership: async () => ({
          organizationId: "7",
          actorUserId: "user-1",
          role: "owner",
        }),
        port: {
          loadWorkspace: async () => value,
          recordAsset: async () => {
            throw new Error("No writes");
          },
          applyCommand: async () => {
            throw new Error("No writes");
          },
        },
        createDisplayAssetUrl: async (input) => {
          calls.push({
            assetHash: input.assetHash,
            width: input.transform.width,
          });
          return signedUrl(input.assetHash, input.transform.width);
        },
      },
    );
    expect(response.status).toBe(200);
    expect(calls.filter((call) => call.width === 1600)).toEqual([
      { assetHash: unusedHash, width: 1600 },
    ]);
    expect(
      calls.filter((call) => call.width === 128).map((call) => call.assetHash),
    ).toEqual([photoHash, unusedHash]);
    const body = await response.json();
    expect(Object.keys(body.workspace.assetDisplayUrls)).toEqual([unusedHash]);
  });

  it("bounds large-image signing independently of the project photo count", async () => {
    const value = workspace();
    const photos = value.signs[0]!.photos;
    for (let index = 1; index < 100; index++)
      photos.push({
        ...photos[0]!,
        id: String(72 + index),
        content_hash: index.toString(16).padStart(64, "0"),
      });
    const calls: Array<{ hash: string; width: number }> = [];
    const response = await handleMockupWorkspace(
      new Request("https://signflow.test/api/projects/42/mockup", {
        headers: {
          "x-mockup-display-scope": "selected",
          "x-mockup-sign-id": "999",
          "x-mockup-photo-id": "999",
        },
      }),
      "42",
      {
        verifiedActorUserId: async () => "user-1",
        findActiveMembership: async () => ({
          organizationId: "7",
          actorUserId: "user-1",
          role: "owner",
        }),
        port: {
          loadWorkspace: async () => value,
          recordAsset: async () => {
            throw new Error("No writes");
          },
          applyCommand: async () => {
            throw new Error("No writes");
          },
        },
        createDisplayAssetUrl: async (input) => {
          calls.push({ hash: input.assetHash, width: input.transform.width });
          return signedUrl(input.assetHash, input.transform.width);
        },
      },
    );
    expect(response.status).toBe(200);
    expect(calls.filter((entry) => entry.width === 128)).toHaveLength(100);
    expect(
      calls.filter((entry) => entry.width === 1600).map((entry) => entry.hash),
    ).toEqual([photoHash, dayHash, nightHash]);
  });
  it("keeps a loaded saved rendition only when the job, base and content hash match", () => {
    const model = mockupWorkspaceFromApi({
      ...workspace(),
      assetDisplayUrls: { [dayHash]: signedUrl(dayHash, 1600) },
    });
    const summary = model.signs[0]!.generatedMockups![0]!;
    const job: MockupGenerationJob = {
      id: "88",
      status: "SUCCEEDED",
      cleanupVersionId: null,
      dayUrl: `/api/projects/42/assets/${dayHash}`,
      nightUrl: null,
      errorCode: null,
    };
    expect(reuseWorkspaceDisplayUrls(job, summary).dayUrl).toBe(
      signedUrl(dayHash, 1600),
    );
    expect(
      reuseWorkspaceDisplayUrls(job, summary, signedUrl(dayHash, 1600)).dayUrl,
    ).toBe(summary.dayAsset!.fallbackAssetUrl);
    for (const different of [
      { ...job, id: "89" },
      { ...job, cleanupVersionId: "22" },
      { ...job, dayUrl: `/api/projects/42/assets/${unusedHash}` },
      { ...job, status: "MANUAL_REVIEW" as const },
    ]) {
      expect(reuseWorkspaceDisplayUrls(different, summary).dayUrl).toBe(
        different.dayUrl,
      );
    }
  });
  it("returns direct thumbnails and current saved 3D renditions in one authorized workspace read", async () => {
    const events: string[] = [];
    const dependencies: MockupHttpDependencies = {
      verifiedActorUserId: async () => {
        events.push("actor");
        return "user-1";
      },
      findActiveMembership: async () => {
        events.push("membership");
        return { organizationId: "7", actorUserId: "user-1", role: "owner" };
      },
      port: {
        loadWorkspace: async () => {
          events.push("workspace");
          return workspace();
        },
        recordAsset: async () => {
          throw new Error("No writes");
        },
        applyCommand: async () => {
          throw new Error("No writes permitted");
        },
      },
      createDisplayAssetUrl: async (input) => {
        events.push(`${input.assetHash}:${input.transform.width}`);
        expect(input.organizationId).toBe("7");
        expect(input.expiresIn).toBe(600);
        return signedUrl(input.assetHash, input.transform.width);
      },
    };
    const response = await handleMockupWorkspace(
      new Request("https://signflow.test/api/projects/42/mockup"),
      "42",
      dependencies,
    );
    const body = await response.json();
    const model = mockupWorkspaceFromApi(body.workspace);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(events.slice(0, 3)).toEqual(["actor", "membership", "workspace"]);
    expect(events.slice(3).sort()).toEqual(
      [
        `${photoHash}:1600`,
        `${photoHash}:128`,
        `${dayHash}:1600`,
        `${nightHash}:1600`,
      ].sort(),
    );
    expect(body.workspace.assetThumbnailUrls).toEqual({
      [photoHash]: signedUrl(photoHash, 128),
    });
    expect(model.signs[0]?.photos[0]).toMatchObject({
      thumbnailUrl: signedUrl(photoHash, 128),
    });
    expect(model.signs[0]?.generatedMockups?.[0]?.dayAsset).toMatchObject({
      assetUrl: signedUrl(dayHash, 1600),
      fallbackAssetUrl: `/api/projects/42/assets/${dayHash}?variant=display`,
    });
  });

  it("does not sign a saved image from a different photo or Cleanup version", async () => {
    for (const mismatch of ["photo", "cleanup"] as const) {
      const value = workspace();
      const generation = value.signs[0]!.generatedMockups[0]!;
      if (mismatch === "photo") generation.photoVersionId = "73";
      else Object.assign(generation, { currentCleanupVersionId: "22" });
      const hashes: string[] = [];
      const response = await handleMockupWorkspace(
        new Request("https://signflow.test/api/projects/42/mockup"),
        "42",
        {
          verifiedActorUserId: async () => "user-1",
          findActiveMembership: async () => ({
            organizationId: "7",
            actorUserId: "user-1",
            role: "owner",
          }),
          port: {
            loadWorkspace: async () => value,
            recordAsset: async () => {
              throw new Error("No writes");
            },
            applyCommand: async () => {
              throw new Error("No writes");
            },
          },
          createDisplayAssetUrl: async (input) => {
            hashes.push(input.assetHash);
            return signedUrl(input.assetHash, input.transform.width);
          },
        },
      );
      expect(response.status).toBe(200);
      expect(hashes).toEqual([photoHash, photoHash]);
    }
  });

  it("rejects malformed thumbnail URLs and preserves the authorized proxy when signing fails", async () => {
    const value = workspace();
    const response = await handleMockupWorkspace(
      new Request("https://signflow.test/api/projects/42/mockup"),
      "42",
      {
        verifiedActorUserId: async () => "user-1",
        findActiveMembership: async () => ({
          organizationId: "7",
          actorUserId: "user-1",
          role: "owner",
        }),
        port: {
          loadWorkspace: async () => value,
          recordAsset: async () => {
            throw new Error("No writes");
          },
          applyCommand: async () => {
            throw new Error("No writes");
          },
        },
        createDisplayAssetUrl: async (input) => {
          if (input.transform.width === 128)
            throw new Error("Signing unavailable");
          return signedUrl(input.assetHash, input.transform.width);
        },
      },
    );
    const body = await response.json();
    expect(body.workspace.assetThumbnailUrls ?? {}).toEqual({});
    const model = mockupWorkspaceFromApi({
      ...value,
      assetThumbnailUrls: { [photoHash]: "https://example.com/untrusted.jpg" },
    });
    expect(model.signs[0]?.photos[0]?.thumbnailUrl).toBeUndefined();
  });
});
