import sharp from "sharp";

import {
  compositeCleanupResult,
  rasterizeCleanupMask,
  validateCleanupMask,
  type CleanupPolygon,
} from "./cleanup-processing";
import { verifyProtectedPixels } from "./protected-region-qa";
import {
  cleanupPendingProfileAllowed,
  cleanupEvaluationApplies,
  type CleanupEvaluationScope,
} from "./cleanup-evaluation";

type Polygons = readonly CleanupPolygon[];
type Usage = Readonly<Record<string, number>>;
export type CleanupWorkerProfile = Readonly<{
  routeKey: string;
  provider: string;
  modelId: string;
  purpose: string;
  status: string;
  evaluatedAt: string | null;
  unitCostMicros: number | null;
  promptTemplate: string;
  requestLimits: Readonly<Record<string, unknown>>;
  outputSchema: Readonly<Record<string, unknown>>;
}>;
export type CleanupWorkerAsset = Readonly<{
  contentHash: string;
  storageObjectName: string;
  mimeType: string;
  widthPixels: number;
  heightPixels: number;
}>;
export type CleanupWorkerClaim = Readonly<{
  actorUserId?: string;
  createdAt?: string;
  jobId: string;
  sessionId: string;
  organizationId: string;
  projectId: string;
  signId: string;
  operation: "DETECT" | "GENERATE" | "REFINE";
  sessionRevision: number;
  photoVersionId: string;
  source: CleanupWorkerAsset;
  baseline: CleanupWorkerAsset & Readonly<{ photoVersionId: string }>;
  removeMask: unknown;
  keepMask: unknown;
  inheritedRemoveMask: unknown;
  inheritedKeepMask: unknown;
  correctionGoal: string | null;
  leaseToken: string;
  profile: CleanupWorkerProfile;
}>;
export type CleanupWorkerCandidate = Readonly<{
  id: string;
  label: string;
  confidence: number;
  ambiguous: boolean;
  removeMask: Polygons;
  keepMask: Polygons;
}>;
type ModelSnapshot = Readonly<{
  provider: string;
  modelId: string;
  routeKey: string;
  evaluatedAt: string | null;
}>;
export type CleanupWorkerResult =
  | Readonly<{
      status: "DETECTED";
      candidates: readonly CleanupWorkerCandidate[];
      inputHash: string;
      modelSnapshot: ModelSnapshot;
      usage: Usage;
    }>
  | Readonly<{
      status: "SUCCEEDED";
      contentHash: string;
      storageObjectName: string;
      inputHash: string;
      mimeType: "image/png";
      widthPixels: number;
      heightPixels: number;
      qaReport: Readonly<{
        accepted: true;
        outsideChangedPixels: 0;
        baselineHash: string;
      }>;
      modelSnapshot: ModelSnapshot;
      usage: Usage;
      cumulativeRemoveMask: Polygons;
      cumulativeKeepMask: Polygons;
    }>
  | Readonly<{ status: "FAILED" | "REJECTED"; errorCode: string }>;
