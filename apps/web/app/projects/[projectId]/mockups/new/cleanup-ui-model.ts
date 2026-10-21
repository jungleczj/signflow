import type {
  CleanupWorkspace,
  CleanupVersion,
} from "../../../../../src/lib/projects/cleanup-session-contract";

export type CleanupPoint = Readonly<{ x: number; y: number }>;
export type CleanupPolygon = readonly CleanupPoint[];
export function cleanupControlAvailability(
  workspace: CleanupWorkspace | null,
): {
  generationAvailable: boolean;
  detectionAvailable: boolean;
  refinementAvailable: boolean;
  writesApproved: boolean;
} {
  return {
    generationAvailable: workspace?.capability.available === true,
    detectionAvailable:
      workspace?.operationCapabilities?.detect.available === true,
    refinementAvailable:
      workspace?.operationCapabilities?.refine.available === true,
    writesApproved:
      workspace?.writesApproved === true &&
      workspace.sourceCurrent &&
      workspace.session?.sourceCurrent !== false,
  };
}
export function cleanupSessionView(
  workspace: CleanupWorkspace | null,
  sourceAssetUrl: string,
): {
  activeAssetUrl: string;
  baselineAssetUrl: string;
  candidate: CleanupVersion | null;
  unappliedReference: CleanupVersion | null;
  decisionJobId: string | null;
  correctionVersion: CleanupVersion | null;
  pendingJobId: string | null;
} {
  const session = workspace?.session;
  const baselineAssetUrl = session?.baselineAssetUrl ?? sourceAssetUrl;
  const active = workspace?.versions.find(
    (version) => version.id === session?.activeCleanupVersionId,
  );
  const currentJobs =
    workspace?.sourceCurrent && session?.sourceCurrent
      ? workspace.jobs.filter((job) => job.sessionRevision === session.revision)
      : [];
  const candidateJob =
    session?.status === "CANDIDATE_READY"
      ? currentJobs.find((job) => job.status === "SUCCEEDED")
      : null;
  const candidate =
    workspace?.versions.find(
      (version) =>
        version.id === candidateJob?.cleanupVersionId &&
        version.jobId === candidateJob.id,
    ) ?? null;
  const pendingJob = currentJobs.find(
    (job) => job.status === "QUEUED" || job.status === "RUNNING",
  );
  const refineJob = currentJobs.find(
    (job) =>
      (job.operation === "REFINE" ||
        (job.operation === "DETECT" && job.sourceCleanupVersionId)) &&
      [
        "QUEUED",
        "RUNNING",
        "FAILED",
        "REJECTED",
        "MANUAL_REVIEW",
        "STALE",
        "DETECTED",
      ].includes(job.status),
  );
  const refineSource =
    workspace?.versions.find(
      (version) => version.id === refineJob?.sourceCleanupVersionId,
    ) ?? null;
  const unappliedReference =
    !candidate && refineSource && refineSource.id !== active?.id
      ? refineSource
      : null;
  return {
    activeAssetUrl: active?.assetUrl ?? baselineAssetUrl,
    baselineAssetUrl,
    candidate,
    unappliedReference,
    decisionJobId:
      pendingJob?.id ??
      candidateJob?.id ??
      currentJobs.find((job) => job.status === "DETECTED")?.id ??
      (unappliedReference ? (refineJob?.id ?? null) : null),
    pendingJobId: pendingJob?.id ?? null,
    correctionVersion:
      workspace?.sourceCurrent && session?.sourceCurrent
        ? (candidate ?? refineSource ?? active ?? null)
        : null,
  };
}

function clamp(value: number, maximum = 1): number {
  return Math.max(0, Math.min(maximum, Number.isFinite(value) ? value : 0));
}

export function comparisonPosition(
  clientX: number,
  frame: { left: number; width: number },
): number {
  return frame.width > 0
    ? clamp(((clientX - frame.left) / frame.width) * 100, 100)
    : 50;
}

export function comparisonKeyboardPosition(
  position: number,
  key: string,
): number | null {
  if (key === "Home") return 0;
  if (key === "End") return 100;
  if (key === "ArrowLeft" || key === "ArrowDown")
    return clamp(position - 5, 100);
  if (key === "ArrowRight" || key === "ArrowUp")
    return clamp(position + 5, 100);
  return null;
}

export function selectionRectangle(
  start: CleanupPoint,
  end: CleanupPoint,
): CleanupPolygon | null {
  const left = clamp(Math.min(start.x, end.x));
  const right = clamp(Math.max(start.x, end.x));
  const top = clamp(Math.min(start.y, end.y));
  const bottom = clamp(Math.max(start.y, end.y));
  if (right - left < 0.002 || bottom - top < 0.002) return null;
  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom },
  ];
}

export function cleanupPresentation(input: {
  width: number | null;
  height: number | null;
  activeAssetUrl: string;
  baselineAssetUrl: string;
  candidate: {
    id: string;
    assetUrl: string;
    width: number;
    height: number;
    qaPassed: boolean;
  } | null;
}): {
  baseUrl: string;
  candidateUrl: string | null;
  canApply: boolean;
  canRestore: boolean;
} {
  const canApply = Boolean(
    input.candidate?.qaPassed &&
      input.width &&
      input.height &&
      input.candidate.width === input.width &&
      input.candidate.height === input.height,
  );
  const appliedComparison =
    !input.candidate &&
    input.width &&
    input.height &&
    input.activeAssetUrl !== input.baselineAssetUrl;
  return {
    baseUrl: appliedComparison ? input.baselineAssetUrl : input.activeAssetUrl,
    candidateUrl: canApply
      ? input.candidate!.assetUrl
      : appliedComparison
        ? input.activeAssetUrl
        : null,
    canApply,
    canRestore: input.activeAssetUrl !== input.baselineAssetUrl,
  };
}
