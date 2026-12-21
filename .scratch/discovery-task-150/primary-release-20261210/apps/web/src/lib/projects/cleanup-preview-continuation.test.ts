import { describe, expect, it } from "vitest";
import { createCleanupPreviewContinuationStore } from "./cleanup-preview-continuation";
import type { CleanupPreviewContinuation } from "./cleanup-preview";

const owner = {
  actorUserId: "actor-1",
  organizationId: "7",
  projectId: "41",
  signId: "12",
  photoVersionId: "91",
};

const continuation: CleanupPreviewContinuation = {
  imageHash: "a".repeat(64),
  polygon: [
    { x: 0.2, y: 0.3 },
    { x: 0.8, y: 0.3 },
    { x: 0.8, y: 0.7 },
    { x: 0.2, y: 0.7 },
  ],
  marginPx: 20,
  detection: {
    label: "Storefront sign",
    confidence: 0.95,
    context: "a painted brick wall",
  },
  score: { seamJump: 3, toneStep: 2, texture: 0.8 },
};

describe("temporary Cleanup preview continuation store", () => {
  it("binds opaque continuation ids to the actor, project, sign, and photo", () => {
    const store = createCleanupPreviewContinuationStore({
      createId: () => "opaque-id",
    });
    const id = store.issue({ ...owner, continuation });

    expect(id).toBe("opaque-id");
    expect(store.read(id, owner)).toEqual({ ...owner, continuation });
    expect(store.read(id, { ...owner, actorUserId: "another-actor" })).toBe(
      null,
    );
    expect(store.read(id, { ...owner, photoVersionId: "92" })).toBe(null);
  });

  it("expires continuation state and rotates ids after a successful refinement", () => {
    let now = 1_000;
    let nextId = 0;
    const store = createCleanupPreviewContinuationStore({
      now: () => now,
      ttlMs: 100,
      createId: () => `opaque-${++nextId}`,
    });
    const firstId = store.issue({ ...owner, continuation });
    const secondId = store.rotate(firstId, owner, {
      ...owner,
      continuation: { ...continuation, marginPx: 35 },
    });

    expect(secondId).toBe("opaque-2");
    expect(store.read(firstId, owner)).toBe(null);
    expect(store.read(secondId!, owner)?.continuation.marginPx).toBe(35);
    now += 101;
    expect(store.read(secondId!, owner)).toBe(null);
  });
});
