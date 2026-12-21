import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  handleCleanupPreview,
  type CleanupPreviewHttpDependencies,
} from "./cleanup-preview-http";
import { CleanupPreviewError } from "./cleanup-preview";
import { createCleanupPreviewContinuationStore } from "./cleanup-preview-continuation";

const image = new File([new Uint8Array([1, 2, 3])], "photo.png", {
  type: "image/png",
});
const workspace = {
  projectId: "41",
  organizationId: "7",
  signId: "12",
  photoVersionId: "91",
  sourceCurrent: true,
};

const continuation = {
  imageHash: createHash("sha256")
    .update(new Uint8Array([1, 2, 3]))
    .digest("hex"),
  polygon: [
    { x: 0.2, y: 0.3 },
    { x: 0.8, y: 0.3 },
    { x: 0.8, y: 0.7 },
    { x: 0.2, y: 0.7 },
  ],
  marginPx: 20,
  detection: {
    label: "Storefront sign",
    confidence: 0.9,
    context: "a painted wall above a window",
  },
  score: { seamJump: 3, toneStep: 2, texture: 0.8 },
};

function deps(): CleanupPreviewHttpDependencies {
  let nextId = 0;
  return {
    previewAvailable: true,
    verifiedActorUserId: vi.fn(async () => "actor"),
    findActiveMembership: vi.fn(async () => ({
      organizationId: "7",
      actorUserId: "actor",
      role: "owner",
    })),
    loadWorkspace: vi.fn(async () => workspace),
    continuationStore: createCleanupPreviewContinuationStore({
      createId: () => `continuation-${++nextId}`,
    }),
    runPreview: vi.fn(async () => ({
      png: new Uint8Array([4, 5, 6]),
      width: 20,
      height: 20,
      detection: { label: "Storefront sign", confidence: 0.9, context: null },
      models: { detect: "gemini-detect", fill: "gemini-image" },
      continuation,
      qa: {
        outsideChangedPixels: 0 as const,
        maskCoverage: 0.1,
        maskMarginPx: 2,
        withinLimits: true,
        fillAttempts: 1,
        seamJump: 0,
        toneStep: 0,
        texture: 1,
      },
    })),
    runRefine: vi.fn(async () => ({
      png: new Uint8Array([7, 8, 9]),
      width: 20,
      height: 20,
      detection: continuation.detection,
      models: { detect: "gemini-detect", fill: "gemini-image" },
      continuation: { ...continuation, marginPx: 35 },
      qa: {
        outsideChangedPixels: 0 as const,
        maskCoverage: 0.2,
        maskMarginPx: 35,
        withinLimits: true,
        fillAttempts: 1,
        seamJump: 0,
        toneStep: 0,
        texture: 1,
      },
    })),
    traceId: () => "trace-preview",
  };
}

function request(options?: {
  action?: "DETECT" | "REFINE";
  continuationId?: string;
  goal?: string;
  image?: File;
}): Request {
  const form = new FormData();
  form.set("signId", "12");
  form.set("photoVersionId", "91");
  form.set("image", options?.image ?? image);
  if (options?.action) form.set("action", options.action);
  if (options?.continuationId)
    form.set("continuationId", options.continuationId);
  if (options?.goal) form.set("goal", options.goal);
  return new Request(
    "http://localhost:3000/api/projects/41/mockup/cleanup-preview",
    {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        "idempotency-key": "preview-once",
      },
      body: form,
    },
  );
}

