export type CleanupPoint = Readonly<{ x: number; y: number }>;
export type CleanupPolygons = readonly (readonly CleanupPoint[])[];
export type CleanupOperation =
  | "INIT"
  | "DETECT"
  | "GENERATE"
  | "REFINE"
  | "APPLY"
  | "RESTORE"
  | "CANCEL";
export type CleanupGoal = "REMOVE_RESIDUAL" | "REPAIR_TEXTURE" | "REPAIR_SEAM";
export type CleanupCommandResult = Readonly<{
  sessionId: string;
  revision: number;
  jobId: string | null;
  status: string;
  activeCleanupVersionId: string | null;
  replayed: boolean;
}>;
export type CleanupVersion = Readonly<{
  id: string;
  jobId: string;
  sessionId: string;
  photoVersionId: string;
  contentHash: string;
  assetUrl: string;
  mimeType: "image/png";
  widthPixels: number;
  heightPixels: number;
  removeMask: CleanupPolygons;
  keepMask: CleanupPolygons;
  createdAt: string;
}>;
export type CleanupWorkspace = Readonly<{
  projectId: string;
  organizationId: string;
  signId: string;
  photoVersionId: string;
  sourceCurrent: boolean;
  session: Readonly<{
    id: string;
    revision: number;
    status: string;
    baselinePhotoVersionId: string;
    baselineContentHash: string;
    baselineAssetUrl: string;
    activeCleanupVersionId: string | null;
    sourceCurrent: boolean;
  }> | null;
  jobs: readonly Readonly<{
    id: string;
    sessionId: string;
    operation: string;
    status: string;
    sessionRevision: number;
    cleanupVersionId: string | null;
    sourceCleanupVersionId?: string | null;
    correctionGoal?: CleanupGoal | null;
    errorCode: string | null;
  }>[];
  candidates: readonly Readonly<{
    jobId: string;
    id: string;
    label: string;
    confidence: number;
    ambiguous: boolean;
    removeMask: CleanupPolygons;
    keepMask: CleanupPolygons;
  }>[];
  versions: readonly CleanupVersion[];
  capability: Readonly<{ available: boolean; code: string }>;
  operationCapabilities?: Readonly<{
    detect: Readonly<{ available: boolean; code: string }>;
    refine: Readonly<{ available: boolean; code: string }>;
  }>;
  writesApproved: boolean;
}>;

const operations = new Set<CleanupOperation>([
  "INIT",
  "DETECT",
  "GENERATE",
  "REFINE",
  "APPLY",
  "RESTORE",
  "CANCEL",
]);
export function cleanupOperation(value: unknown): CleanupOperation {
  if (typeof value !== "string" || !operations.has(value as CleanupOperation))
    throw new Error("CLEANUP_BODY_INVALID");
  return value as CleanupOperation;
}

export function cleanupPayload(
  operation: CleanupOperation,
  value: unknown,
): Readonly<Record<string, unknown>> {
  const input = record(value);
  const photoVersionId = id(input.photoVersionId);
  const expectedRevision = revision(input.expectedRevision);
  const sessionId = input.sessionId == null ? null : id(input.sessionId);
  if (
    (!sessionId && operation !== "DETECT" && operation !== "INIT") ||
    (!sessionId && expectedRevision !== 0)
  )
    throw new Error("CLEANUP_BODY_INVALID");
  const base = { photoVersionId, sessionId, expectedRevision };
  const note = input.correctionText;
  if (note !== undefined && (typeof note !== "string" || note.length > 500))
    throw new Error("CLEANUP_BODY_INVALID");
  if (input.removeMask !== undefined || input.keepMask !== undefined)
    throw new Error("CLEANUP_BODY_INVALID");
  if (operation === "DETECT") {
    if (input.cleanupVersionId == null) return base;
    if (!sessionId) throw new Error("CLEANUP_BODY_INVALID");
    return {
      ...base,
      cleanupVersionId: id(input.cleanupVersionId),
      correctionGoal: goal(input.correctionGoal),
    };
  }
  if (operation === "INIT" || operation === "RESTORE") return base;
  if (operation === "CANCEL") return { ...base, jobId: id(input.jobId) };
  if (operation === "APPLY")
    return { ...base, cleanupVersionId: id(input.cleanupVersionId) };
  const detectionJobId = id(input.detectionJobId);
  if (
    typeof input.candidateId !== "string" ||
    !/^[a-zA-Z0-9_.-]{1,80}$/.test(input.candidateId)
  )
    throw new Error("CLEANUP_BODY_INVALID");
  const detection = { detectionJobId, candidateId: input.candidateId };
  if (operation === "GENERATE")
    return {
      ...base,
      ...detection,
      ...(note !== undefined ? { correctionText: note } : {}),
    };
  return {
    ...base,
    cleanupVersionId: id(input.cleanupVersionId),
    ...detection,
    correctionGoal: goal(input.correctionGoal),
    ...(note !== undefined ? { correctionText: note } : {}),
  };
}

function goal(value: unknown): CleanupGoal {
  if (
    !["REMOVE_RESIDUAL", "REPAIR_TEXTURE", "REPAIR_SEAM"].includes(
      String(value),
    )
  )
    throw new Error("CLEANUP_BODY_INVALID");
  return value as CleanupGoal;
}

