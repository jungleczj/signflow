import type { CleanupWorkspace } from "../../../../../src/lib/projects/cleanup-session-contract";
export type AutomaticCleanupIntent = Readonly<{
  sessionId: string;
  revision: number;
  jobId: string;
}>;
export type AutomaticCleanupStep =
  | { kind: "stop" | "wait" | "empty" }
  | {
      kind: "generate";
      operation: "GENERATE" | "REFINE";
      detection: { jobId: string; candidateId: string };
    };

export function strongestCleanupCandidate(
  candidates: CleanupWorkspace["candidates"],
): CleanupWorkspace["candidates"][number] | null {
  if (!candidates.length) return null;
  const topConfidence = Math.max(
    ...candidates.map((entry) => entry.confidence),
  );
  const plausible = candidates.filter(
    (entry) =>
      entry.confidence >= 0.6 && entry.confidence >= topConfidence - 0.05,
  );
  const area = (candidate: CleanupWorkspace["candidates"][number]) =>
    candidate.removeMask.reduce((total, polygon) => {
      let doubled = 0;
      for (let index = 0; index < polygon.length; index += 1) {
        const current = polygon[index];
        const next = polygon[(index + 1) % polygon.length];
        doubled += current.x * next.y - next.x * current.y;
      }
      return total + Math.abs(doubled) / 2;
    }, 0);
  return (
    [...plausible].sort(
      (left, right) =>
        area(right) - area(left) ||
        right.confidence - left.confidence ||
        left.id.localeCompare(right.id),
    )[0] ?? null
  );
}
export function nextAutomaticCleanupStep(
  workspace: CleanupWorkspace,
  intent: AutomaticCleanupIntent | null,
): AutomaticCleanupStep {
  const session = workspace.session;
  if (!intent || !workspace.sourceCurrent || !workspace.writesApproved)
    return { kind: "stop" };
  if (!session || session.revision < intent.revision) return { kind: "wait" };
  if (
    !session.sourceCurrent ||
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
  const target = strongestCleanupCandidate(candidates);
  if (!target) return { kind: "empty" };
  return {
    kind: "generate",
    operation,
    detection: { jobId: intent.jobId, candidateId: target.id },
  };
}

export function recoverAutomaticCleanupIntent(
  workspace: CleanupWorkspace,
): AutomaticCleanupIntent | null {
  const session = workspace.session;
  if (
    !workspace.sourceCurrent ||
    !workspace.writesApproved ||
    !session?.sourceCurrent ||
    session.status !== "READY"
  )
    return null;
  const currentJobs = workspace.jobs.filter(
    (job) =>
      job.sessionId === session.id && job.sessionRevision === session.revision,
  );
  if (currentJobs.some((job) => job.operation !== "DETECT")) return null;
  const detection = currentJobs.find(
    (job) =>
      job.operation === "DETECT" &&
      job.status === "DETECTED" &&
      (!job.sourceCleanupVersionId ||
        job.sourceCleanupVersionId === session.activeCleanupVersionId) &&
      workspace.candidates.some((candidate) => candidate.jobId === job.id),
  );
  return detection
    ? { sessionId: session.id, revision: session.revision, jobId: detection.id }
    : null;
}

export function readyAutomaticCleanupVersion(
  workspace: CleanupWorkspace,
): string | null {
  const session = workspace.session;
  if (
    !workspace.sourceCurrent ||
    !workspace.writesApproved ||
    !session ||
    !session.sourceCurrent ||
    session.status !== "CANDIDATE_READY"
  )
    return null;
  const jobs = workspace.jobs.filter(
    (entry) =>
      entry.sessionId === session.id &&
      entry.sessionRevision === session.revision &&
      (entry.operation === "GENERATE" || entry.operation === "REFINE") &&
      entry.status === "SUCCEEDED" &&
      entry.cleanupVersionId !== null,
  );
  if (jobs.length !== 1) return null;
  const job = jobs[0];
  if (!job?.cleanupVersionId) return null;
  const version = workspace.versions.find(
    (entry) =>
      entry.id === job.cleanupVersionId &&
      entry.jobId === job.id &&
      entry.sessionId === session.id &&
      entry.photoVersionId === workspace.photoVersionId,
  );
  return version && version.id !== session.activeCleanupVersionId
    ? version.id
    : null;
}