export type CleanupWorkerCompletion = Readonly<{
  jobId: string;
  status: string;
  cleanupVersionId: string | null;
  replayed: boolean;
}>;
export interface CleanupSessionWorkerDependencies {
  evaluationScope?: CleanupEvaluationScope;
  claim: (jobId: string) => Promise<unknown>;
  loadBlob: (storageObjectName: string) => Promise<Uint8Array>;
  detect: (
    source: Uint8Array,
    claim: CleanupWorkerClaim,
    baseline?: Uint8Array,
  ) => Promise<unknown>;
  fill: (
    source: Uint8Array,
    mask: Uint8Array,
    claim: CleanupWorkerClaim,
  ) => Promise<unknown>;
  storeBlob: (
    bytes: Uint8Array,
    hash: string,
    claim: CleanupWorkerClaim,
  ) => Promise<Readonly<{ storageObjectName: string }>>;
  complete: (
    jobId: string,
    lease: string,
    result: CleanupWorkerResult,
  ) => Promise<CleanupWorkerCompletion>;
  hash: (bytes: Uint8Array) => string | Promise<string>;
}
const MAX_PIXELS = 40_000_000;
const MAX_BYTES = 12 * 1024 * 1024;
const HASH = /^[0-9a-f]{64}$/;
// Fixed provider-domain diagnostics, never a regex accepting arbitrary messages.
// Kept at the detect/fill boundary so other dependency failures stay sanitized.
const providerErrorCodes = new Set(
  [
    "EXECUTOR_DISABLED",
    "EVALUATION_SCOPE_DENIED",
    "MODEL_NOT_APPROVED",
    "ROUTE_INVALID",
    "CREDENTIAL_MISSING",
    "LIMITS_INVALID",
    "ENDPOINT_INVALID",
    "HTTP_BAD_REQUEST",
    "HTTP_BAD_REQUEST_INVALID_ARGUMENT",
    "HTTP_BAD_REQUEST_RESPONSE_FORMAT",
    "HTTP_BAD_REQUEST_OUTPUT_SCHEMA",
    "HTTP_BAD_REQUEST_GENERATION_CONFIG",
    "HTTP_BAD_REQUEST_REQUEST_CONTENT",
    "HTTP_UNAUTHORIZED",
    "HTTP_FORBIDDEN",
    "HTTP_NOT_FOUND",
    "HTTP_TIMEOUT",
    "HTTP_RATE_LIMITED",
    "HTTP_SERVER_ERROR",
    "HTTP_FAILED",
    "TIMEOUT",
    "REQUEST_FAILED",
    "RESPONSE_INVALID",
    "RESPONSE_TOO_LARGE",
    "DETECTION_INVALID",
    "DETECTION_CANDIDATES_INVALID",
    "DETECTION_FINISH_INVALID",
    "DETECTION_PARTS_INVALID",
    "DETECTION_SHAPE_INVALID",
    "DETECTION_JSON_INVALID",
    "DETECTION_PROMPT_BLOCKED",
    "DETECTION_MAX_TOKENS",
    "POLL_URL_INVALID",
    "DOWNLOAD_URL_INVALID",
    "OUTPUT_INVALID",
    "GENERATION_REJECTED",
    "POLL_EXHAUSTED",
  ].map((suffix) => `CLEANUP_PROVIDER_${suffix}`),
);
const operations = {
  DETECT: {
    routeKey: "image.cleanup.detect",
    purpose: "SIGN_COMPONENT_DETECTION",
  },
  GENERATE: { routeKey: "image.cleanup.generate", purpose: "SIGN_REMOVAL" },
  REFINE: {
    routeKey: "image.cleanup.refine",
    purpose: "SIGN_REMOVAL_REFINEMENT",
  },
} as const;

class WorkerError extends Error {
  constructor(
    readonly code: string,
    readonly status: "FAILED" | "REJECTED" = "REJECTED",
  ) {
    super(code);
  }
}

export async function executeCleanupSessionJob(
  jobId: string,
  dependencies: CleanupSessionWorkerDependencies,
): Promise<CleanupWorkerCompletion | null> {
  if (!validId(jobId)) throw new Error("CLEANUP_JOB_INVALID");
  let rawClaim: unknown;
  try {
    rawClaim = await dependencies.claim(jobId);
  } catch {
    throw new Error("CLEANUP_CLAIM_FAILED");
  }
  if (rawClaim === null) return null;
  let claim: CleanupWorkerClaim;
  try {
    claim = claimFromApi(rawClaim, jobId);
  } catch {
    throw new Error("CLEANUP_CLAIM_INVALID");
  }
  let result: CleanupWorkerResult;
  try {
    result = await processClaim(claim, dependencies);
  } catch (error) {
    result =
      error instanceof WorkerError
        ? { status: error.status, errorCode: error.code }
        : { status: "FAILED", errorCode: "CLEANUP_PROCESSING_FAILED" };
  }
  // A completion request can commit even if its response is lost. Leave an
  // uncertain lease for audited recovery; never submit a second result here.
  try {
    const completion = await dependencies.complete(
      jobId,
      claim.leaseToken,
      result,
    );
    if (
      completion.jobId !== jobId ||
      typeof completion.replayed !== "boolean" ||
      ![
        "DETECTED",
        "SUCCEEDED",
        "FAILED",
        "REJECTED",
        "CANCELLED",
        "STALE",
        "MANUAL_REVIEW",
      ].includes(completion.status) ||
      (completion.cleanupVersionId !== null &&
        !validId(completion.cleanupVersionId)) ||
      (completion.status === "SUCCEEDED") !==
        (completion.cleanupVersionId !== null) ||
      (completion.status !== result.status &&
        !["CANCELLED", "STALE", "MANUAL_REVIEW"].includes(completion.status))
    ) {
      throw new Error();
    }
    return completion;
  } catch {
    throw new Error("CLEANUP_FINALIZATION_FAILED");
  }
}