export function cleanupWorkspaceFromApi(value: unknown): CleanupWorkspace {
  try {
    const root = record(value);
    const projectId = id(root.projectId),
      organizationId = id(root.organizationId),
      signId = id(root.signId),
      photoVersionId = id(root.photoVersionId);
    const sourceCurrent = boolean(root.sourceCurrent);
    const rawSession = root.session == null ? null : record(root.session);
    const session = rawSession
      ? {
          id: id(rawSession.id),
          revision: revision(rawSession.revision),
          status: text(rawSession.status),
          baselinePhotoVersionId: id(rawSession.baselinePhotoVersionId),
          baselineContentHash: hash(rawSession.baselineContentHash),
          baselineAssetUrl: assetUrl(
            projectId,
            hash(rawSession.baselineContentHash),
          ),
          activeCleanupVersionId: nullableId(rawSession.activeCleanupVersionId),
          sourceCurrent: boolean(rawSession.sourceCurrent ?? sourceCurrent),
        }
      : null;
    const jobs = array(root.jobs).map((entry) => {
      const job = record(entry);
      return {
        id: id(job.id),
        sessionId: id(job.sessionId),
        operation: text(job.operation),
        status: text(job.status),
        sessionRevision: revision(job.sessionRevision),
        cleanupVersionId: nullableId(job.cleanupVersionId),
        sourceCleanupVersionId: nullableId(job.sourceCleanupVersionId),
        correctionGoal:
          job.correctionGoal == null ? null : goal(job.correctionGoal),
        errorCode: job.errorCode == null ? null : text(job.errorCode),
      };
    });
    const candidates = array(root.candidates).map((entry) => {
      const candidate = record(entry);
      return {
        jobId: id(candidate.jobId),
        id: text(candidate.id),
        label: text(candidate.label),
        confidence: normalized(candidate.confidence),
        ambiguous: boolean(candidate.ambiguous),
        removeMask: polygons(candidate.removeMask),
        keepMask: polygons(candidate.keepMask ?? []),
      };
    });
    const versions = array(root.versions).map((entry): CleanupVersion => {
      const version = record(entry);
      if (
        version.mimeType !== "image/png" ||
        id(version.sessionId) !== session?.id ||
        id(version.photoVersionId) !== photoVersionId
      )
        throw new Error();
      return {
        id: id(version.id),
        jobId: id(version.jobId),
        sessionId: id(version.sessionId),
        photoVersionId: id(version.photoVersionId),
        contentHash: hash(version.contentHash),
        assetUrl: assetUrl(projectId, hash(version.contentHash)),
        mimeType: "image/png",
        widthPixels: positiveInteger(version.widthPixels),
        heightPixels: positiveInteger(version.heightPixels),
        removeMask: polygons(version.removeMask),
        keepMask: polygons(version.keepMask ?? []),
        createdAt: text(version.createdAt),
      };
    });
    if (session && jobs.some((job) => job.sessionId !== session.id))
      throw new Error();
    if (
      session?.activeCleanupVersionId &&
      !versions.some((version) => version.id === session.activeCleanupVersionId)
    )
      throw new Error();
    const capability =
      root.capability == null
        ? { available: false, code: "CLEANUP_CAPABILITY_UNKNOWN" }
        : record(root.capability);
    const oc =
      root.operationCapabilities == null
        ? null
        : record(root.operationCapabilities);
    const parseCapability = (value: unknown) => {
      const c = record(value);
      return { available: boolean(c.available), code: text(c.code) };
    };
    return {
      projectId,
      organizationId,
      signId,
      photoVersionId,
      sourceCurrent,
      session,
      jobs,
      candidates,
      versions,
      capability: {
        available: boolean(capability.available),
        code: text(capability.code),
      },
      ...(oc
        ? {
            operationCapabilities: {
              detect: parseCapability(oc.detect),
              refine: parseCapability(oc.refine),
            },
          }
        : {}),
      writesApproved: root.writesApproved === true,
    };
  } catch {
    throw new Error("CLEANUP_WORKSPACE_INVALID");
  }
}

export function cleanupCommandResult(value: unknown): CleanupCommandResult {
  const result = record(value);
  return {
    sessionId: id(result.sessionId),
    revision: revision(result.revision),
    jobId: nullableId(result.jobId),
    status: text(result.status),
    activeCleanupVersionId: nullableId(result.activeCleanupVersionId),
    replayed: boolean(result.replayed),
  };
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("CLEANUP_BODY_INVALID");
  return value as Record<string, unknown>;
}
function array(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error();
  return value;
}
function id(value: unknown): string {
  const result =
    typeof value === "number" && Number.isSafeInteger(value)
      ? String(value)
      : value;
  if (typeof result !== "string" || !/^[1-9]\d{0,18}$/.test(result))
    throw new Error("CLEANUP_BODY_INVALID");
  return result;
}
function nullableId(value: unknown): string | null {
  return value == null ? null : id(value);
}
function revision(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
    throw new Error("CLEANUP_BODY_INVALID");
  return value;
}
function positiveInteger(value: unknown): number {
  const result = revision(value);
  if (!result || result > 40_000_000) throw new Error();
  return result;
}
function text(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.length > 1000)
    throw new Error();
  return value;
}
function hash(value: unknown): string {
  const result = text(value);
  if (!/^[a-f0-9]{64}$/.test(result)) throw new Error();
  return result;
}
function boolean(value: unknown): boolean {
  if (typeof value !== "boolean") throw new Error();
  return value;
}
function normalized(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 1
  )
    throw new Error("CLEANUP_BODY_INVALID");
  return value;
}
function polygons(value: unknown): CleanupPolygons {
  const list = array(value);
  if (list.length > 32) throw new Error("CLEANUP_BODY_INVALID");
  return list.map((entry) => {
    const points = array(entry);
    if (points.length < 3 || points.length > 256)
      throw new Error("CLEANUP_BODY_INVALID");
    return points.map((point) => {
      const input = record(point);
      return { x: normalized(input.x), y: normalized(input.y) };
    });
  });
}
function assetUrl(projectId: string, contentHash: string): string {
  return `/api/projects/${encodeURIComponent(projectId)}/assets/${contentHash}`;
}
