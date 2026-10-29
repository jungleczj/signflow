/**
 * Cleanup v2 contract.
 *
 * The browser sends an intent (clean this sign's photo / apply / restore) and
 * never a mask or a result. Everything spatial is produced and verified on the
 * server so a client cannot widen the erased region or claim a different photo.
 */

export const CLEANUP_ERROR_CODES = [
  "CLEANUP_DISABLED",
  "AI_CREDENTIAL_MISSING",
  "DETECTION_EMPTY",
  "DETECTION_AMBIGUOUS",
  "DETECTION_FAILED",
  "DETECTION_TIMEOUT",
  "FILL_FAILED",
  "FILL_UNAVAILABLE",
  "QA_REJECTED",
  "CLEANUP_BODY_INVALID",
  "CLEANUP_RUN_NOT_READY",
  "CLEANUP_IDEMPOTENCY_REQUIRED",
  "CLEANUP_PROJECT_INVALID",
  "CLEANUP_WORKSPACE_FAILED",
] as const;

export type CleanupErrorCode = (typeof CLEANUP_ERROR_CODES)[number];

export type NormalizedPoint = Readonly<{ x: number; y: number }>;

export type DetectionCandidate = Readonly<{
  label: string;
  confidence: number;
  /**
   * What the sign is mounted on, in the detector's own words. Optional: it is a
   * description, not geometry, so a missing one degrades the fill prompt rather
   * than failing the run.
   */
  context?: string | null;
  /** Normalized 0-1 polygon, clockwise, at least 3 points. */
  polygon: readonly NormalizedPoint[];
}>;

export type CleanupDetection = Readonly<{
  candidates: readonly DetectionCandidate[];
  model: string;
  latencyMs: number;
  inputHash: string;
}>;

/**
 * The geometry a run actually erased: the detected outline plus how far the
 * mask was grown past it. A refine pass reuses this instead of detecting again,
 * so the second attempt can only improve the fill, never move the target.
 */
export type CleanupRunMask = Readonly<{
  polygons: readonly (readonly NormalizedPoint[])[];
  marginPx: number | null;
}>;

export type CleanupRunView = Readonly<{
  runId: string;
  photoVersionId: string;
  status: "DETECTING" | "GENERATING" | "READY" | "FAILED" | "CANCELLED";
  resultHash: string | null;
  resultUrl: string | null;
  width: number | null;
  height: number | null;
  fillProvider: string | null;
  candidateCount: number;
  errorCode: string | null;
  /** Server-side only. Present on workspace reads, never rendered by a client. */
  removeMask?: CleanupRunMask | null;
}>;

export type CleanupWorkspace = Readonly<{
  active: CleanupRunView | null;
  latest: CleanupRunView | null;
}>;

export type CleanupRunStatus = CleanupRunView["status"];

/** Confidence below this is treated as "the model is guessing". */
export const MIN_ACCEPTED_CONFIDENCE = 0.55;

/** A polygon covering more than this share of the photo is not a sign. */
export const MAX_MASK_COVERAGE = 0.45;

/** Two high-confidence candidates with close scores means we cannot choose. */
export const AMBIGUITY_CONFIDENCE_GAP = 0.08;

export function isNormalizedPolygon(
  value: unknown,
): value is readonly NormalizedPoint[] {
  if (!Array.isArray(value) || value.length < 3 || value.length > 64) {
    return false;
  }
  return value.every((point) => {
    if (!point || typeof point !== "object") return false;
    const candidate = point as Record<string, unknown>;
    return (
      typeof candidate.x === "number" &&
      typeof candidate.y === "number" &&
      Number.isFinite(candidate.x) &&
      Number.isFinite(candidate.y) &&
      candidate.x >= 0 &&
      candidate.x <= 1 &&
      candidate.y >= 0 &&
      candidate.y <= 1
    );
  });
}

export function polygonArea(polygon: readonly NormalizedPoint[]): number {
  let sum = 0;
  for (let index = 0; index < polygon.length; index += 1) {
    const current = polygon[index];
    const next = polygon[(index + 1) % polygon.length];
    sum += current.x * next.y - next.x * current.y;
  }
  return Math.abs(sum) / 2;
}

export function polygonBounds(
  polygon: readonly NormalizedPoint[],
): Readonly<{ x: number; y: number; width: number; height: number }> {
  const xs = polygon.map((point) => point.x);
  const ys = polygon.map((point) => point.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return {
    x: minX,
    y: minY,
    width: Math.max(...xs) - minX,
    height: Math.max(...ys) - minY,
  };
}

/**
 * Pick the single sign to erase. Returns an error code instead of guessing when
 * the model reports nothing usable or two equally plausible targets.
 */
export function selectCandidate(
  candidates: readonly DetectionCandidate[],
):
  | Readonly<{ ok: true; candidate: DetectionCandidate }>
  | Readonly<{ ok: false; code: CleanupErrorCode }> {
  const usable = candidates
    .filter(
      (candidate) =>
        candidate.confidence >= MIN_ACCEPTED_CONFIDENCE &&
        polygonArea(candidate.polygon) <= MAX_MASK_COVERAGE,
    )
    .sort((left, right) => right.confidence - left.confidence);
  if (usable.length === 0) return { ok: false, code: "DETECTION_EMPTY" };
  if (
    usable.length > 1 &&
    usable[0].confidence - usable[1].confidence < AMBIGUITY_CONFIDENCE_GAP
  ) {
    return { ok: false, code: "DETECTION_AMBIGUOUS" };
  }
  return { ok: true, candidate: usable[0] };
}
