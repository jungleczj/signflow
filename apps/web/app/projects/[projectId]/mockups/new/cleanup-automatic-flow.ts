import type { CleanupWorkspace } from "../../../../../src/lib/projects/cleanup-session-contract";
export type AutomaticCleanupIntent = Readonly<{
  sessionId: string;
  revision: number;
  jobId: string;
}>;
export type AutomaticCleanupStep =
  | { kind: "stop" | "wait" | "choose" | "empty" }
  | {
      kind: "generate";
      operation: "GENERATE" | "REFINE";
      detection: { jobId: string; candidateId: string };
    };
export function nextAutomaticCleanupStep(
  workspace: CleanupWorkspace,
  intent: AutomaticCleanupIntent | null,
): AutomaticCleanupStep {
  const session = workspace.session;
  if (
    !intent ||
    !session ||
    !workspace.sourceCurrent ||
    !session.sourceCurrent ||
    !workspace.writesApproved ||
    session.id !== intent.sessionId ||
    session.revision !== intent.revision
  )
    return { kind: "stop" };
  const job = workspace.jobs.find(
    (entry) =>
      entry.id === intent.jobId &&
      entry.sessionId === intent.sessionId &&
      entry.sessionRevision === intent.revision &&
      entry.operation === "DETECT",
  );
  if (!job) return { kind: "stop" };
  if (job.status === "QUEUED" || job.status === "RUNNING")
    return { kind: "wait" };
  if (job.status !== "DETECTED") return { kind: "stop" };
  const operation = job.sourceCleanupVersionId ? "REFINE" : "GENERATE";
  if (
    !(operation === "REFINE"
      ? workspace.operationCapabilities?.refine.available
      : workspace.capability.available)
  )
    return { kind: "stop" };
  const candidates = workspace.candidates.filter(
    (entry) => entry.jobId === intent.jobId,
  );
  if (!candidates.length) return { kind: "empty" };
  if (candidates.length !== 1 || candidates[0].ambiguous)
    return { kind: "choose" };
  return {
    kind: "generate",
    operation,
    detection: { jobId: intent.jobId, candidateId: candidates[0].id },
  };
}