describe("Cleanup preview HTTP", () => {
  it("authorizes the active project photo and returns a temporary result without issuing a database command", async () => {
    const d = deps();
    const response = await handleCleanupPreview(request(), "41", d);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(d.loadWorkspace).toHaveBeenCalledWith("actor", "41", "12", "91");
    expect(d.runPreview).toHaveBeenCalledTimes(1);
    expect(body.preview).toMatchObject({
      width: 20,
      height: 20,
      detection: { label: "Storefront sign" },
      qa: { withinLimits: true, outsideChangedPixels: 0 },
      models: { detect: "gemini-detect", fill: "gemini-image" },
    });
    expect(body.preview.imageBase64).toBe("BAUG");
    expect(body.preview.continuationId).toBeTypeOf("string");
    expect(JSON.stringify(body.preview)).not.toContain("polygon");
  });

  it("refines an authorized preview with the server-held mask and rotates its opaque continuation id", async () => {
    const d = deps();
    const original = await handleCleanupPreview(request(), "41", d);
    const originalBody = await original.json();
    const firstId = originalBody.preview.continuationId as string;
    const refined = await handleCleanupPreview(
      request({
        action: "REFINE",
        continuationId: firstId,
        goal: "REMOVE_RESIDUAL",
      }),
      "41",
      d,
    );
    const refinedBody = await refined.json();

    expect(refined.status).toBe(200);
    expect(d.runPreview).toHaveBeenCalledTimes(1);
    expect(d.runRefine).toHaveBeenCalledTimes(1);
    expect(d.runRefine).toHaveBeenCalledWith(
      new Uint8Array([1, 2, 3]),
      "image/png",
      continuation,
      "REMOVE_RESIDUAL",
      expect.any(AbortSignal),
    );
    expect(refinedBody.preview).toMatchObject({
      imageBase64: "BwgJ",
      detection: { label: "Storefront sign" },
      qa: { maskMarginPx: 35 },
    });
    expect(refinedBody.preview.continuationId).toBe("continuation-2");
    expect(
      d.continuationStore!.read(firstId, {
        actorUserId: "actor",
        organizationId: "7",
        projectId: "41",
        signId: "12",
        photoVersionId: "91",
      }),
    ).toBe(null);
  });

  it("rejects a continuation from a different actor before invoking Gemini", async () => {
    const d = deps();
    const original = await handleCleanupPreview(request(), "41", d);
    const { preview } = await original.json();
    d.verifiedActorUserId = async () => "other-actor";
    d.findActiveMembership = async () => ({
      organizationId: "7",
      actorUserId: "other-actor",
      role: "owner",
    });

    const response = await handleCleanupPreview(
      request({
        action: "REFINE",
        continuationId: preview.continuationId,
        goal: "REMOVE_RESIDUAL",
      }),
      "41",
      d,
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      code: "CLEANUP_PREVIEW_CONTINUATION_EXPIRED",
    });
    expect(d.runRefine).not.toHaveBeenCalled();
  });

  it("rejects a changed source image instead of applying old detection geometry", async () => {
    const d = deps();
    const original = await handleCleanupPreview(request(), "41", d);
    const { preview } = await original.json();
    const changedImage = new File([new Uint8Array([9, 9, 9])], "photo.png", {
      type: "image/png",
    });

    const response = await handleCleanupPreview(
      request({
        action: "REFINE",
        continuationId: preview.continuationId,
        goal: "REMOVE_RESIDUAL",
        image: changedImage,
      }),
      "41",
      d,
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      code: "CLEANUP_SOURCE_STALE",
    });
    expect(d.runRefine).not.toHaveBeenCalled();
  });

  it("does not invoke Gemini for an unauthenticated request", async () => {
    const d = deps();
    d.verifiedActorUserId = async () => null;
    const response = await handleCleanupPreview(request(), "41", d);
    expect(response.status).toBe(401);
    expect(d.runPreview).not.toHaveBeenCalled();
  });

  it("rejects stale or cross-tenant photos before invoking Gemini", async () => {
    const d = deps();
    d.loadWorkspace = async () => ({ ...workspace, sourceCurrent: false });
    const response = await handleCleanupPreview(request(), "41", d);
    expect(response.status).toBe(409);
    expect(d.runPreview).not.toHaveBeenCalled();
  });

  it("keeps the endpoint unavailable outside its explicit development capability", async () => {
    const d = deps();
    d.previewAvailable = false;
    const response = await handleCleanupPreview(request(), "41", d);
    expect(response.status).toBe(404);
    expect(d.verifiedActorUserId).not.toHaveBeenCalled();
    expect(d.runPreview).not.toHaveBeenCalled();
  });

  it("returns a safe provider diagnostic without exposing arbitrary error fields", async () => {
    const d = deps();
    const failure = Object.assign(new CleanupPreviewError("DETECTION_FAILED"), {
      providerReason: "DETECT_HTTP_429",
      secret: "must-not-be-returned",
    });
    d.runPreview = vi.fn(async () => {
      throw failure;
    });

    const response = await handleCleanupPreview(request(), "41", d);
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body).toMatchObject({
      code: "DETECTION_FAILED",
      reason: "DETECT_HTTP_429",
    });
    expect(JSON.stringify(body)).not.toContain("must-not-be-returned");
  });

  it("returns only the fixed network diagnostic for an untyped provider transport failure", async () => {
    const d = deps();
    d.runPreview = vi.fn(async () => {
      throw Object.assign(new CleanupPreviewError("DETECTION_FAILED"), {
        providerReason: "DETECT_NETWORK_ERROR",
        message: "simulated transport failure with private details",
      });
    });

    const response = await handleCleanupPreview(request(), "41", d);
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body).toMatchObject({
      code: "DETECTION_FAILED",
      reason: "DETECT_NETWORK_ERROR",
    });
    expect(JSON.stringify(body)).not.toContain("private details");
  });
});
