import { describe, expect, it } from "vitest";

import {
  selectionRectangle,
  cleanupPresentation,
  cleanupSessionView,
  cleanupControlAvailability,
  cleanupStatusPanelVisible,
  cleanupStatusIsError,
  cleanupToolbarRestoreControls,
  cleanupJobFailureFeedback,
  cleanupPhotoCanvasKey,
  cleanupStatusFallback,
} from "./cleanup-ui-model";
import { cleanupWorkspaceFromApi } from "../../../../../src/lib/projects/cleanup-session-contract";
import { sanitizeCleanupFailureFeedback } from "./cleanup-status-polling";

describe("cleanup canvas interactions", () => {
  it("keys each Cleanup canvas by project, sign, and photo identity", () => {
    expect(cleanupPhotoCanvasKey("41", "12", "91")).not.toBe(
      cleanupPhotoCanvasKey("42", "12", "91"),
    );
    expect(cleanupPhotoCanvasKey("41", "12", "91")).not.toBe(
      cleanupPhotoCanvasKey("41", "12", "92"),
    );
  });

  it("shows photo A's saved version again after switching A → B → A", () => {
    const savedPhotoA = cleanupWorkspaceFromApi({
      projectId: "41",
      organizationId: "7",
      signId: "12",
      photoVersionId: "91",
      sourceCurrent: true,
      session: {
        id: "10",
        revision: 3,
        status: "APPLIED",
        baselinePhotoVersionId: "91",
        baselineContentHash: "a".repeat(64),
        activeCleanupVersionId: "20",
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
          widthPixels: 600,
          heightPixels: 400,
          mimeType: "image/png",
          removeMask: [],
          keepMask: [],
          createdAt: "2026-10-24T00:00:00Z",
        },
      ],
    });
    const photoB = cleanupWorkspaceFromApi({
      projectId: "41",
      organizationId: "7",
      signId: "12",
      photoVersionId: "92",
      sourceCurrent: true,
      session: null,
      jobs: [],
      candidates: [],
      versions: [],
    });

    expect(
      cleanupSessionView(savedPhotoA, "/survey-a.png").activeAssetUrl,
    ).toBe(`/api/projects/41/assets/${"b".repeat(64)}?download=1`);
    expect(cleanupSessionView(photoB, "/survey-b.png").activeAssetUrl).toBe(
      "/survey-b.png",
    );
    // Returning to A is a fresh read of its persisted workspace, not a reuse of B's state.
    expect(
      cleanupSessionView(savedPhotoA, "/survey-a.png").activeAssetUrl,
    ).toBe(`/api/projects/41/assets/${"b".repeat(64)}?download=1`);
  });

  it("does not turn a static capability gate into a page-load status alert", () => {
    expect(cleanupStatusFallback({ dimensionFeedback: null })).toBeNull();
    expect(
      cleanupStatusFallback({
        dimensionFeedback: "The candidate dimensions differ from this photo.",
      }),
    ).toBe("The candidate dimensions differ from this photo.");
  });

  it("does not re-alert a terminal failure restored from history after page reload", () => {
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
          errorCode: "CLEANUP_PROVIDER_TIMEOUT",
        },
      ],
      candidates: [],
      versions: [],
      capability: { available: true, code: "GENERATION_APPROVED" },
      writesApproved: true,
    });

    expect(cleanupJobFailureFeedback(workspace, new Set())).toBeNull();
    expect(cleanupJobFailureFeedback(workspace, new Set(["30"]))).toEqual({
      jobId: "30",
      message:
        "Cleanup needs attention (CLEANUP_PROVIDER_TIMEOUT). Your current photo is unchanged.",
    });
    expect(
      sanitizeCleanupFailureFeedback(
        cleanupJobFailureFeedback(workspace, new Set(["30"]))?.message ?? "",
      ),
    ).toBe("Cleanup could not finish. Your current photo is unchanged.");
  });

  it("preserves the provider payment error code through job feedback sanitization", () => {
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
          operation: "GENERATE",
          status: "FAILED",
          sessionRevision: 1,
          cleanupVersionId: null,
          errorCode: "CLEANUP_PROVIDER_HTTP_PAYMENT_REQUIRED",
        },
      ],
      candidates: [],
      versions: [],
      capability: { available: true, code: "AVAILABLE" },
      writesApproved: true,
    });

    const feedback = cleanupJobFailureFeedback(workspace, new Set(["30"]));

    expect(feedback).toEqual({
      jobId: "30",
      message:
        "Cleanup needs attention (CLEANUP_PROVIDER_HTTP_PAYMENT_REQUIRED). Your current photo is unchanged.",
    });
    expect(sanitizeCleanupFailureFeedback(feedback?.message ?? "")).toBe(
      "The image service could not process this request because API billing is unavailable. Check the billing project, then try again. Your photo is unchanged.",
    );
  });

  it("keeps status outside the photo and shows errors even while work is pending", () => {
    expect(
      cleanupStatusPanelVisible({
        busy: true,
        dismissed: false,
      }),
    ).toBe(false);
    expect(
      cleanupStatusPanelVisible({
        busy: true,
        dismissed: false,
        error: true,
      }),
    ).toBe(true);
    expect(
      cleanupStatusPanelVisible({
        busy: false,
        dismissed: true,
      }),
    ).toBe(false);
    expect(
      cleanupStatusPanelVisible({
        busy: false,
        dismissed: false,
      }),
    ).toBe(true);
    expect(
      cleanupStatusPanelVisible({
        busy: false,
        dismissed: false,
      }),
    ).toBe(true);
  });

  it("classifies long-wait status as an error without exposing internal details", () => {
    expect(
      cleanupStatusIsError(
        "Cleanup is taking longer than expected. Refresh status to check progress.",
      ),
    ).toBe(true);
    expect(cleanupStatusIsError("正在后台擦除招牌，预计约 1–2 分钟")).toBe(
      false,
    );
  });

  it("hides successful cleanup feedback after apply but still shows failures", () => {
    expect(
      cleanupStatusPanelVisible({
        busy: false,
        dismissed: false,
        applied: true,
      }),
    ).toBe(false);
    expect(
      cleanupStatusPanelVisible({
        busy: false,
        dismissed: false,
        applied: true,
        error: true,
      }),
    ).toBe(true);
  });

  it("never routes the primary Cleanup action to a page-only preview", () => {
    const workspace = cleanupWorkspaceFromApi({
      projectId: "41",
      organizationId: "7",
      signId: "12",
      photoVersionId: "91",
      sourceCurrent: true,
      session: null,
      jobs: [],
      candidates: [],
      versions: [],
      capability: { available: true, code: "GENERATION_APPROVED" },
      operationCapabilities: {
        detect: { available: false, code: "MODEL_NOT_APPROVED" },
        refine: { available: false, code: "MODEL_NOT_APPROVED" },
      },
      localPreviewAvailable: true,
      writesApproved: false,
    });

    expect(cleanupControlAvailability(workspace).localPreviewMode).toBe(false);
    expect(
      cleanupControlAvailability({
        ...workspace,
        operationCapabilities: {
          detect: { available: true, code: "APPROVED" },
          refine: { available: false, code: "MODEL_NOT_APPROVED" },
        },
      }).localPreviewMode,
    ).toBe(false);
    expect(
      cleanupControlAvailability({
        ...workspace,
        writesApproved: true,
        operationCapabilities: {
          detect: { available: true, code: "APPROVED" },
          refine: { available: false, code: "MODEL_NOT_APPROVED" },
        },
      }).localPreviewMode,
    ).toBe(false);
    expect(
      cleanupControlAvailability({
        ...workspace,
        localPreviewAvailable: false,
        operationCapabilities: {
          detect: { available: true, code: "APPROVED" },
          refine: { available: false, code: "MODEL_NOT_APPROVED" },
        },
      }).localPreviewMode,
    ).toBe(false);
  });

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
      dimensionsMatch: false,
      canRestore: true,
    });
  });

  it("keeps a pending local preview out of Original and routes its reset locally", () => {
    expect(
      cleanupToolbarRestoreControls({
        localPreviewMode: true,
        localPreviewExists: true,
        localPreviewApplied: false,
        presentationCanRestore: false,
        hasPersistedCandidate: false,
      }),
    ).toEqual({ canRestore: false, action: "LOCAL_PREVIEW" });

    expect(
      cleanupToolbarRestoreControls({
        localPreviewMode: true,
        localPreviewExists: true,
        localPreviewApplied: true,
        presentationCanRestore: true,
        hasPersistedCandidate: false,
      }),
    ).toEqual({ canRestore: true, action: "LOCAL_PREVIEW" });

    expect(
      cleanupToolbarRestoreControls({
        localPreviewMode: true,
        localPreviewExists: false,
        localPreviewApplied: false,
        presentationCanRestore: false,
        hasPersistedCandidate: false,
      }),
    ).toEqual({ canRestore: false, action: "SESSION" });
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
      localPreviewMode: false,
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

  it("compares a new adjustment against the original photo, not the prior applied version", () => {
    const base = {
      width: 600,
      height: 400,
      activeAssetUrl: "/previous-adjustment.png",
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
      baseUrl: "/original.png",
      candidateUrl: "/candidate.png",
      canApply: true,
      dimensionsMatch: true,
      canRestore: true,
    });
  });

  it("keeps original and saved cleanup on their cacheable asset URLs", () => {
    const originalHash = "a".repeat(64);
    const cleanupHash = "b".repeat(64);
    expect(
      cleanupPresentation({
        width: 600,
        height: 400,
        baselineAssetUrl: `/api/projects/41/assets/${originalHash}?download=1`,
        activeAssetUrl: `/api/projects/41/assets/${cleanupHash}`,
        candidate: null,
      }),
    ).toMatchObject({
      baseUrl: `/api/projects/41/assets/${originalHash}`,
      candidateUrl: `/api/projects/41/assets/${cleanupHash}`,
    });
  });

  it("does not treat the download query as a different photo version", () => {
    const sourceHash = "a".repeat(64);
    expect(
      cleanupPresentation({
        width: 600,
        height: 400,
        baselineAssetUrl: `/api/projects/41/assets/${sourceHash}?download=1`,
        activeAssetUrl: `/api/projects/41/assets/${sourceHash}`,
        candidate: null,
      }),
    ).toMatchObject({
      candidateUrl: null,
      canRestore: false,
    });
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
    ).toBe("/candidate.png");
    expect(
      cleanupPresentation({
        ...base,
        activeAssetUrl: "/original.png",
        candidate: null,
      }).canRestore,
    ).toBe(false);
  });

  it("shows a QA-failed preview for review but requires explicit review before use", () => {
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
        qaPassed: false,
      },
    };

    expect(cleanupPresentation(base)).toMatchObject({
      candidateUrl: "/candidate.png",
      canApply: false,
    });

    const reviewedCandidate = { ...base.candidate, reviewed: true };
    expect(
      cleanupPresentation({ ...base, candidate: reviewedCandidate }).canApply,
    ).toBe(true);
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
      `/api/projects/41/assets/${"b".repeat(64)}?download=1`,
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

  it("keeps the original as before and the newest applied refinement as after", () => {
    const originalHash = "a".repeat(64);
    const workspace = cleanupWorkspaceFromApi({
      projectId: "41",
      organizationId: "7",
      signId: "12",
      photoVersionId: "91",
      sourceCurrent: true,
      session: {
        id: "10",
        revision: 4,
        status: "APPLIED",
        baselinePhotoVersionId: "91",
        baselineContentHash: originalHash,
        activeCleanupVersionId: "22",
      },
      jobs: [
        {
          id: "30",
          sessionId: "10",
          operation: "GENERATE",
          status: "SUCCEEDED",
          sessionRevision: 1,
          cleanupVersionId: "20",
          sourceCleanupVersionId: null,
          errorCode: null,
        },
        {
          id: "31",
          sessionId: "10",
          operation: "REFINE",
          status: "SUCCEEDED",
          sessionRevision: 2,
          cleanupVersionId: "21",
          sourceCleanupVersionId: "20",
          errorCode: null,
        },
        {
          id: "32",
          sessionId: "10",
          operation: "REFINE",
          status: "SUCCEEDED",
          sessionRevision: 3,
          cleanupVersionId: "22",
          sourceCleanupVersionId: "21",
          errorCode: null,
        },
      ],
      candidates: [],
      versions: ["20", "21", "22"].map((id, index) => ({
        id,
        jobId: String(30 + index),
        sessionId: "10",
        photoVersionId: "91",
        contentHash: String.fromCharCode(98 + index).repeat(64),
        widthPixels: 600,
        heightPixels: 400,
        mimeType: "image/png",
        removeMask: [],
        keepMask: [],
        createdAt: "2026-10-11T00:00:00Z",
      })),
    });
    const view = cleanupSessionView(workspace, "/survey.png");
    expect(view.baselineAssetUrl).toBe(
      `/api/projects/41/assets/${originalHash}?download=1`,
    );
    expect(view.activeAssetUrl).toBe(
      `/api/projects/41/assets/${"d".repeat(64)}?download=1`,
    );
    expect(view.correctionVersion?.id).toBe("22");
    expect(
      cleanupPresentation({
        width: 600,
        height: 400,
        baselineAssetUrl: view.baselineAssetUrl,
        activeAssetUrl: view.activeAssetUrl,
        candidate: null,
      }),
    ).toMatchObject({
      baseUrl: `/api/projects/41/assets/${originalHash}`,
      candidateUrl: `/api/projects/41/assets/${"d".repeat(64)}`,
    });
  });

  it("uses the authorized photo URL for a current matching cleanup baseline", () => {
    const workspace = cleanupWorkspaceFromApi({
      projectId: "41",
      organizationId: "7",
      signId: "12",
      photoVersionId: "91",
      sourceCurrent: true,
      session: {
        id: "10",
        revision: 1,
        status: "APPLIED",
        baselinePhotoVersionId: "91",
        baselineContentHash: "a".repeat(64),
        activeCleanupVersionId: null,
        sourceCurrent: true,
      },
      jobs: [],
      candidates: [],
      versions: [],
    });

    expect(
      cleanupSessionView(
        workspace,
        "https://project.supabase.co/storage/v1/object/sign/mockup-assets/original.png?token=test",
      ).baselineAssetUrl,
    ).toBe(
      "https://project.supabase.co/storage/v1/object/sign/mockup-assets/original.png?token=test",
    );
  });

  it("keeps the versioned baseline URL when the cleanup session is stale", () => {
    const baselineHash = "a".repeat(64);
    const workspace = cleanupWorkspaceFromApi({
      projectId: "41",
      organizationId: "7",
      signId: "12",
      photoVersionId: "92",
      sourceCurrent: false,
      session: {
        id: "10",
        revision: 1,
        status: "APPLIED",
        baselinePhotoVersionId: "91",
        baselineContentHash: baselineHash,
        activeCleanupVersionId: null,
        sourceCurrent: false,
      },
      jobs: [],
      candidates: [],
      versions: [],
    });

    expect(
      cleanupSessionView(workspace, "/current-photo.png").baselineAssetUrl,
    ).toBe(`/api/projects/41/assets/${baselineHash}?download=1`);
  });
});