async function processClaim(
  claim: CleanupWorkerClaim,
  dependencies: CleanupSessionWorkerDependencies,
): Promise<CleanupWorkerResult> {
  approvedProfile(claim, dependencies.evaluationScope);
  const source = await loadVerifiedAsset(claim.source, dependencies);
  if (
    claim.source.widthPixels !== claim.baseline.widthPixels ||
    claim.source.heightPixels !== claim.baseline.heightPixels ||
    (claim.source.contentHash === claim.baseline.contentHash &&
      claim.source.mimeType !== claim.baseline.mimeType) ||
    (claim.operation === "GENERATE" &&
      claim.source.contentHash !== claim.baseline.contentHash)
  ) {
    throw new WorkerError("CLEANUP_SOURCE_INVALID");
  }
  const modelSnapshot = {
    provider: claim.profile.provider,
    modelId: claim.profile.modelId,
    routeKey: claim.profile.routeKey,
    evaluatedAt: claim.profile.evaluatedAt,
  };
  if (claim.operation === "DETECT") {
    let detectionBaseline: Uint8Array | undefined;
    if (claim.source.contentHash !== claim.baseline.contentHash) {
      if (
        !["REMOVE_RESIDUAL", "REPAIR_TEXTURE", "REPAIR_SEAM"].includes(
          claim.correctionGoal ?? "",
        )
      )
        throw new WorkerError("CLEANUP_CORRECTION_INVALID");
      detectionBaseline = await loadVerifiedAsset(claim.baseline, dependencies);
      const inheritedMask = await safe(
        () =>
          rasterizeCleanupMask({
            width: claim.source.widthPixels,
            height: claim.source.heightPixels,
            mask: validateCleanupMask({
              remove: claim.inheritedRemoveMask,
              keep: claim.inheritedKeepMask,
            }),
          }),
        "CLEANUP_MASK_INVALID",
      );
      const qa = await verifyProtectedPixels({
        source: detectionBaseline,
        output: source,
        removeMask: inheritedMask,
      });
      if (!qa.accepted) throw new WorkerError("CLEANUP_INHERITED_QA_REJECTED");
    }
    const detected = await safe(
      () => dependencies.detect(source, claim, detectionBaseline),
      "CLEANUP_PROVIDER_FAILED",
      "FAILED",
    );
    const parsed = await safe(async () => {
      const body = record(detected);
      exactKeys(body, ["candidates", "usage"]);
      if (!Array.isArray(body.candidates) || body.candidates.length > 16)
        throw new Error();
      const ids = new Set<string>();
      const candidates: CleanupWorkerCandidate[] = [];
      for (const value of body.candidates) {
        const candidate = record(value);
        exactKeys(candidate, [
          "id",
          "label",
          "confidence",
          "ambiguous",
          "removeMask",
          "keepMask",
        ]);
        const id = boundedText(candidate.id, 100),
          label = boundedText(candidate.label, 200);
        if (
          !/^[a-zA-Z0-9_.-]+$/.test(id) ||
          ids.has(id) ||
          typeof candidate.confidence !== "number" ||
          !Number.isFinite(candidate.confidence) ||
          candidate.confidence < 0 ||
          candidate.confidence > 1 ||
          typeof candidate.ambiguous !== "boolean"
        )
          throw new Error();
        ids.add(id);
        strictPolygonKeys(candidate.removeMask);
        strictPolygonKeys(candidate.keepMask);
        const mask = validateCleanupMask({
          remove: candidate.removeMask,
          keep: candidate.keepMask,
        });
        await rasterizeCleanupMask({
          width: claim.source.widthPixels,
          height: claim.source.heightPixels,
          mask,
        });
        candidates.push({
          id,
          label,
          confidence: candidate.confidence,
          ambiguous: candidate.ambiguous,
          removeMask: mask.remove,
          keepMask: mask.keep,
        });
      }
      return { candidates, usage: usageFromApi(body.usage) };
    }, "CLEANUP_DETECTION_INVALID");
    return {
      status: "DETECTED",
      ...parsed,
      inputHash: claim.source.contentHash,
      modelSnapshot,
    };
  }

  const dimensions = {
    width: claim.source.widthPixels,
    height: claim.source.heightPixels,
  };
  const masks = await safe(async () => {
    const current = validateCleanupMask({
      remove: claim.removeMask,
      keep: claim.keepMask,
    });
    const inherited =
      claim.operation === "REFINE"
        ? validateCleanupMask({
            remove: claim.inheritedRemoveMask,
            keep: claim.inheritedKeepMask,
          })
        : validateCleanupMask({ remove: [], keep: [] });
    const cumulative = validateCleanupMask({
      remove: [...inherited.remove, ...current.remove],
      keep: [...inherited.keep, ...current.keep],
    });
    const patch = validateCleanupMask({
      remove: current.remove,
      keep: cumulative.keep,
    });
    const patchBytes = await rasterizeCleanupMask({
      ...dimensions,
      mask: patch,
    });
    const cumulativeBytes = await rasterizeCleanupMask({
      ...dimensions,
      mask: cumulative,
    });
    const inheritedBytes =
      claim.operation === "REFINE"
        ? await rasterizeCleanupMask({ ...dimensions, mask: inherited })
        : null;
    return { cumulative, patchBytes, cumulativeBytes, inheritedBytes };
  }, "CLEANUP_MASK_INVALID");
  if (
    claim.operation === "REFINE" &&
    !["REMOVE_RESIDUAL", "REPAIR_TEXTURE", "REPAIR_SEAM"].includes(
      claim.correctionGoal ?? "",
    )
  ) {
    throw new WorkerError("CLEANUP_CORRECTION_INVALID");
  }
  const baseline =
    claim.source.contentHash === claim.baseline.contentHash
      ? source
      : await loadVerifiedAsset(claim.baseline, dependencies);
  if (masks.inheritedBytes) {
    const inheritedQa = await verifyProtectedPixels({
      source: baseline,
      output: source,
      removeMask: masks.inheritedBytes,
    });
    const cumulativeQa = await verifyProtectedPixels({
      source: baseline,
      output: source,
      removeMask: masks.cumulativeBytes,
    });
    if (!inheritedQa.accepted || !cumulativeQa.accepted)
      throw new WorkerError("CLEANUP_INHERITED_QA_REJECTED");
  }
  const response = await safe(
    () => dependencies.fill(source, masks.patchBytes, claim),
    "CLEANUP_PROVIDER_FAILED",
    "FAILED",
  );
  const filled = await safe(async () => {
    const body = record(response);
    exactKeys(body, ["bytes", "usage"]);
    if (!(body.bytes instanceof Uint8Array)) throw new Error();
    await verifyImage(body.bytes, { ...claim.source, mimeType: "image/png" });
    return { bytes: body.bytes, usage: usageFromApi(body.usage) };
  }, "CLEANUP_OUTPUT_INVALID");
  const output = await safe(
    () =>
      compositeCleanupResult({
        sourceBytes: source,
        outputBytes: filled.bytes,
        maskBytes: masks.patchBytes,
      }),
    "CLEANUP_OUTPUT_INVALID",
  );
  const patchQa = await verifyProtectedPixels({
    source,
    output,
    removeMask: masks.patchBytes,
  });
  const baselineQa = await verifyProtectedPixels({
    source: baseline,
    output,
    removeMask: masks.cumulativeBytes,
  });
  if (!patchQa.accepted || !baselineQa.accepted)
    throw new WorkerError("CLEANUP_QA_REJECTED");
  const contentHash = await safe(
    async () => {
      const value = await dependencies.hash(output);
      if (!HASH.test(value)) throw new Error();
      return value;
    },
    "CLEANUP_HASH_FAILED",
    "FAILED",
  );
  const stored = await safe(
    () => dependencies.storeBlob(output, contentHash, claim),
    "CLEANUP_STORAGE_FAILED",
    "FAILED",
  );
  if (
    stored.storageObjectName !==
    `${claim.organizationId}/project-assets/${contentHash}`
  )
    throw new WorkerError("CLEANUP_STORAGE_INVALID", "FAILED");
  return {
    status: "SUCCEEDED",
    contentHash,
    storageObjectName: stored.storageObjectName,
    inputHash: claim.source.contentHash,
    mimeType: "image/png",
    widthPixels: dimensions.width,
    heightPixels: dimensions.height,
    qaReport: {
      accepted: true,
      outsideChangedPixels: 0,
      baselineHash: claim.baseline.contentHash,
    },
    modelSnapshot,
    usage: filled.usage,
    cumulativeRemoveMask: masks.cumulative.remove,
    cumulativeKeepMask: masks.cumulative.keep,
  };
}

