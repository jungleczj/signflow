import { describe, expect, it, vi } from "vitest";

import {
  handleCleanupJob,
  type CleanupJobDependencies,
} from "./cleanup-job";

const photoHash = "a".repeat(64);
const outputHash = "b".repeat(64);
const mask = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x20, 0x00, 0x00, 0x00, 0x12,
]);

function dependencies(): CleanupJobDependencies & {
  completed: Array<Readonly<Record<string, unknown>>>;
} {
  const completed: Array<Readonly<Record<string, unknown>>> = [];
  return {
    completed,
    traceId: () => "trace-cleanup",
    capability: () => ({
      available: true,
      code: "READY",
      primary: "FLUX Fill",
      fallback: "Gemini Image",
    }),
    verifiedActorUserId: async () => "user-1",
    findActiveMembership: async () => ({
      organizationId: "7",
      actorUserId: "user-1",
      role: "owner",
    }),
    loadWorkspace: async () => ({
      projectId: "41",
      organizationId: "7",
      signs: [
        {
          id: "12",
          name: "Storefront",
          photos: [
            {
              id: "91",
              content_hash: photoHash,
              mime_type: "image/png",
              width_pixels: 32,
              height_pixels: 18,
              created_at: "2026-09-23T00:00:00.000Z",
            },
          ],
          measurements: [],
          artworks: [],
          cleanups: [],
          concepts: [],
        },
      ],
    }),
    requestCleanup: async () => ({ artifactId: "301", replayed: false }),
    loadPhotoBytes: async () => new Uint8Array([1, 2, 3]),
    executeProvider: async () => new Uint8Array([9, 8, 7]),
    verifyOutput: async () => true,
    hashBytes: async () => outputHash,
    storeResult: async () => "CREATED",
    async completeCleanup(input) {
      completed.push(input);
    },
  };
}

function request(): Request {
  const form = new FormData();
  form.set("signId", "12");
  form.set("photoVersionId", "91");
  form.set("removeMask", JSON.stringify({ x: 0.2, y: 0.2, width: 0.3, height: 0.2 }));
  form.set("keepMask", JSON.stringify({ outside: true }));
  form.set("mask", new File([mask], "remove-mask.png", { type: "image/png" }));
  return new Request("https://signflow.test/api/projects/41/mockup/cleanup", {
    method: "POST",
    headers: { "idempotency-key": "cleanup-1" },
    body: form,
  });
}

describe("real storefront cleanup job", () => {
  it("persists the provider result before marking the cleanup successful", async () => {
    const deps = dependencies();
    const response = await handleCleanupJob(request(), "41", deps);

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      cleanupVersionId: "301",
      status: "SUCCEEDED",
      traceId: "trace-cleanup",
    });
    expect(deps.completed).toEqual([
      {
        cleanupVersionId: "301",
        status: "RUNNING",
        cleanPlateHash: null,
        objectPath: null,
        traceId: "trace-cleanup",
      },
      {
        cleanupVersionId: "301",
        status: "QA_PENDING",
        cleanPlateHash: null,
        objectPath: null,
        traceId: "trace-cleanup",
      },
      {
        cleanupVersionId: "301",
        status: "SUCCEEDED",
        cleanPlateHash: outputHash,
        objectPath: `7/project-assets/${outputHash}`,
        traceId: "trace-cleanup",
      },
    ]);
  });

  it("fails closed before creating a job when the evaluated executor is unavailable", async () => {
    const deps = dependencies();
    deps.capability = () => ({
      available: false,
      code: "AI_MODEL_EVALUATION_REQUIRED",
      primary: "FLUX Fill",
      fallback: "Gemini Image",
    });
    deps.requestCleanup = vi.fn(deps.requestCleanup);

    const response = await handleCleanupJob(request(), "41", deps);

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      code: "AI_MODEL_EVALUATION_REQUIRED",
      traceId: "trace-cleanup",
    });
    expect(deps.requestCleanup).not.toHaveBeenCalled();
  });

  it("marks a queued cleanup failed when the provider does not return an accepted result", async () => {
    const deps = dependencies();
    deps.executeProvider = async () => {
      throw new Error("FLUX_FILL_TIMEOUT");
    };

    const response = await handleCleanupJob(request(), "41", deps);

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      code: "CLEANUP_PROVIDER_FAILED",
      traceId: "trace-cleanup",
    });
    expect(deps.completed).toEqual([
      {
        cleanupVersionId: "301",
        status: "RUNNING",
        cleanPlateHash: null,
        objectPath: null,
        traceId: "trace-cleanup",
      },
      {
        cleanupVersionId: "301",
        status: "FAILED",
        cleanPlateHash: null,
        objectPath: null,
        traceId: "trace-cleanup",
      },
    ]);
  });

  it("rejects provider output that changes protected pixels", async () => {
    const deps = dependencies();
    deps.verifyOutput = async () => false;

    const response = await handleCleanupJob(request(), "41", deps);

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      code: "CLEANUP_QA_REJECTED",
      traceId: "trace-cleanup",
    });
    expect(deps.completed).toEqual([
      {
        cleanupVersionId: "301",
        status: "RUNNING",
        cleanPlateHash: null,
        objectPath: null,
        traceId: "trace-cleanup",
      },
      {
        cleanupVersionId: "301",
        status: "QA_PENDING",
        cleanPlateHash: null,
        objectPath: null,
        traceId: "trace-cleanup",
      },
      {
        cleanupVersionId: "301",
        status: "REJECTED",
        cleanPlateHash: null,
        objectPath: null,
        traceId: "trace-cleanup",
      },
    ]);
  });
});
