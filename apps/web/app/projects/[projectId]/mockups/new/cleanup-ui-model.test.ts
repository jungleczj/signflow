import { describe, expect, it } from "vitest";

import {
  comparisonPosition,
  comparisonKeyboardPosition,
  selectionRectangle,
  cleanupPresentation,
  cleanupSessionView,
  cleanupControlAvailability,
} from "./cleanup-ui-model";
import { cleanupWorkspaceFromApi } from "../../../../../src/lib/projects/cleanup-session-contract";

describe("cleanup canvas interactions", () => {
  it("keeps before/after comparison available after Apply without reapplying history", () => {
    expect(
      cleanupPresentation({
        width: 600,
        height: 400,
        activeAssetUrl: "/applied.png",
        baselineAssetUrl: "/original.png",
        candidate: null,
      }),
    ).toEqual({
      baseUrl: "/original.png",
      candidateUrl: "/applied.png",
      canApply: false,
      canRestore: true,
    });
  });
  it("allows manual generation after failed detection when generation is approved", () => {
    const workspace = cleanupWorkspaceFromApi({
      projectId: "41",
      organizationId: "7",
      signId: "12",
      photoVersionId: "91",
      sourceCurrent: true,
      session: {
        id: "10",
        revision: 1,
        status: "FAILED",
        baselinePhotoVersionId: "91",
        baselineContentHash: "a".repeat(64),
        activeCleanupVersionId: null,
      },
      jobs: [
        {
          id: "30",
          sessionId: "10",
          operation: "DETECT",
          status: "FAILED",
          sessionRevision: 1,
          cleanupVersionId: null,
          errorCode: "DETECT_PROFILE_UNAVAILABLE",
        },
      ],
      candidates: [],
      versions: [],
      capability: { available: true, code: "GENERATION_APPROVED" },
      writesApproved: true,
    });
    expect(cleanupControlAvailability(workspace)).toEqual({
      generationAvailable: true,
      writesApproved: true,
      detectionAvailable: false,
      refinementAvailable: false,
    });
    expect(
      cleanupControlAvailability({
        ...workspace,
        capability: { available: false, code: "MODEL_NOT_APPROVED" },
      }).generationAvailable,
    ).toBe(false);
    expect(
      cleanupControlAvailability({ ...workspace, sourceCurrent: false })
        .writesApproved,
    ).toBe(false);
    expect(
      cleanupControlAvailability({
        ...workspace,
        operationCapabilities: {
          detect: { available: false, code: "DETECT_PROFILE_UNAVAILABLE" },
          refine: { available: true, code: "APPROVED" },
        },
      }).refinementAvailable,
    ).toBe(true);
    expect(
      cleanupControlAvailability({ ...workspace, writesApproved: false })
        .writesApproved,
    ).toBe(false);
  });
  it("maps touch or pointer position to the photo and clamps either edge", () => {
    expect(comparisonPosition(180, { left: 80, width: 200 })).toBe(50);
    expect(comparisonPosition(20, { left: 80, width: 200 })).toBe(0);
    expect(comparisonPosition(480, { left: 80, width: 200 })).toBe(100);
    expect(comparisonPosition(180, { left: 80, width: 0 })).toBe(50);
  });

  it("supports keyboard comparison and keeps the divider in the frame", () => {
    expect(comparisonKeyboardPosition(50, "ArrowLeft")).toBe(45);
    expect(comparisonKeyboardPosition(98, "ArrowRight")).toBe(100);
    expect(comparisonKeyboardPosition(50, "Home")).toBe(0);
    expect(comparisonKeyboardPosition(50, "End")).toBe(100);
    expect(comparisonKeyboardPosition(50, "Escape")).toBe(null);
  });

  it("normalizes a reversed drag without authorizing pixels beyond the image", () => {
    expect(selectionRectangle({ x: 0.8, y: 1.4 }, { x: -0.2, y: 0.3 })).toEqual(
      [
        { x: 0, y: 0.3 },
        { x: 0.8, y: 0.3 },
        { x: 0.8, y: 1 },
        { x: 0, y: 1 },
      ],
    );
    expect(selectionRectangle({ x: 0.2, y: 0.3 }, { x: 0.2, y: 0.3 })).toBe(
      null,
    );
  });

  it("only compares a QA approved candidate with matching image dimensions", () => {
    const base = {
      width: 600,
      height: 400,
      activeAssetUrl: "/active.png",
      baselineAssetUrl: "/original.png",
      candidate: {
        id: "8",
        assetUrl: "/candidate.png",
        width: 600,
        height: 400,
        qaPassed: true,
      },
    };
    expect(cleanupPresentation(base)).toEqual({
      baseUrl: "/active.png",
      candidateUrl: "/candidate.png",
      canApply: true,
      canRestore: true,
    });
    expect(
      cleanupPresentation({
        ...base,
        candidate: { ...base.candidate, width: 601 },
      }).canApply,
    ).toBe(false);
    expect(
      cleanupPresentation({
        ...base,
        candidate: { ...base.candidate, qaPassed: false },
      }).candidateUrl,
    ).toBe(null);
    expect(
      cleanupPresentation({
        ...base,
        activeAssetUrl: "/original.png",
        candidate: null,
      }).canRestore,
    ).toBe(false);
  });

  it("shows only the current revision candidate and restores from the persisted baseline", () => {
    const workspace = cleanupWorkspaceFromApi({
      projectId: "41",
      organizationId: "7",
      signId: "12",
      photoVersionId: "91",
      sourceCurrent: true,
      session: {
        id: "10",
        revision: 3,
        status: "CANDIDATE_READY",
        baselinePhotoVersionId: "91",
        baselineContentHash: "a".repeat(64),
        activeCleanupVersionId: "20",
      },
      jobs: [
        {
          id: "30",
          sessionId: "10",
          operation: "GENERATE",
          status: "SUCCEEDED",
          sessionRevision: 2,
          cleanupVersionId: "20",
          errorCode: null,
        },
        {
          id: "31",
          sessionId: "10",
          operation: "REFINE",
          status: "SUCCEEDED",
          sessionRevision: 3,
          cleanupVersionId: "21",
          errorCode: null,
        },
      ],
      candidates: [],
      versions: ["20", "21"].map((id, i) => ({
        id,
        jobId: String(30 + i),
        sessionId: "10",
        photoVersionId: "91",
        contentHash: (i ? "c" : "b").repeat(64),
        widthPixels: 600,
        heightPixels: 400,
        mimeType: "image/png",
        removeMask: [],
        keepMask: [],
        createdAt: "2026-10-11T00:00:00Z",
      })),
    });
    expect(cleanupSessionView(workspace, "/survey.png").candidate?.id).toBe(
      "21",
    );
    expect(
      cleanupSessionView(workspace, "/survey.png").correctionVersion?.id,
    ).toBe("21");
    expect(
      cleanupSessionView(
        {
          ...workspace,
          session: {
            ...workspace.session!,
            revision: 4,
            status: "APPLIED",
            activeCleanupVersionId: "21",
          },
        },
        "/survey.png",
      ).correctionVersion?.id,
    ).toBe("21");
    const failedRefine = cleanupWorkspaceFromApi({
      ...workspace,
      session: { ...workspace.session!, revision: 4, status: "FAILED" },
      jobs: [
        ...workspace.jobs,
        {
          id: "32",
          sessionId: "10",
          operation: "REFINE",
          status: "FAILED",
          sessionRevision: 4,
          cleanupVersionId: null,
          sourceCleanupVersionId: "21",
          errorCode: "PROVIDER_FAILED",
        },
      ],
    });
    const failedView = cleanupSessionView(failedRefine, "/survey.png");
    expect(failedView.candidate).toBe(null);
    expect(failedView.unappliedReference?.id).toBe("21");
    expect(failedView.correctionVersion?.id).toBe("21");
    expect(failedView.decisionJobId).toBe("32");
    expect(
      cleanupSessionView(
        { ...failedRefine, sourceCurrent: false },
        "/survey.png",
      ).unappliedReference,
    ).toBe(null);
    expect(cleanupSessionView(workspace, "/survey.png").activeAssetUrl).toBe(
      `/api/projects/41/assets/${"b".repeat(64)}`,
    );
    expect(
      cleanupSessionView(
        {
          ...workspace,
          session: {
            ...workspace.session!,
            revision: 4,
            status: "RESTORED",
            activeCleanupVersionId: null,
          },
        },
        "/survey.png",
      ).candidate,
    ).toBe(null);
    expect(
      cleanupSessionView({ ...workspace, sourceCurrent: false }, "/survey.png")
        .candidate,
    ).toBe(null);
  });
});
