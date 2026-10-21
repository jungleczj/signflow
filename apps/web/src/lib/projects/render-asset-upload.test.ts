import { describe, expect, it, vi } from "vitest";

import { handleRenderAssetUpload } from "./render-asset-upload";

const png = new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,1,0,0,0,1]);

describe("handleRenderAssetUpload", () => {
  it("stores a real PNG and records the render artifact", async () => {
    const form = new FormData();
    form.set("projectId", "12"); form.set("signId", "7"); form.set("renderJobId", "30"); form.set("conceptVersionId", "29"); form.set("assetKind", "DAY");
    form.set("file", new File([png], "day.png", { type: "image/png" }));
    const applyCommand = vi.fn(async () => ({ artifactId: "44", replayed: false }));
    const response = await handleRenderAssetUpload(new Request("http://local", { method: "POST", body: form, headers: { "idempotency-key": "render-1" } }), {
      verifiedActorUserId: async () => "user-1",
      findActiveMembership: async () => ({ organizationId: "4", actorUserId: "user-1", role: "owner" }),
      storeAsset: async () => "CREATED",
      applyCommand,
      traceId: () => "trace-1",
    });
    expect(response.status).toBe(201);
    expect(applyCommand).toHaveBeenCalledWith(expect.objectContaining({ command: "RECORD_RENDER_ASSET", projectId: "12", signId: "7" }));
  });

  it("rejects non-image output", async () => {
    const form = new FormData();
    form.set("projectId", "12"); form.set("signId", "7"); form.set("renderJobId", "30"); form.set("conceptVersionId", "29"); form.set("assetKind", "DAY");
    form.set("file", new File(["fake"], "day.png", { type: "image/png" }));
    const response = await handleRenderAssetUpload(new Request("http://local", { method: "POST", body: form, headers: { "idempotency-key": "render-1" } }), {
      verifiedActorUserId: async () => "user-1",
      findActiveMembership: async () => ({ organizationId: "4", actorUserId: "user-1", role: "owner" }),
      storeAsset: async () => "CREATED",
      applyCommand: async () => ({ artifactId: "44", replayed: false }),
    });
    expect(response.status).toBe(400);
  });
});