async function loadVerifiedAsset(
  asset: CleanupWorkerAsset,
  dependencies: CleanupSessionWorkerDependencies,
): Promise<Uint8Array> {
  const bytes = await safe(
    () => dependencies.loadBlob(asset.storageObjectName),
    "CLEANUP_ASSET_LOAD_FAILED",
    "FAILED",
  );
  const actualHash = await safe(
    async () => dependencies.hash(bytes),
    "CLEANUP_HASH_FAILED",
    "FAILED",
  );
  if (actualHash !== asset.contentHash)
    throw new WorkerError("CLEANUP_SOURCE_HASH_MISMATCH");
  await safe(() => verifyImage(bytes, asset), "CLEANUP_SOURCE_INVALID");
  return bytes;
}

async function verifyImage(
  bytes: Uint8Array,
  expected: CleanupWorkerAsset,
): Promise<void> {
  if (
    !(bytes instanceof Uint8Array) ||
    !bytes.length ||
    bytes.length > MAX_BYTES
  )
    throw new Error();
  const image = sharp(bytes, { failOn: "error", limitInputPixels: MAX_PIXELS });
  const metadata = await image.metadata();
  if (
    metadata.width !== expected.widthPixels ||
    metadata.height !== expected.heightPixels ||
    `image/${metadata.format}` !== expected.mimeType ||
    (metadata.pages ?? 1) !== 1
  )
    throw new Error();
  const pixels = await image
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (
    pixels.info.channels !== 4 ||
    pixels.data.length !== expected.widthPixels * expected.heightPixels * 4
  )
    throw new Error();
}

