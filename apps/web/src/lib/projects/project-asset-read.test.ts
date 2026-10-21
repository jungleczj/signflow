import { describe, expect, it, vi } from "vitest";

import { handleProjectAssetRead } from "./project-asset-read";

const hash = "b".repeat(64);
const base = {
  verifiedActorUserId: vi.fn(async () => "user-1"),
  findActiveMembership: vi.fn(async () => ({ organizationId: "4", actorUserId: "user-1", role: "owner" })),
  loadWorkspace: vi.fn(async () => ({ projectId: "12", organizationId: "4", signs: [{ id: "7", name: "Main", photos: [{ id: 1, content_hash: hash, mime_type: "image/png", width_pixels: 1, height_pixels: 1, created_at: "2026-09-21T00:00:00Z" }], measurements: [], artworks: [], cleanups: [], concepts: [] }] })),
  createSignedUrl: vi.fn(async () => "https://storage.example/signed"),
};

describe("handleProjectAssetRead", () => {
  it("redirects only when the persisted project projection owns the hash", async () => {
    const response = await handleProjectAssetRead(new Request("http://local"), "12", hash, base);
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://storage.example/signed");
    expect(base.createSignedUrl).toHaveBeenCalledWith({ organizationId: "4", assetHash: hash, expiresIn: 60 });
  });

  it("does not sign an arbitrary storage hash", async () => {
    const response = await handleProjectAssetRead(new Request("http://local"), "12", "c".repeat(64), base);
    expect(response.status).toBe(404);
  });

  it("allows an authorized historical Survey photo hash without putting it back in the active workspace", async () => {
    const oldHash = "a".repeat(64);
    const isSurveyPhotoAssetReadable = vi.fn(async () => true);
    const response = await handleProjectAssetRead(new Request("http://local"), "12", oldHash, {
      ...base, isSurveyPhotoAssetReadable,
    });
    expect(response.status).toBe(307);
    expect(isSurveyPhotoAssetReadable).toHaveBeenCalledWith("12", oldHash);
  });
});
