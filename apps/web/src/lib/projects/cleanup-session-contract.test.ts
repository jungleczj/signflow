import { describe, expect, it } from "vitest";
import {
  cleanupPayload,
  cleanupWorkspaceFromApi,
} from "./cleanup-session-contract";

const polygon = [
  [
    { x: 0.2, y: 0.2 },
    { x: 0.6, y: 0.2 },
    { x: 0.6, y: 0.6 },
    { x: 0.2, y: 0.6 },
  ],
];
const workspace = {
  projectId: "41",
  organizationId: "7",
  signId: "12",
  photoVersionId: "91",
  sourceCurrent: true,
  source: { contentHash: "a".repeat(64), widthPixels: 32, heightPixels: 18 },
  session: {
    id: "10",
    revision: 2,
    status: "ACTIVE",
    baselinePhotoVersionId: "91",
    baselineContentHash: "a".repeat(64),
    activeCleanupVersionId: "20",
    sourceCurrent: true,
  },
  jobs: [],
  candidates: [],
  versions: [
    {
      id: "20",
      jobId: "30",
      sessionId: "10",
      photoVersionId: "91",
      contentHash: "b".repeat(64),
      widthPixels: 32,
      heightPixels: 18,
      mimeType: "image/png",
      removeMask: polygon,
      keepMask: [],
      createdAt: "2026-10-11T00:00:00Z",
    },
  ],
};

describe("cleanup session public contract", () => {
  it("derives only project-authorized asset routes for original and saved output", () => {
    const result = cleanupWorkspaceFromApi(workspace);
    expect(result.session?.baselineAssetUrl).toBe(
      `/api/projects/41/assets/${"a".repeat(64)}?download=1`,
    );
    expect(result.versions[0].assetUrl).toBe(
      `/api/projects/41/assets/${"b".repeat(64)}?download=1`,
    );
  });
  it("rejects output from a different session", () => {
    expect(() =>
      cleanupWorkspaceFromApi({
        ...workspace,
        versions: [{ ...workspace.versions[0], sessionId: "11" }],
      }),
    ).toThrow("CLEANUP_WORKSPACE_INVALID");
  });
  it("preserves current-source flag instead of assuming historical photos are current", () => {
    expect(
      cleanupWorkspaceFromApi({ ...workspace, sourceCurrent: false })
        .sourceCurrent,
    ).toBe(false);
  });
  it("sends initial Cleanup directly to the image model without a detection job", () => {
    expect(
      cleanupPayload("GENERATE", {
        sessionId: null,
        photoVersionId: "91",
        expectedRevision: 0,
      }),
    ).toEqual({
      sessionId: null,
      photoVersionId: "91",
      expectedRevision: 0,
    });
  });
  it("binds iterative correction to the latest saved output without a detection job", () => {
    expect(
      cleanupPayload("REFINE", {
        sessionId: "10",
        photoVersionId: "91",
        expectedRevision: 2,
        cleanupVersionId: "20",
        correctionGoal: "REMOVE_RESIDUAL",
        correctionText: "Remove the remaining shadow",
      }),
    ).toEqual({
      sessionId: "10",
      photoVersionId: "91",
      expectedRevision: 2,
      cleanupVersionId: "20",
      correctionGoal: "REMOVE_RESIDUAL",
      correctionText: "Remove the remaining shadow",
    });
  });
  it("detects a repair region from a saved result without asking for manual polygons", () => {
    expect(
      cleanupPayload("DETECT", {
        sessionId: "10",
        photoVersionId: "91",
        expectedRevision: 2,
        cleanupVersionId: "20",
        correctionGoal: "REPAIR_TEXTURE",
        correctionText: "Remove the red sign",
      }),
    ).toEqual({
      sessionId: "10",
      photoVersionId: "91",
      expectedRevision: 2,
      cleanupVersionId: "20",
      correctionGoal: "REPAIR_TEXTURE",
      correctionText: "Remove the red sign",
    });
    expect(() =>
      cleanupPayload("GENERATE", {
        sessionId: "10",
        photoVersionId: "91",
        expectedRevision: 2,
        removeMask: polygon,
      }),
    ).toThrow("CLEANUP_BODY_INVALID");
  });
  it.each([NaN, -1, 1.5, "2"])(
    "rejects invalid optimistic revision %s",
    (expectedRevision) => {
      expect(() =>
        cleanupPayload("RESTORE", {
          sessionId: "10",
          photoVersionId: "91",
          expectedRevision,
        }),
      ).toThrow("CLEANUP_BODY_INVALID");
    },
  );
  it("rejects unscoped apply, arbitrary correction instructions, and external asset links", () => {
    expect(() =>
      cleanupPayload("APPLY", { photoVersionId: "91", expectedRevision: 0 }),
    ).toThrow();
    expect(() =>
      cleanupPayload("REFINE", {
        sessionId: "10",
        photoVersionId: "91",
        expectedRevision: 2,
        cleanupVersionId: "20",
        removeMask: polygon,
        keepMask: [],
        correctionGoal: "IGNORE_KEEP_MASK",
      }),
    ).toThrow();
    expect(() =>
      cleanupWorkspaceFromApi({
        ...workspace,
        versions: [
          {
            ...workspace.versions[0],
            contentHash: "https://example.test/image.png",
          },
        ],
      }),
    ).toThrow();
  });
});
