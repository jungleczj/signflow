import sharp from "sharp";
import { createHash } from "node:crypto";
import {
  MAX_MASK_COVERAGE,
  isNormalizedPolygon,
  polygonArea,
  selectCandidate,
  type DetectionCandidate,
  type NormalizedPoint,
} from "./cleanup-v2-core/contract";
import {
  CleanupProviderError,
  detectSigns,
  eraseSign,
  type CleanupProviderConfig,
  type FillDefect,
  type FillResult,
} from "./cleanup-v2-core/provider";
import {
  buildMaskPng,
  compositeMasked,
  eraseQualityAccepted,
  eraseQualityLimits,
  eraseQualityRank,
  maskMarginPx,
  sampleSurroundings,
  scoreErase,
} from "./cleanup-v2-core/pixels";

const BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const MAX_INPUT_BYTES = 12 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 12 * 1024 * 1024;
const MAX_PIXELS = 40_000_000;
const DETECTION_ATTEMPTS = 3;
const FILL_ATTEMPTS = 2;
export const CLEANUP_PREVIEW_GOALS = [
  "REMOVE_RESIDUAL",
  "REPAIR_TEXTURE",
  "REPAIR_SEAM",
] as const;
export type CleanupPreviewGoal = (typeof CLEANUP_PREVIEW_GOALS)[number];

export type CleanupPreviewErrorCode =
  | "DETECTION_EMPTY"
  | "DETECTION_AMBIGUOUS"
  | "DETECTION_FAILED"
  | "DETECTION_TIMEOUT"
  | "FILL_FAILED"
  | "FILL_UNAVAILABLE"
  | "QA_REJECTED"
  | "CLEANUP_SOURCE_STALE"
  | "CLEANUP_IMAGE_INVALID";

export class CleanupPreviewError extends Error {
  constructor(
    readonly code: CleanupPreviewErrorCode,
    readonly providerReason?: string,
  ) {
    super(code);
    this.name = "CleanupPreviewError";
  }
}

export type GeminiCleanupPreviewConfig = Readonly<{
  apiKey: string;
  detectModel: string;
  fillModel: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
  fillTimeoutMs?: number;
  baseUrl?: string;
}>;

export type GeminiCleanupPreviewResult = Readonly<{
  png: Uint8Array;
  width: number;
  height: number;
  detection: Readonly<{
    label: string;
    confidence: number;
    context: string | null;
  }>;
  models: Readonly<{ detect: string; fill: string }>;
  /** Server-only continuation state. The HTTP layer stores it behind an opaque short-lived id. */
  continuation: CleanupPreviewContinuation;
  qa: Readonly<{
    outsideChangedPixels: 0;
    maskCoverage: number;
    maskMarginPx: number;
    withinLimits: boolean;
    fillAttempts: number;
    seamJump: number;
    toneStep: number;
    texture: number;
  }>;
}>;

export type CleanupPreviewContinuation = Readonly<{
  imageHash: string;
  polygon: readonly NormalizedPoint[];
  marginPx: number;
  detection: Readonly<{
    label: string;
    confidence: number;
    context: string | null;
  }>;
  score: FillDefect;
}>;

/**
 * The preview path is deliberately local-only: it requires a server Gemini
 * key, runs outside production, and returns an in-memory image without writing
 * cleanup history or project assets.
 */
export function cleanupPreviewAvailable(
  environment: Readonly<Record<string, string | undefined>>,
): boolean {
  return (
    environment.NODE_ENV !== "production" && Boolean(environment.GEMINI_API_KEY)
  );
}

export function createGeminiCleanupPreviewRunner(
  environment: Readonly<Record<string, string | undefined>>,
  fetcher?: typeof fetch,
) {
  const config = previewConfig(environment, fetcher);
  return (image: Uint8Array, mimeType: string, signal: AbortSignal) =>
    runGeminiCleanupPreview({ image, mimeType, config, signal });
}

export function createGeminiCleanupPreviewRefiner(
  environment: Readonly<Record<string, string | undefined>>,
  fetcher?: typeof fetch,
) {
  const config = previewConfig(environment, fetcher);
  return (
    image: Uint8Array,
    mimeType: string,
    continuation: CleanupPreviewContinuation,
    goal: CleanupPreviewGoal,
    signal: AbortSignal,
  ) =>
    refineGeminiCleanupPreview({
      image,
      mimeType,
      config,
      continuation,
      goal,
      signal,
    });
}