function approvedProfile(
  claim: CleanupWorkerClaim,
  evaluationScope?: CleanupEvaluationScope,
): void {
  if (
    evaluationScope &&
    (claim.createdAt === undefined ||
      !cleanupEvaluationApplies(evaluationScope, claim, claim.createdAt))
  )
    throw new WorkerError("CLEANUP_EVALUATION_SCOPE_DENIED");
  const profile = claim.profile,
    required = operations[claim.operation];
  if (
    (!(
      profile.status === "APPROVED" &&
      profile.evaluatedAt &&
      Number.isFinite(Date.parse(profile.evaluatedAt))
    ) &&
      !cleanupPendingProfileAllowed(profile, claim, evaluationScope ?? null)) ||
    profile.routeKey !== required.routeKey ||
    profile.purpose !== required.purpose ||
    !profile.provider.trim() ||
    !profile.modelId.trim() ||
    !profile.promptTemplate.trim() ||
    (profile.unitCostMicros !== null &&
      (!Number.isSafeInteger(profile.unitCostMicros) ||
        profile.unitCostMicros < 0))
  ) {
    throw new WorkerError("CLEANUP_MODEL_NOT_APPROVED");
  }
}

function claimFromApi(value: unknown, jobId: string): CleanupWorkerClaim {
  const input = record(value);
  if (
    input.jobId !== jobId ||
    !validId(input.sessionId) ||
    !validId(input.organizationId) ||
    !validId(input.projectId) ||
    !validId(input.signId) ||
    !validId(input.photoVersionId) ||
    typeof input.operation !== "string" ||
    !Object.hasOwn(operations, input.operation) ||
    !Number.isSafeInteger(input.sessionRevision) ||
    Number(input.sessionRevision) <= 0 ||
    typeof input.leaseToken !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      input.leaseToken,
    )
  )
    throw new Error();
  const baselineRaw = record(input.baseline);
  if (baselineRaw.photoVersionId !== input.photoVersionId) throw new Error();
  const profile = record(input.profile);
  const profileText = (key: string): string => {
    if (typeof profile[key] !== "string" || profile[key].length > 32_000)
      throw new Error();
    return profile[key];
  };
  if (profile.evaluatedAt !== null && typeof profile.evaluatedAt !== "string")
    throw new Error();
  if (
    profile.unitCostMicros !== null &&
    typeof profile.unitCostMicros !== "number"
  )
    throw new Error();
  return {
    jobId,
    ...(typeof input.actorUserId === "string"
      ? { actorUserId: input.actorUserId }
      : {}),
    ...(typeof input.createdAt === "string"
      ? { createdAt: input.createdAt }
      : {}),
    sessionId: input.sessionId,
    organizationId: input.organizationId,
    projectId: input.projectId,
    signId: input.signId,
    photoVersionId: input.photoVersionId,
    operation: input.operation as CleanupWorkerClaim["operation"],
    sessionRevision: Number(input.sessionRevision),
    leaseToken: input.leaseToken,
    source: assetFromApi(input.source, input.organizationId),
    baseline: {
      ...assetFromApi(baselineRaw, input.organizationId),
      photoVersionId: input.photoVersionId,
    },
    removeMask: input.removeMask,
    keepMask: input.keepMask,
    inheritedRemoveMask: input.inheritedRemoveMask,
    inheritedKeepMask: input.inheritedKeepMask,
    correctionGoal:
      typeof input.correctionGoal === "string" ? input.correctionGoal : null,
    profile: {
      routeKey: profileText("routeKey"),
      provider: profileText("provider"),
      modelId: profileText("modelId"),
      purpose: profileText("purpose"),
      status: profileText("status"),
      evaluatedAt: profile.evaluatedAt,
      unitCostMicros: profile.unitCostMicros,
      promptTemplate: profileText("promptTemplate"),
      requestLimits: { ...record(profile.requestLimits) },
      outputSchema: { ...record(profile.outputSchema) },
    },
  };
}

