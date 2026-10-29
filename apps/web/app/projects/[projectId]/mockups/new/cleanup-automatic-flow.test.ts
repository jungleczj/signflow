import { expect, it } from "vitest";
import type { CleanupWorkspace } from "../../../../../src/lib/projects/cleanup-session-contract";
import {
  nextAutomaticCleanupStep,
  recoverAutomaticCleanupIntent,
  readyAutomaticCleanupVersion,
} from "./cleanup-automatic-flow";

const intent = { sessionId: "10", revision: 1, jobId: "30" };
function detected(): CleanupWorkspace {
  return {
    projectId: "41",
    organizationId: "7",
    signId: "12",
    photoVersionId: "91",
    sourceCurrent: true,
    session: {
      id: "10",
      revision: 1,
      status: "READY",
      baselinePhotoVersionId: "91",
      baselineContentHash: "a".repeat(64),
      baselineAssetUrl: "/original.png",
      activeCleanupVersionId: null,
      sourceCurrent: true,
    },
    jobs: [
      {
        id: "30",
        sessionId: "10",
        operation: "DETECT",
        status: "DETECTED",
        sessionRevision: 1,
        cleanupVersionId: null,
        errorCode: null,
      },
    ],
    candidates: [
      {
        jobId: "30",
        id: "sign",
        label: "Current sign",
        confidence: 0.95,
        ambiguous: false,
        removeMask: [
          [
            { x: 0.1, y: 0.1 },
            { x: 0.3, y: 0.1 },
            { x: 0.3, y: 0.2 },
          ],
        ],
        keepMask: [],
      },
    ],
    versions: [],
    capability: { available: true, code: "AVAILABLE" },
    operationCapabilities: {
      detect: { available: true, code: "AVAILABLE" },
      refine: { available: true, code: "AVAILABLE" },
    },
    writesApproved: true,
  };
}

it("continues a uniquely detected sign into generation without another Clean click", () => {
  expect(nextAutomaticCleanupStep(detected(), intent)).toEqual({
    kind: "generate",
    operation: "GENERATE",
    detection: { jobId: "30", candidateId: "sign" },
  });
});
it("resumes a saved initial detection after the page reloads, without repeating generation", () => {
  expect(recoverAutomaticCleanupIntent(detected())).toEqual(intent);
  const workspace = detected();
  expect(
    recoverAutomaticCleanupIntent({
      ...workspace,
      jobs: [
        ...workspace.jobs,
        {
          ...workspace.jobs[0],
          id: "31",
          operation: "GENERATE",
          status: "FAILED",
        },
      ],
    }),
  ).toBeNull();
  expect(
    recoverAutomaticCleanupIntent({ ...workspace, candidates: [] }),
  ).toBeNull();
  expect(
    recoverAutomaticCleanupIntent({ ...workspace, sourceCurrent: false }),
  ).toBeNull();
  expect(
    recoverAutomaticCleanupIntent({
      ...workspace,
      jobs: [{ ...workspace.jobs[0], sourceCleanupVersionId: "20" }],
    }),
  ).toBeNull();
});
it("resumes a detected correction only from the current saved image", () => {
  const workspace = detected();
  const correction = {
    ...workspace,
    session: {
      ...workspace.session!,
      activeCleanupVersionId: "20",
    },
    jobs: [
      {
        ...workspace.jobs[0],
        sourceCleanupVersionId: "20",
        correctionGoal: "REMOVE_RESIDUAL" as const,
      },
    ],
  };
  expect(recoverAutomaticCleanupIntent(correction)).toEqual(intent);
  expect(
    recoverAutomaticCleanupIntent({
      ...correction,
      session: { ...correction.session, activeCleanupVersionId: "21" },
    }),
  ).toBeNull();
});
it("never continues restored history or a newer revision without a live click intent", () => {
  expect(nextAutomaticCleanupStep(detected(), null)).toEqual({ kind: "stop" });
  expect(
    nextAutomaticCleanupStep(
      { ...detected(), session: { ...detected().session!, revision: 2 } },
      intent,
    ),
  ).toEqual({ kind: "stop" });
  expect(
    nextAutomaticCleanupStep({ ...detected(), sourceCurrent: false }, intent),
  ).toEqual({ kind: "stop" });
});
it("keeps the click intent while a workspace read still shows the previous revision", () => {
  const workspace = detected();
  expect(
    nextAutomaticCleanupStep({ ...workspace, session: null }, intent),
  ).toEqual({ kind: "wait" });
  expect(
    nextAutomaticCleanupStep(
      { ...workspace, session: { ...workspace.session!, revision: 0 } },
      intent,
    ),
  ).toEqual({ kind: "wait" });
});
it("waits for only the clicked detection job and stops on failure", () => {
  const workspace = detected();
  expect(
    nextAutomaticCleanupStep(
      {
        ...workspace,
        jobs: [{ ...workspace.jobs[0], status: "RUNNING" }],
        candidates: [],
      },
      intent,
    ),
  ).toEqual({ kind: "wait" });
  expect(
    nextAutomaticCleanupStep(
      {
        ...workspace,
        jobs: [
          {
            ...workspace.jobs[0],
            status: "FAILED",
            errorCode: "DETECTION_FAILED",
          },
        ],
      },
      intent,
    ),
  ).toEqual({ kind: "stop" });
  expect(
    nextAutomaticCleanupStep(
      { ...workspace, jobs: [{ ...workspace.jobs[0], id: "31" }] },
      intent,
    ),
  ).toEqual({ kind: "stop" });
});