function previewConfig(
  environment: Readonly<Record<string, string | undefined>>,
  fetcher?: typeof fetch,
): GeminiCleanupPreviewConfig {
  const apiKey = environment.GEMINI_API_KEY;
  if (!cleanupPreviewAvailable(environment) || !apiKey)
    throw new Error("CLEANUP_PREVIEW_DISABLED");
  return {
    apiKey,
    detectModel:
      environment.CLEANUP_V2_DETECT_MODEL?.trim() || "gemini-3.5-flash-lite",
    fillModel:
      environment.CLEANUP_V2_FILL_MODEL?.trim() || "gemini-3.1-flash-image",
    ...(fetcher ? { fetcher } : {}),
    timeoutMs: 120_000,
    fillTimeoutMs: 70_000,
    baseUrl: BASE_URL,
  };
}

type PickedOutline = Readonly<{
  candidate: DetectionCandidate;
}>;

export async function runGeminiCleanupPreview(input: {
  image: Uint8Array;
  mimeType: string;
  config: GeminiCleanupPreviewConfig;
  signal?: AbortSignal;
}): Promise<GeminiCleanupPreviewResult> {
  const { width, height } = await verifySource(input.image, input.mimeType);
  const picked = await detectBestOutline(input);
  const candidate = picked.candidate;
  const detection = {
    label: candidate.label || "Business sign",
    confidence: candidate.confidence,
    context: candidate.context ?? null,
  };
  return runFillForGeometry({
    ...input,
    width,
    height,
    polygon: candidate.polygon,
    marginPx: maskMarginPx(width, height),
    imageHash: hashImage(input.image),
    detection,
    goal: null,
    previousScore: null,
  });
}

/** Refine a detected preview without another model call to locate the sign. */
export async function refineGeminiCleanupPreview(input: {
  image: Uint8Array;
  mimeType: string;
  config: GeminiCleanupPreviewConfig;
  continuation: CleanupPreviewContinuation;
  goal: CleanupPreviewGoal;
  signal?: AbortSignal;
}): Promise<GeminiCleanupPreviewResult> {
  const { width, height } = await verifySource(input.image, input.mimeType);
  const continuation = input.continuation;
  if (
    continuation.imageHash !== hashImage(input.image) ||
    !isNormalizedPolygon(continuation.polygon) ||
    polygonArea(continuation.polygon) > MAX_MASK_COVERAGE ||
    !Number.isSafeInteger(continuation.marginPx) ||
    continuation.marginPx < 1 ||
    continuation.marginPx > 48
  ) {
    throw new CleanupPreviewError("CLEANUP_SOURCE_STALE");
  }
  const baseMargin = Math.max(
    maskMarginPx(width, height),
    continuation.marginPx,
  );
  const marginPx =
    input.goal === "REMOVE_RESIDUAL" || input.goal === "REPAIR_SEAM"
      ? Math.min(48, Math.round(baseMargin * 1.75))
      : baseMargin;
  return runFillForGeometry({
    ...input,
    width,
    height,
    polygon: continuation.polygon,
    marginPx,
    imageHash: continuation.imageHash,
    detection: continuation.detection,
    goal: input.goal,
    previousScore: continuation.score,
  });
}

