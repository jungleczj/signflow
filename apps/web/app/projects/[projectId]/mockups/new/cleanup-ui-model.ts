import type {
  CleanupWorkspace,
  CleanupVersion,
} from "../../../../../src/lib/projects/cleanup-session-contract";

export type CleanupPoint = Readonly<{ x: number; y: number }>;
export type CleanupPolygon = readonly CleanupPoint[];

export function cleanupPhotoCanvasKey(
  projectId: string,
  signId: string,
  photoVersionId: string,
): string {
  return `${projectId}:${signId}:${photoVersionId}`;
}

export function cleanupStatusFallback(input: {
  dimensionFeedback: string | null;
}): string | null {
  return input.dimensionFeedback;
}

export function cleanupControlAvailability(
  workspace: CleanupWorkspace | null,
): {
  generationAvailable: boolean;
  detectionAvailable: boolean;
  refinementAvailable: boolean;
  localPreviewMode: boolean;
  writesApproved: boolean;
} {
  const detectionAvailable =
    workspace?.operationCapabilities?.detect.available === true;
  const generationAvailable = workspace?.capability.available === true;
  const writesApproved =
    workspace?.writesApproved === true &&
    workspace.sourceCurrent &&
    workspace.session?.sourceCurrent !== false;
  return {
    generationAvailable,
    detectionAvailable,
    refinementAvailable:
      workspace?.operationCapabilities?.refine.available === true,
    // The primary Cleanup action must always create a persisted session
    // version. A page-only Gemini preview cannot satisfy its auto-save
    // contract, so leave the action unavailable until the session path is
    // approved instead of silently switching to a non-persisted result.
    localPreviewMode: false,
    writesApproved,
  };
}

export function cleanupJobFailureFeedback(
  workspace: CleanupWorkspace,
  watchedJobIds: ReadonlySet<string>,
): Readonly<{ jobId: string; message: string }> | null {
  const failed = workspace.jobs.find(
    (job) =>
      job.sessionRevision === workspace.session?.revision &&
      watchedJobIds.has(job.id) &&
      ["FAILED", "REJECTED", "MANUAL_REVIEW", "STALE"].includes(job.status),
  );
  const errorCode = failed?.errorCode;
  const safeErrorCode =
    typeof errorCode === "string" && /^[A-Z][A-Z0-9_]{1,99}$/.test(errorCode)
      ? errorCode
      : null;
  return failed
    ? {
        jobId: failed.id,
        message: safeErrorCode
          ? `Cleanup needs attention (${safeErrorCode}). Your current photo is unchanged.`
          : "Cleanup could not finish. Your current photo is unchanged.",
      }
    : null;
}

export function cleanupStatusPanelVisible(input: {
  busy: boolean;
  dismissed: boolean;
  applied?: boolean;
  error?: boolean;
}): boolean {
  return (
    !input.dismissed &&
    (input.error === true || (!input.busy && !input.applied))
  );
}

export function cleanupStatusIsError(message: string | null): boolean {
  return /failed|failure|needs attention|could not|unable to|taking longer/i.test(
    message ?? "",
  );
}

export function cleanupToolbarRestoreControls(input: {
  localPreviewMode: boolean;
  localPreviewExists: boolean;
  localPreviewApplied: boolean;
  presentationCanRestore: boolean;
  hasPersistedCandidate: boolean;
}): { canRestore: boolean; action: "LOCAL_PREVIEW" | "SESSION" } {
  const canRestore =
    input.presentationCanRestore ||
    (!input.localPreviewMode && input.hasPersistedCandidate) ||
    (input.localPreviewMode &&
      input.localPreviewExists &&
      input.localPreviewApplied);
  const action =
    input.localPreviewMode &&
    input.localPreviewExists &&
    (input.localPreviewApplied || !input.presentationCanRestore)
      ? "LOCAL_PREVIEW"
      : "SESSION";
  return { canRestore, action };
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
  const baselineMatchesCurrentPhoto = Boolean(
    workspace?.sourceCurrent &&
      session?.sourceCurrent &&
      session.baselinePhotoVersionId === workspace.photoVersionId &&
      isDirectSignedStorageUrl(sourceAssetUrl),
  );
  const baselineAssetUrl = baselineMatchesCurrentPhoto
    ? sourceAssetUrl
    : (session?.baselineAssetUrl ?? sourceAssetUrl);
  const versions =
    workspace?.sourceCurrent &&
    session?.sourceCurrent &&
    session.status !== "RESTORED"
      ? workspace.versions.filter(
          (version) =>
            version.photoVersionId === workspace.photoVersionId &&
            version.sessionId === session.id,
        )
      : [];
  const active =
    versions.find(
      (version) => version.id === session?.activeCleanupVersionId,
    ) ??
    (session?.status === "APPLIED"
      ? [...versions].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
      : undefined);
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

function isDirectSignedStorageUrl(value: string): boolean {
  try {
    return new URL(value).pathname.includes("/storage/v1/object/sign/");
  } catch {
    return false;
  }
}

function clamp(value: number, maximum = 1): number {
  return Math.max(0, Math.min(maximum, Number.isFinite(value) ? value : 0));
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
    reviewed?: boolean;
  } | null;
}): {
  baseUrl: string;
  candidateUrl: string | null;
  canApply: boolean;
  dimensionsMatch: boolean;
  canRestore: boolean;
} {
  const baselineAssetUrl = cleanupProjectAssetUrl(input.baselineAssetUrl);
  const activeAssetUrl = cleanupProjectAssetUrl(input.activeAssetUrl);
  const activeAssetIdentity = cleanupProjectAssetUrl(input.activeAssetUrl);
  const candidateAssetUrl = input.candidate
    ? cleanupProjectAssetUrl(input.candidate.assetUrl)
    : null;
  const dimensionsMatch = Boolean(
    input.candidate &&
      input.width &&
      input.height &&
      input.candidate.width === input.width &&
      input.candidate.height === input.height,
  );
  const canApply = Boolean(
    dimensionsMatch &&
      (input.candidate?.qaPassed || input.candidate?.reviewed === true),
  );
  const appliedComparison = Boolean(
    input.width && input.height && activeAssetIdentity !== baselineAssetUrl,
  );
  return {
    baseUrl: baselineAssetUrl,
    candidateUrl: dimensionsMatch
      ? candidateAssetUrl
      : appliedComparison
        ? activeAssetUrl
        : null,
    canApply,
    dimensionsMatch,
    canRestore: activeAssetIdentity !== baselineAssetUrl,
  };
}

function cleanupProjectAssetUrl(assetUrl: string): string {
  const url = new URL(assetUrl, "http://cleanup.local");
  if (
    url.origin !== "http://cleanup.local" ||
    !/^\/api\/projects\/\d+\/assets\/[0-9a-f]{64}$/.test(url.pathname)
  )
    return assetUrl;
  url.searchParams.delete("download");
  return `${url.pathname}${url.search}${url.hash}`;
}