function assetFromApi(
  value: unknown,
  organizationId: string,
): CleanupWorkerAsset {
  const input = record(value);
  if (
    typeof input.contentHash !== "string" ||
    !HASH.test(input.contentHash) ||
    input.storageObjectName !==
      `${organizationId}/project-assets/${input.contentHash}` ||
    !["image/png", "image/jpeg", "image/webp"].includes(
      String(input.mimeType),
    ) ||
    typeof input.widthPixels !== "number" ||
    typeof input.heightPixels !== "number" ||
    !Number.isSafeInteger(input.widthPixels) ||
    !Number.isSafeInteger(input.heightPixels) ||
    input.widthPixels <= 0 ||
    input.heightPixels <= 0 ||
    input.widthPixels * input.heightPixels > MAX_PIXELS
  )
    throw new Error();
  return {
    contentHash: input.contentHash,
    storageObjectName: String(input.storageObjectName),
    mimeType: String(input.mimeType),
    widthPixels: input.widthPixels,
    heightPixels: input.heightPixels,
  };
}

function usageFromApi(value: unknown): Usage {
  const input = record(value),
    usage: Record<string, number> = {};
  if (Object.keys(input).length > 32) throw new Error();
  for (const [key, amount] of Object.entries(input)) {
    if (
      !/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(key) ||
      typeof amount !== "number" ||
      !Number.isFinite(amount) ||
      amount < 0 ||
      amount > Number.MAX_SAFE_INTEGER
    )
      throw new Error();
    usage[key] = amount;
  }
  return usage;
}

function record(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new Error();
  return value as Record<string, unknown>;
}
function validId(value: unknown): value is string {
  return typeof value === "string" && /^[1-9]\d{0,18}$/.test(value);
}
function boundedText(value: unknown, limit: number): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > limit ||
    /[\u0000-\u001f\u007f]/.test(value)
  )
    throw new Error();
  return value.trim();
}
function exactKeys(
  input: Record<string, unknown>,
  keys: readonly string[],
): void {
  if (
    Object.keys(input).length !== keys.length ||
    keys.some((key) => !Object.hasOwn(input, key))
  )
    throw new Error();
}
function strictPolygonKeys(value: unknown): void {
  if (!Array.isArray(value)) throw new Error();
  for (const polygon of value) {
    if (!Array.isArray(polygon)) throw new Error();
    for (const point of polygon) exactKeys(record(point), ["x", "y"]);
  }
}
async function safe<T>(
  action: () => Promise<T>,
  code: string,
  status: "FAILED" | "REJECTED" = "REJECTED",
): Promise<T> {
  try {
    return await action();
  } catch (error) {
    const retainedCode =
      code === "CLEANUP_PROVIDER_FAILED" &&
      error instanceof Error &&
      providerErrorCodes.has(error.message)
        ? error.message
        : code;
    throw new WorkerError(retainedCode, status);
  }
}