async function runFillForGeometry(input: {
  image: Uint8Array;
  mimeType: string;
  config: GeminiCleanupPreviewConfig;
  signal?: AbortSignal;
  width: number;
  height: number;
  polygon: readonly NormalizedPoint[];
  marginPx: number;
  imageHash: string;
  detection: CleanupPreviewContinuation["detection"];
  goal: CleanupPreviewGoal | null;
  previousScore: FillDefect | null;
}): Promise<GeminiCleanupPreviewResult> {
  const {
    image,
    mimeType,
    config,
    signal,
    width,
    height,
    polygon,
    marginPx,
    imageHash,
    detection,
    goal,
    previousScore,
  } = input;
  const mask = await buildMaskPng({ width, height, polygon, marginPx });
  const surface = await sampleSurroundings({
    source: image,
    width,
    height,
    polygon,
    marginPx,
  });
  const sourceRgba = await sharp(image)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const sourceScore = scoreErase({
    rgba: sourceRgba.data,
    width,
    height,
    polygon,
    marginPx,
  });
  const limits = eraseQualityLimits(sourceScore);
  let best: EraseAttempt | null = null;
  let defect = previousScore;
  let fillAttempts = 0;

  for (let attempt = 0; attempt < FILL_ATTEMPTS; attempt += 1) {
    let erased: FillResult;
    try {
      erased = await eraseSign({
        config: providerConfig(config, config.fillTimeoutMs ?? 70_000),
        image,
        mimeType,
        mask,
        width,
        height,
        polygon,
        marginPx,
        goal,
        context: detection.context,
        surface,
        defect,
        signal,
      });
    } catch (error) {
      if (best) break;
      throw asPreviewError(error, "FILL_FAILED");
    }

    let composite: Awaited<ReturnType<typeof compositeMasked>>;
    try {
      const fill = await validateGeneratedImage(erased.bytes, width, height);
      composite = await compositeMasked({
        source: image,
        fill,
        width,
        height,
        polygon,
        marginPx,
      });
    } catch (error) {
      if (best) break;
      if (error instanceof CleanupPreviewError) throw error;
      throw new CleanupPreviewError("QA_REJECTED");
    }

    const maskCoverage = composite.maskPixels / (width * height);
    if (
      composite.outsideMaskDiffPixels !== 0 ||
      composite.maskPixels <= 0 ||
      maskCoverage > MAX_MASK_COVERAGE
    ) {
      if (best) break;
      throw new CleanupPreviewError("QA_REJECTED");
    }
    const score = scoreErase({
      rgba: composite.rgba,
      width,
      height,
      polygon,
      marginPx,
    });
    const current: EraseAttempt = { composite, erased, score, maskCoverage };
    fillAttempts += 1;
    if (!best || eraseQualityRank(score, limits) < eraseQualityRank(best.score, limits))
      best = current;
    if (
      eraseQualityAccepted(score, limits) ||
      erased.provider === "LOCAL_DETERMINISTIC"
    )
      break;
    defect = score;
  }

  if (!best) throw new CleanupPreviewError("FILL_FAILED");
  const continuation: CleanupPreviewContinuation = {
    imageHash,
    polygon,
    marginPx,
    detection,
    score: best.score,
  };
  return {
    png: best.composite.png,
    width,
    height,
    detection,
    models: {
      detect: config.detectModel,
      fill: best.erased.model ?? config.fillModel,
    },
    continuation,
    qa: {
      outsideChangedPixels: 0,
      maskCoverage: best.maskCoverage,
      maskMarginPx: marginPx,
      withinLimits: eraseQualityAccepted(best.score, limits),
      fillAttempts,
      seamJump: best.score.seamJump,
      toneStep: best.score.toneStep,
      texture: best.score.texture,
    },
  };
}

function hashImage(image: Uint8Array): string {
  return createHash("sha256").update(image).digest("hex");
}

async function detectBestOutline(input: {
  image: Uint8Array;
  mimeType: string;
  config: GeminiCleanupPreviewConfig;
  signal?: AbortSignal;
}): Promise<PickedOutline> {
  const outcomes = await Promise.all(
    Array.from({ length: DETECTION_ATTEMPTS }, async () => {
      try {
        const detection = await detectSigns({
          config: providerConfig(input.config),
          image: input.image,
          mimeType: input.mimeType,
          signal: input.signal,
        });
        const selection = selectCandidate(detection.candidates);
        if (!selection.ok) return { ok: false as const, code: selection.code };
        return { ok: true as const, candidate: selection.candidate };
      } catch (error) {
        const mapped = asPreviewError(error, "DETECTION_FAILED");
        return {
          ok: false as const,
          code: mapped.code,
          providerReason: mapped.providerReason,
        };
      }
    }),
  );
  const usable = outcomes.filter(
    (outcome): outcome is Extract<(typeof outcomes)[number], { ok: true }> =>
      outcome.ok,
  );
  if (usable.length > 0) {
    usable.sort(
      (left, right) =>
        polygonArea(right.candidate.polygon) -
        polygonArea(left.candidate.polygon),
    );
    return { candidate: usable[0].candidate };
  }
  if (
    outcomes.every(
      (outcome) =>
        !outcome.ok && outcome.providerReason === "DETECT_NETWORK_ERROR",
    )
  ) {
    try {
      const retry = await detectSigns({
        config: providerConfig(input.config),
        image: input.image,
        mimeType: input.mimeType,
        signal: input.signal,
      });
      const selection = selectCandidate(retry.candidates);
      if (!selection.ok) {
        throw new CleanupPreviewError(
          selection.code === "DETECTION_EMPTY" ||
          selection.code === "DETECTION_AMBIGUOUS"
            ? selection.code
            : "DETECTION_FAILED",
        );
      }
      return { candidate: selection.candidate };
    } catch (error) {
      throw asPreviewError(error, "DETECTION_FAILED");
    }
  }
  const codes = outcomes.map((outcome) => outcome.code);
  if (codes.every((code) => code === "DETECTION_TIMEOUT"))
    throw new CleanupPreviewError("DETECTION_TIMEOUT");
  const meaningful = codes.find(
    (code) => code === "DETECTION_AMBIGUOUS" || code === "DETECTION_EMPTY",
  );
  const providerReason = outcomes.find(
    (outcome) => !outcome.ok && outcome.providerReason,
  );
  throw new CleanupPreviewError(
    meaningful ?? "DETECTION_FAILED",
    providerReason && !providerReason.ok
      ? providerReason.providerReason
      : undefined,
  );
}

