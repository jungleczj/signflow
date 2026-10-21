import { expect, it } from "vitest";
import type { CleanupWorkspace } from "../../../../../src/lib/projects/cleanup-session-contract";
import { nextAutomaticCleanupStep } from "./cleanup-automatic-flow";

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
      status: "DETECTED",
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
it("requires target confirmation for ambiguous or multiple signs rather than erasing arbitrarily", () => {
  const workspace = detected();
  expect(
    nextAutomaticCleanupStep(
      {
        ...workspace,
        candidates: [{ ...workspace.candidates[0], ambiguous: true }],
      },
      intent,
    ),
  ).toEqual({ kind: "choose" });
  expect(
    nextAutomaticCleanupStep(
      {
        ...workspace,
        candidates: [
          ...workspace.candidates,
          { ...workspace.candidates[0], id: "other" },
        ],
      },
      intent,
    ),
  ).toEqual({ kind: "choose" });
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