it("automatically applies the current successful version without a live page intent", () => {
  const source = detected();
  const ready: CleanupWorkspace = {
    ...source,
    session: {
      ...source.session!,
      revision: 2,
      status: "CANDIDATE_READY",
      activeCleanupVersionId: "20",
    },
    jobs: [
      {
        ...source.jobs[0],
        id: "32",
        operation: "REFINE",
        status: "SUCCEEDED",
        sessionRevision: 2,
        cleanupVersionId: "21",
      },
    ],
    candidates: [],
    versions: [
      {
        id: "21",
        jobId: "32",
        sessionId: "10",
        photoVersionId: "91",
        contentHash: "b".repeat(64),
        assetUrl: "/newest-adjustment.png",
        mimeType: "image/png",
        widthPixels: 600,
        heightPixels: 400,
        removeMask: [],
        keepMask: [],
        createdAt: "2026-10-23T00:00:00Z",
      },
    ],
  };
  expect(readyAutomaticCleanupVersion(ready)).toBe("21");
  expect(
    readyAutomaticCleanupVersion({ ...ready, writesApproved: false }),
  ).toBeNull();
  expect(
    readyAutomaticCleanupVersion({
      ...ready,
      session: { ...ready.session!, activeCleanupVersionId: "21" },
    }),
  ).toBeNull();
  expect(
    readyAutomaticCleanupVersion({
      ...ready,
      session: { ...ready.session!, revision: 3 },
    }),
  ).toBeNull();
  expect(
    readyAutomaticCleanupVersion({
      ...ready,
      jobs: [{ ...ready.jobs[0], status: "FAILED", cleanupVersionId: null }],
    }),
  ).toBeNull();
});
it("chooses a valid detected sign automatically when multiple candidates are returned", () => {
  const workspace = detected();
  expect(
    nextAutomaticCleanupStep(
      {
        ...workspace,
        candidates: [{ ...workspace.candidates[0], ambiguous: true }],
      },
      intent,
    ),
  ).toEqual({
    kind: "generate",
    operation: "GENERATE",
    detection: { jobId: "30", candidateId: "sign" },
  });
  expect(
    nextAutomaticCleanupStep(
      {
        ...workspace,
        candidates: [
          ...workspace.candidates,
          {
            ...workspace.candidates[0],
            id: "whole-sign",
            confidence: 0.94,
            removeMask: [
              [
                { x: 0.1, y: 0.1 },
                { x: 0.5, y: 0.1 },
                { x: 0.5, y: 0.3 },
              ],
            ],
          },
        ],
      },
      intent,
    ),
  ).toEqual({
    kind: "generate",
    operation: "GENERATE",
    detection: { jobId: "30", candidateId: "whole-sign" },
  });
  expect(
    nextAutomaticCleanupStep({ ...workspace, candidates: [] }, intent),
  ).toEqual({ kind: "empty" });
});
it("uses REFINE for a saved correction source and respects its independent capability", () => {
  const workspace = detected();
  const repair = {
    ...workspace,
    jobs: [
      {
        ...workspace.jobs[0],
        sourceCleanupVersionId: "20",
        correctionGoal: "REMOVE_RESIDUAL" as const,
      },
    ],
  };
  expect(nextAutomaticCleanupStep(repair, intent)).toEqual({
    kind: "generate",
    operation: "REFINE",
    detection: { jobId: "30", candidateId: "sign" },
  });
  expect(
    nextAutomaticCleanupStep(
      {
        ...repair,
        operationCapabilities: {
          ...workspace.operationCapabilities!,
          refine: { available: false, code: "MODEL_NOT_APPROVED" },
        },
      },
      intent,
    ),
  ).toEqual({ kind: "stop" });
  expect(
    nextAutomaticCleanupStep({ ...workspace, writesApproved: false }, intent),
  ).toEqual({ kind: "stop" });
  expect(
    nextAutomaticCleanupStep(
      {
        ...workspace,
        capability: { available: false, code: "MODEL_NOT_APPROVED" },
      },
      intent,
    ),
  ).toEqual({ kind: "stop" });
});