function providerConfig(
  config: GeminiCleanupPreviewConfig,
  timeoutMs = config.timeoutMs ?? 120_000,
): CleanupProviderConfig {
  return {
    apiKey: config.apiKey,
    detectModel: config.detectModel,
    fillModel: config.fillModel,
    fillMode: "generative",
    baseUrl: config.baseUrl ?? BASE_URL,
    ...(config.fetcher ? { fetcher: config.fetcher } : {}),
    timeoutMs,
  };
}

type EraseAttempt = Readonly<{
  composite: Awaited<ReturnType<typeof compositeMasked>>;
  erased: FillResult;
  score: Readonly<{ seamJump: number; toneStep: number; texture: number }>;
  maskCoverage: number;
}>;

function asPreviewError(
  error: unknown,
  fallback: "DETECTION_FAILED" | "FILL_FAILED",
): CleanupPreviewError {
  if (error instanceof CleanupPreviewError) return error;
  if (error instanceof CleanupProviderError) {
    return new CleanupPreviewError(error.code, providerReason(error));
  }
  return new CleanupPreviewError(fallback);
}

function providerReason(error: CleanupProviderError): string | undefined {
  if (/^DETECT_HTTP_[1-5]\d\d$/.test(error.message)) return error.message;
  if (
    error.message === "DETECT_NETWORK_ERROR" ||
    error.message === "FILL_NETWORK_ERROR"
  )
    return error.message;
  if (error.message === "DETECT_BAD_JSON" || error.message === "DETECT_EMPTY")
    return error.message;
  if (error.code === "DETECTION_TIMEOUT") return "MODEL_TIMEOUT";
  return undefined;
}

async function verifySource(
  bytes: Uint8Array,
  mimeType: string,
): Promise<{ width: number; height: number }> {
  if (
    !bytes.length ||
    bytes.length > MAX_INPUT_BYTES ||
    !["image/jpeg", "image/png", "image/webp"].includes(mimeType)
  ) {
    throw new CleanupPreviewError("CLEANUP_IMAGE_INVALID");
  }
  try {
    const image = sharp(bytes, {
      failOn: "error",
      limitInputPixels: MAX_PIXELS,
    });
    const metadata = await image.metadata();
    if (
      !metadata.width ||
      !metadata.height ||
      metadata.width * metadata.height > MAX_PIXELS ||
      (metadata.pages ?? 1) !== 1 ||
      `image/${metadata.format}` !== mimeType
    ) {
      throw new Error();
    }
    return { width: metadata.width, height: metadata.height };
  } catch {
    throw new CleanupPreviewError("CLEANUP_IMAGE_INVALID");
  }
}

async function validateGeneratedImage(
  bytes: Uint8Array,
  width: number,
  height: number,
): Promise<Uint8Array> {
  if (!bytes.length || bytes.length > MAX_OUTPUT_BYTES)
    throw new CleanupPreviewError("FILL_FAILED");
  try {
    const image = sharp(bytes, {
      failOn: "error",
      limitInputPixels: MAX_PIXELS,
    });
    const metadata = await image.metadata();
    if (
      !["png", "jpeg", "webp"].includes(metadata.format ?? "") ||
      !metadata.width ||
      !metadata.height ||
      (metadata.pages ?? 1) !== 1 ||
      Math.abs(metadata.width / metadata.height - width / height) > 0.02
    ) {
      throw new Error();
    }
    const normalized = await image
      .resize(width, height, { fit: "fill" })
      .png()
      .toBuffer();
    if (!normalized.length || normalized.length > MAX_OUTPUT_BYTES)
      throw new Error();
    return new Uint8Array(normalized);
  } catch {
    throw new CleanupPreviewError("FILL_FAILED");
  }
}