it("restores the latest photo-owned applied Cleanup without a pointer, while Original stays durable", () => {
  const version = {
    id: "20",
    jobId: "30",
    sessionId: "10",
    photoVersionId: "91",
    contentHash: "b".repeat(64),
    widthPixels: 600,
    heightPixels: 400,
    mimeType: "image/png",
    removeMask: [],
    keepMask: [],
    createdAt: "2026-10-24T00:00:00Z",
  };
  const raw = {
    projectId: "41",
    organizationId: "7",
    signId: "12",
    photoVersionId: "91",
    sourceCurrent: true,
    session: {
      id: "10",
      revision: 3,
      status: "APPLIED",
      sourceCurrent: true,
      baselinePhotoVersionId: "91",
      baselineContentHash: "a".repeat(64),
      activeCleanupVersionId: null,
    },
    jobs: [],
    candidates: [],
    versions: [version],
  };
  const saved = cleanupWorkspaceFromApi(raw);
  expect(cleanupSessionView(saved, "/source").activeAssetUrl).toBe(
    saved.versions[0]?.assetUrl,
  );
  const restored = cleanupWorkspaceFromApi({
    ...raw,
    session: {
      ...raw.session,
      status: "RESTORED",
      activeCleanupVersionId: "20",
    },
  });
  expect(cleanupSessionView(restored, "/source").activeAssetUrl).toBe(
    restored.session?.baselineAssetUrl,
  );
});
