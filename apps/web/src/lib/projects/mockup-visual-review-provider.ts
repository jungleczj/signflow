import "server-only";
import {
  persistImageModelRequest,
  type RecordImageModelRequest,
} from "./image-model-request-record";

import { createHash } from "node:crypto";
import { normalizeMockupAcceptancePrompt, normalizeMockupArtworkPrompt } from "@signflow/vertical-signage/mockup-prompt";
import sharp from "sharp";
import { standaloneCabinetReference } from "./mockup-cabinet-reference";
import { svgReferenceDensity } from "./mockup-svg-reference";
import type {
  MockupPromptPlacement,
  MockupPromptSpec,
} from "@signflow/vertical-signage";
import {
  MOCKUP_ARTWORK_IDENTITY_LOCK,
  validateMockupTextComposition,
} from "@signflow/vertical-signage";
import type { RefinementComparison } from "./mockup-refinement-selection";

const HASH = /^[0-9a-f]{64}$/;
const MODEL_ID = /^[a-z0-9][a-z0-9.-]{1,100}$/;
const CHECK_NAMES = [
  "artworkIdentity",
  "frontFaceShape",
  "oldSignRemoved",
  "dayLightsOff",
  "nightSignPresent",
  "sceneConsistency",
  "returnAppearance",
] as const;
type CheckName = (typeof CHECK_NAMES)[number];
type CheckResult = "PASS" | "FAIL" | "UNCERTAIN";
type Verdict = "PASS" | "REJECT" | "UNCERTAIN";

export type MockupReviewTransportCategory =
  | "DNS"
  | "CONNECT_TIMEOUT"
  | "TLS"
  | "SOCKET"
  | "UNKNOWN";

class MockupReviewTransportError extends Error {
  constructor(readonly category: MockupReviewTransportCategory) {
    super("MOCKUP_REVIEW_PROVIDER_REQUEST_FAILED");
  }
}

/** A bounded diagnostic; no provider response, URL, image, or secret is retained. */
export function mockupReviewTransportCategory(
  error: unknown,
): MockupReviewTransportCategory | null {
  return error instanceof MockupReviewTransportError ? error.category : null;
}

function transportCategory(error: unknown): MockupReviewTransportCategory {
  const outer = error && typeof error === "object" ? error : null;
  const cause = outer && "cause" in outer ? outer.cause : null;
  const source = cause && typeof cause === "object" ? cause : outer;
  const code = source && "code" in source ? source.code : null;
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "DNS";
  if (code === "UND_ERR_CONNECT_TIMEOUT" || code === "ETIMEDOUT")
    return "CONNECT_TIMEOUT";
  if (
    typeof code === "string" &&
    /^(ERR_TLS_|CERT_|UNABLE_TO_VERIFY_)/.test(code)
  )
    return "TLS";
  if (code === "ECONNRESET" || code === "EPIPE" || code === "UND_ERR_SOCKET")
    return "SOCKET";
  return "UNKNOWN";
}

type ReviewPrompt = Readonly<{
  promptTemplate: string;
  outputSchema: Record<string, unknown>;
}>;

export type MockupVisualReviewProfile = ReviewPrompt &
  Readonly<{
    routeKey: "image.mockup.visual_review";
    provider: "GOOGLE";
    modelId: string;
    status: "APPROVED" | "PENDING_EVALUATION";
    evaluatedAt: string | null;
    endpoint: string;
    refinement?: ReviewPrompt;
    timeoutMs: number;
    maxInputBytes: number;
    maxOutputBytes: number;
    maxOutputTokens: number;
    unitCostMicros: number;
  }>;

export type MockupReviewFailure = Readonly<{
  check: CheckName;
  reason: string;
  fix: string;
}>;

type ReviewSummary = Readonly<{
  failures?: readonly MockupReviewFailure[];
  optimizationNotes?: string;
  verdict: Verdict;
  checks: Readonly<Record<CheckName, CheckResult>>;
  confidence: number;
}>;

export type MockupVisualReviewResult = ReviewSummary &
  Readonly<{
    comparison?: RefinementComparison;
    currentReview?: ReviewSummary;
    inputHash: string;
    outputHash: string;
    routeKey: "image.mockup.visual_review";
    modelId: string;
    usage: Readonly<Record<string, number>>;
    estimatedCostMicros: number;
    elapsedMs: number;
  }>;

type ReviewFrames = Readonly<{
  day: Uint8Array;
  night: Uint8Array | null;
  hashes: Readonly<{ day: string; night: string | null }>;
}>;

export type MockupVisualReviewInput = Readonly<{
  profile: MockupVisualReviewProfile;
  apiKey: string;
  cleanPlate: Uint8Array;
  /** Derived by the worker from the verified source, artwork and transform. */
  placementReference?: Uint8Array;
  failedChecks?: Partial<Record<"DAY" | "NIGHT", readonly CheckName[]>>;
  artwork: Uint8Array;
  day: Uint8Array;
  night: Uint8Array | null;
  hashes: Readonly<{
    cleanPlate: string;
    artwork: string;
    day: string;
    night: string | null;
  }>;
  spec: MockupPromptSpec;
  placement: MockupPromptPlacement;
  selectionMode?: "COLLECT_ALL_PASS";
  expectedElements?: readonly Readonly<{
    kind: "text" | "artwork";
    id: string;
    role: "NEW" | "EXISTING";
    region: Readonly<{
      left: number;
      top: number;
      width: number;
      height: number;
    }>;
  }>[];
  prior?: ReviewFrames;
  current?: ReviewFrames;
  fetcher?: typeof fetch;
  recordRequest?: RecordImageModelRequest;
}>;

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function hasRequiredFields(schema: unknown, fields: string[]): boolean {
  const row = object(schema);
  const required = row?.required;
  const properties = object(row?.properties);
  return (
    row?.type === "OBJECT" &&
    Array.isArray(required) &&
    fields.every((key) => required.includes(key) && object(properties?.[key]))
  );
}

function approvedPrompt(
  profile: MockupVisualReviewProfile,
  compare: boolean,
): ReviewPrompt {
  const prompt = compare ? profile.refinement : profile;
  if (
    profile.routeKey !== "image.mockup.visual_review" ||
    profile.provider !== "GOOGLE" ||
    !MODEL_ID.test(profile.modelId) ||
    profile.status !== "APPROVED" ||
    (profile.evaluatedAt !== null &&
      (!Number.isFinite(Date.parse(profile.evaluatedAt)) ||
        Date.parse(profile.evaluatedAt) > Date.now())) ||
    profile.endpoint !==
      `https://generativelanguage.googleapis.com/v1beta/models/${profile.modelId}:generateContent` ||
    typeof prompt?.promptTemplate !== "string" ||
    prompt.promptTemplate.trim().length < 20 ||
    prompt.promptTemplate.length > 8000 ||
    !object(prompt.outputSchema) ||
    prompt.outputSchema.type !== "OBJECT" ||
    !Number.isSafeInteger(profile.timeoutMs) ||
    profile.timeoutMs < 1 ||
    profile.timeoutMs > 120_000 ||
    !Number.isSafeInteger(profile.maxInputBytes) ||
    profile.maxInputBytes < 1 ||
    profile.maxInputBytes > 8 * 1024 * 1024 ||
    !Number.isSafeInteger(profile.maxOutputBytes) ||
    profile.maxOutputBytes < 1 ||
    profile.maxOutputBytes > 65_536 ||
    !Number.isSafeInteger(profile.maxOutputTokens) ||
    profile.maxOutputTokens < 1 ||
    profile.maxOutputTokens > 8192 ||
    !Number.isSafeInteger(profile.unitCostMicros) ||
    profile.unitCostMicros < 0
  ) {
    throw new Error("MOCKUP_REVIEW_MODEL_NOT_APPROVED");
  }
  if (compare) {
    const properties = object(prompt.outputSchema.properties);
    const fields = ["verdict", "checks", "confidence"];
    if (
      !hasRequiredFields(prompt.outputSchema, [
        ...fields,
        "currentReview",
        "comparison",
      ]) ||
      !hasRequiredFields(properties?.currentReview, fields) ||
      !hasRequiredFields(properties?.comparison, ["verdict", "confidence"])
    )
      throw new Error("MOCKUP_REVIEW_MODEL_NOT_APPROVED");
  }
  return prompt;
}

function assertHash(bytes: Uint8Array | null, expected: string | null): void {
  if (bytes === null || expected === null) {
    if (bytes !== expected) throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
    return;
  }
  if (
    !HASH.test(expected) ||
    bytes.length === 0 ||
    bytes.length > 12 * 1024 * 1024 ||
    createHash("sha256").update(bytes).digest("hex") !== expected
  ) {
    throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
  }
}

/** Review the frozen SVG bytes before rasterizing; never resolve external assets. */
function assertLocalReviewSvg(bytes: Uint8Array): void {
  let svg: string;
  try {
    svg = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
  }
  if (
    !/^\s*(?:<\?xml\s+[^?]*\?>\s*)?<svg\b/i.test(svg) ||
    /<!|<\?(?!xml\b)|<\s*\/?\s*(?:script|foreignObject|iframe|object|embed)\b|\bon\w+\s*=|\b(?:src|xml:base)\s*=|@import|@font-face|javascript:|expression\s*\(/i.test(
      svg,
    )
  )
    throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
  const hrefs = svg.match(/\b(?:xlink:)?href\s*=/gi) ?? [];
  const quotedHrefs = [
    ...svg.matchAll(/\b(?:xlink:)?href\s*=\s*(["'])(.*?)\1/gis),
  ];
  if (
    hrefs.length !== quotedHrefs.length ||
    quotedHrefs.some(
      (match) =>
        !/^#[A-Za-z0-9_.:-]+$/.test(match[2]!) &&
        !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(
          match[2]!,
        ),
    )
  )
    throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
  const withoutLocalPaint = svg.replace(
    /url\s*\(\s*(["']?)#[A-Za-z0-9_.:-]+\1\s*\)/gi,
    "",
  );
  if (/url\s*\(/i.test(withoutLocalPaint))
    throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
}

async function modelImage(
  bytes: Uint8Array,
  standaloneArtwork = false,
  cabinet?: MockupPromptSpec["cabinet"],
): Promise<
  Readonly<{
    bytes: Buffer;
    mimeType: "image/jpeg" | "image/png" | "image/webp";
  }>
> {
  try {
    if (/^\s*</.test(new TextDecoder().decode(bytes.subarray(0, 256))))
      assertLocalReviewSvg(bytes);
    const image = sharp(bytes, {
      failOn: "error",
      limitInputPixels: 40_000_000,
    });
    const metadata = await image.metadata();
    if (
      (metadata.pages ?? 1) !== 1 ||
      !["png", "jpeg", "webp", "svg"].includes(metadata.format) ||
      (metadata.format === "svg" &&
        (!metadata.width ||
          !metadata.height ||
          metadata.width * metadata.height > 40_000_000))
    )
      throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
    const source =
      standaloneArtwork && metadata.format === "svg"
        ? sharp(bytes, {
            failOn: "error",
            limitInputPixels: 40_000_000,
            density: svgReferenceDensity(metadata.width!, metadata.height!, 72),
          })
        : image;
    if (cabinet) {
      const raster = await source.rotate().png().toBuffer();
      return modelImage(await standaloneCabinetReference(cabinet, raster));
    }
    const resized = source.rotate().resize({
      width: 1024,
      height: 1024,
      fit: "inside",
      withoutEnlargement: true,
    });
    if (metadata.format === "png" || metadata.format === "svg")
      return { bytes: await resized.png().toBuffer(), mimeType: "image/png" };
    if (metadata.format === "webp")
      return {
        bytes: await resized.webp({ quality: 78 }).toBuffer(),
        mimeType: "image/webp",
      };
    return {
      bytes: await resized.jpeg({ quality: 78 }).toBuffer(),
      mimeType: "image/jpeg",
    };
  } catch {
    throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
  }
}

async function modelSignDetailImage(
  bytes: Uint8Array,
  artwork: Uint8Array,
  placement: MockupPromptPlacement,
): ReturnType<typeof modelImage> {
  try {
    const image = sharp(bytes, {
      failOn: "error",
      limitInputPixels: 40_000_000,
    });
    const [photoSize, artworkSize] = await Promise.all([
      image.metadata(),
      sharp(artwork, {
        failOn: "error",
        limitInputPixels: 40_000_000,
      }).metadata(),
    ]);
    const photoWidth = photoSize.width ?? 0;
    const photoHeight = photoSize.height ?? 0;
    const artworkWidth = artworkSize.width ?? 0;
    const artworkHeight = artworkSize.height ?? 0;
    if (
      !photoWidth ||
      !photoHeight ||
      !artworkWidth ||
      !artworkHeight ||
      ![
        placement.centerX,
        placement.centerY,
        placement.widthRatio,
        placement.heightRatio ?? 1,
      ].every(Number.isFinite) ||
      placement.centerX < 0 ||
      placement.centerX > 1 ||
      placement.centerY < 0 ||
      placement.centerY > 1 ||
      placement.widthRatio <= 0 ||
      placement.widthRatio > 1 ||
      (placement.heightRatio !== undefined &&
        (placement.heightRatio <= 0 || placement.heightRatio > 1))
    )
      throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
    const signWidth = photoWidth * placement.widthRatio;
    const signHeight = placement.heightRatio
      ? photoHeight * placement.heightRatio
      : (signWidth * artworkHeight) / artworkWidth;
    // Include wall contact and local light spill without shrinking the small
    // lettering back down to a full-scene thumbnail.
    const cropWidth = Math.min(
      photoWidth,
      Math.max(32, Math.ceil(signWidth * 1.5)),
    );
    const cropHeight = Math.min(
      photoHeight,
      Math.max(32, Math.ceil(signHeight * 1.8)),
    );
    const left = Math.max(
      0,
      Math.min(
        photoWidth - cropWidth,
        Math.round(photoWidth * placement.centerX - cropWidth / 2),
      ),
    );
    const top = Math.max(
      0,
      Math.min(
        photoHeight - cropHeight,
        Math.round(photoHeight * placement.centerY - cropHeight / 2),
      ),
    );
    const detail = image
      .extract({ left, top, width: cropWidth, height: cropHeight })
      .resize({
        width: 1536,
        height: 1536,
        fit: "inside",
        withoutEnlargement: true,
      });
    if (photoSize.format === "png")
      return { bytes: await detail.png().toBuffer(), mimeType: "image/png" };
    if (photoSize.format === "webp")
      return {
        bytes: await detail.webp({ quality: 78 }).toBuffer(),
        mimeType: "image/webp",
      };
    if (photoSize.format === "jpeg")
      return {
        bytes: await detail.jpeg({ quality: 78 }).toBuffer(),
        mimeType: "image/jpeg",
      };
    throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
  } catch {
    throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
  }
}

type ReviewElement = NonNullable<
  MockupVisualReviewInput["expectedElements"]
>[number];

async function modelElementDetailImage(
  bytes: Uint8Array,
  region: ReviewElement["region"],
): ReturnType<typeof modelImage> {
  try {
    const image = sharp(bytes, {
      failOn: "error",
      limitInputPixels: 40_000_000,
    });
    const metadata = await image.metadata();
    const width = metadata.width ?? 0;
    const height = metadata.height ?? 0;
    if (
      ![region.left, region.top, region.width, region.height].every(
        Number.isSafeInteger,
      ) ||
      region.left < 0 ||
      region.top < 0 ||
      region.width < 1 ||
      region.height < 1 ||
      region.left + region.width > width ||
      region.top + region.height > height
    )
      throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
    const margin = Math.max(
      8,
      Math.ceil(Math.max(region.width, region.height) * 0.2),
    );
    const left = Math.max(0, region.left - margin);
    const top = Math.max(0, region.top - margin);
    const right = Math.min(width, region.left + region.width + margin);
    const bottom = Math.min(height, region.top + region.height + margin);
    const crop = image
      .extract({ left, top, width: right - left, height: bottom - top })
      .resize({
        width: 1024,
        height: 1024,
        fit: "inside",
        withoutEnlargement: true,
      });
    if (metadata.format === "png")
      return { bytes: await crop.png().toBuffer(), mimeType: "image/png" };
    if (metadata.format === "webp")
      return {
        bytes: await crop.webp({ quality: 78 }).toBuffer(),
        mimeType: "image/webp",
      };
    if (metadata.format === "jpeg")
      return {
        bytes: await crop.jpeg({ quality: 78 }).toBuffer(),
        mimeType: "image/jpeg",
      };
    throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
  } catch {
    throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
  }
}

async function modelCompositionSourceDetailImage(
  artwork: Uint8Array,
  bounds: Readonly<{ x: number; y: number; width: number; height: number }>,
): ReturnType<typeof modelImage> {
  try {
    const image = sharp(artwork, {
      failOn: "error",
      limitInputPixels: 40_000_000,
    });
    const metadata = await image.metadata();
    const width = metadata.width ?? 0;
    const height = metadata.height ?? 0;
    const left = Math.floor(bounds.x * width);
    const top = Math.floor(bounds.y * height);
    const right = Math.min(width, Math.ceil((bounds.x + bounds.width) * width));
    const bottom = Math.min(
      height,
      Math.ceil((bounds.y + bounds.height) * height),
    );
    if (right <= left || bottom <= top || left < 0 || top < 0)
      throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
    return modelImage(
      new Uint8Array(
        await image
          .extract({
            left,
            top,
            width: right - left,
            height: bottom - top,
          })
          .png()
          .toBuffer(),
      ),
    );
  } catch {
    throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
  }
}

function validConfidence(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1
  );
}

function parseComparison(value: unknown): RefinementComparison {
  const row = object(value);
  const verdict = row?.verdict;
  if (
    !validConfidence(row?.confidence) ||
    (verdict !== "BETTER" &&
      verdict !== "SAME" &&
      verdict !== "WORSE" &&
      verdict !== "UNCERTAIN")
  )
    throw new Error("MOCKUP_REVIEW_OUTPUT_INVALID");
  return { verdict, confidence: row.confidence };
}

export function readMockupReviewNotes(
  value: unknown,
): Pick<ReviewSummary, "failures" | "optimizationNotes"> {
  const row = object(value),
    checks = object(row?.checks);
  if (!row || !checks || row.failures === undefined) return {};
  if (
    row.verdict === "PASS" &&
    CHECK_NAMES.every((name) => checks[name] === "PASS")
  )
    return { failures: [], optimizationNotes: "" };
  const unresolved = CHECK_NAMES.filter((name) => checks[name] !== "PASS");
  if (
    !Array.isArray(row.failures) ||
    row.failures.length !== unresolved.length ||
    typeof row.optimizationNotes !== "string" ||
    row.optimizationNotes.length > 4000
  )
    return {};
  const failures: MockupReviewFailure[] = [];
  for (const raw of row.failures) {
    const failure = object(raw);
    if (
      !failure ||
      !unresolved.includes(failure.check as CheckName) ||
      failures.some((item) => item.check === failure.check) ||
      typeof failure.reason !== "string" ||
      failure.reason.trim().length < 1 ||
      failure.reason.length > 1024 ||
      typeof failure.fix !== "string" ||
      failure.fix.trim().length < 1 ||
      failure.fix.length > 1024
    )
      return {};
    failures.push({
      check: failure.check as CheckName,
      reason: failure.reason.trim(),
      fix: failure.fix.trim(),
    });
  }
  return { failures, optimizationNotes: row.optimizationNotes };
}

function parseResult(
  value: unknown,
  allowSubthresholdPass = false,
): ReviewSummary {
  const row = object(value);
  const checks = object(row?.checks);
  if (
    !row ||
    !checks ||
    (row.verdict !== "PASS" &&
      row.verdict !== "REJECT" &&
      row.verdict !== "UNCERTAIN") ||
    !validConfidence(row.confidence) ||
    Object.keys(checks).length !== CHECK_NAMES.length ||
    CHECK_NAMES.some(
      (name) =>
        checks[name] !== "PASS" &&
        checks[name] !== "FAIL" &&
        checks[name] !== "UNCERTAIN",
    )
  ) {
    throw new Error("MOCKUP_REVIEW_OUTPUT_INVALID");
  }
  const typedChecks = Object.fromEntries(
    CHECK_NAMES.map((name) => [name, checks[name]]),
  ) as Record<CheckName, CheckResult>;
  const verdict: Verdict =
    row.verdict === "REJECT" || Object.values(typedChecks).includes("FAIL")
      ? "REJECT"
      : row.verdict === "PASS" &&
          Object.values(typedChecks).every((check) => check === "PASS") &&
          (allowSubthresholdPass || row.confidence >= 0.95)
        ? "PASS"
        : "UNCERTAIN";
  return {
    verdict,
    checks: typedChecks,
    confidence: row.confidence,
    ...readMockupReviewNotes({ ...row, verdict, checks: typedChecks }),
  };
}

function safeUsage(value: unknown): Readonly<Record<string, number>> {
  const row = object(value);
  if (!row) return {};
  const usage: Record<string, number> = {};
  for (const key of [
    "promptTokenCount",
    "candidatesTokenCount",
    "totalTokenCount",
  ]) {
    const count = row[key];
    if (typeof count === "number" && Number.isSafeInteger(count) && count >= 0)
      usage[key] = count;
  }
  return usage;
}

/** This classifies visual evidence only; deterministic geometry and publish gates stay elsewhere. */
export async function reviewMockupCandidate(
  input: MockupVisualReviewInput,
): Promise<MockupVisualReviewResult> {
  const deadlineAt = Date.now() + input.profile.timeoutMs;
  const approved = approvedPrompt(input.profile, input.current !== undefined);
  const collectAll = input.selectionMode === "COLLECT_ALL_PASS";
  // Hash the same rule that is sent and archived. Standalone reviews use
  // their original registry contract, including its confidence threshold.
  const prompt = {
    ...approved,
    promptTemplate: collectAll
      ? normalizeMockupAcceptancePrompt(approved.promptTemplate)
      : normalizeMockupArtworkPrompt(approved.promptTemplate),
  };
  let composition: ReturnType<typeof validateMockupTextComposition> | null =
    null;
  try {
    composition =
      input.spec.composition === undefined
        ? null
        : validateMockupTextComposition(input.spec.composition);
  } catch {
    throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
  }
  const elements = input.expectedElements;
  const hasExisting = elements?.some((element) => element.role === "EXISTING");
  if (
    (composition !== null && !elements) ||
    (input.prior && !elements) ||
    (elements &&
      (elements.length < 1 ||
        elements.length > 40 ||
        !elements.some((element) => element.role === "NEW") ||
        new Set(elements.map((element) => `${element.kind}:${element.id}`))
          .size !== elements.length ||
        elements.some(
          (element) =>
            !["text", "artwork"].includes(element.kind) ||
            !["NEW", "EXISTING"].includes(element.role) ||
            !/^[A-Za-z0-9._:-]{1,100}$/.test(element.id),
        ) ||
        (hasExisting && !input.prior && !input.current)))
  )
    throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
  const compositionBounds = new Map<
    string,
    { x: number; y: number; width: number; height: number }
  >();
  if (composition) {
    if (composition.artworkHash !== input.hashes.artwork)
      throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
    for (const line of composition.textLines)
      compositionBounds.set(`text:${line.id}`, line.bounds);
    for (const artwork of composition.artworkElements)
      compositionBounds.set(
        `artwork:${artwork.artworkVersionId}`,
        artwork.bounds,
      );
    const newElements =
      elements?.filter((element) => element.role === "NEW") ?? [];
    if (
      newElements.length !== compositionBounds.size ||
      newElements.some(
        (element) => !compositionBounds.has(`${element.kind}:${element.id}`),
      )
    )
      throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
  }
  if (!input.apiKey) throw new Error("MOCKUP_REVIEW_CREDENTIAL_MISSING");
  assertHash(input.cleanPlate, input.hashes.cleanPlate);
  assertHash(input.artwork, input.hashes.artwork);
  assertHash(input.day, input.hashes.day);
  assertHash(input.night, input.hashes.night);
  if (input.current !== undefined) {
    if (
      !input.current?.day ||
      !input.current.hashes ||
      input.current.night === undefined
    )
      throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
    assertHash(input.current.day, input.current.hashes.day);
    assertHash(input.current.night, input.current.hashes.night);
  }
  if (input.prior) {
    assertHash(input.prior.day, input.prior.hashes.day);
    assertHash(input.prior.night, input.prior.hashes.night);
  }
  // A Refine of an appended card can have the saved pair but no separate
  // pre-append frames. CURRENT already supplies the full images in this case.
  const retainedCurrent =
    hasExisting && !input.prior ? input.current : undefined;
  const baseTemplate = retainedCurrent
    ? `${prompt.promptTemplate}\nKeep every EXISTING element unchanged. Its PRIOR detail crops come from CURRENT_DAY${retainedCurrent.night ? " and CURRENT_NIGHT" : ""}. Compare each retained sign to its matching current view, including position, shape, size, graphics, colors and illumination. Only NEW elements are being refined against ARTWORK.`
    : prompt.promptTemplate;
  // Older registry templates predate placement evidence and side-by-side review.
  // An archived standalone candidate may have coordinates but no placement image.
  const template = baseTemplate.replace(
    "Compare only the labeled frozen CLEAN_PLATE, ARTWORK, DAY_CANDIDATE and optional NIGHT_CANDIDATE.",
    "Compare the labeled evidence listed in ATTACHED IMAGES IN ORDER.",
  );
  const cabinets = [
    input.spec.cabinet,
    ...(composition?.textLines.map((line) => line.cabinet) ?? []),
    ...(composition?.artworkElements.map(({ spec }) => spec.cabinet) ?? []),
  ];
  const hasCabinet = cabinets.some(Boolean);
  const hasReplacement = cabinets.some((c) => c?.mode === "face-replacement");
  const checkEmission =
    input.night !== null && cabinets.some((c) => c?.light === "internal");
  const reviewTemplate = hasCabinet
    ? [
        template,
        "CABINET REVIEW: ARTWORK includes the rectangular diffuser with its selected substrate color (default white), fitted print and any new trim. Compare all four face limits to PLACEMENT_REFERENCE in the full image, excluding returns, supports and shadows. Include the retainer for new builds and only the visible opening for replacements. A changed width, height or center in either view fails frontFaceShape even if both views agree with each other.",
        hasReplacement &&
          "For each face-replacement, preserve the existing housing, depth, returns, trim and support unchanged. Only the graphic and diffuser inside the opening may change. Reject an absent original cabinet or any added trim, depth or hardware. oldSignRemoved applies only to old graphics and returnAppearance requires the original housing.",
        "Use each element's own cabinet.light for its diffuser, including a replacement. All cabinet LEDs stay off in DAY. Cabinets with light off remain unlit in NIGHT as well. Ordinary reflected light is valid on an unlit panel. Printed ink may stay dark. Never require separate light from printed glyphs.",
        checkEmission &&
          "For internal illumination at NIGHT only, check transmission across the entire clear opening. Compare DAY_CANDIDATE and NIGHT_CANDIDATE at full photograph scale before zooming in. The NIGHT panel must read immediately as a broad self-luminous surface. Exposed diffuser areas at left, center and right must be clearly brighter than the nearby unlit wall. Exclude opaque ink and trim from this light check. Preserve tinted substrates and evaluate transmitted brightness in their own hue. Do not require a higher raw brightness than sunlit DAY. A wall halo is never required for a cabinet, including a flush mount. Nearby reflections can support the evidence but cannot replace face emission.",
        checkEmission &&
          "Only for cabinets with internal light enabled, mark nightSignPresent FAIL for a DAY face copied onto a darker scene, a weakly lit gray or tinted face that looks passive, a dark center with a bright perimeter ring, wall glow alone or isolated bright lettering. A detail crop cannot rescue weak lighting at full scene scale. If occlusion or resolution prevents judging the exposed diffuser, mark nightSignPresent UNCERTAIN.",
        "In each supplied view compare the outer edges against nearby facade seams and opening headers. A frontal graphic on an oblique wall, a disconnected sidewall, a strip of air behind the mounting surface, or a detached shadow fails sceneConsistency. For new cabinets check direct box contact for flush mounts and continuous cabinet-to-support-to-wall contact for raceways and backers. Allow the specified projection in front of a support. Confirm the identical wall-relative footprint and attachment across views. If masked or too small to establish contact, mark UNCERTAIN.",
      ]
        .filter(Boolean)
        .join("\n")
    : template;
  const promptTemplate = input.placementReference
    ? reviewTemplate
    : reviewTemplate.replaceAll("PLACEMENT_REFERENCE", "TARGET.placement");
  // Authenticate the original above. Only standalone originals still need
  // fitting. A prepared composition already contains each complete box.
  const fitted =
    !composition && input.spec.cabinet
      ? await modelImage(input.artwork, true, input.spec.cabinet)
      : undefined;
  const inputHash = createHash("sha256")
    .update(
      JSON.stringify({
        routeKey: input.profile.routeKey,
        modelId: input.profile.modelId,
        promptTemplate,
        outputSchema: prompt.outputSchema,
        hashes: input.hashes,
        fittedArtwork:
          fitted && createHash("sha256").update(fitted.bytes).digest("hex"),
        spec: input.spec,
        placement: input.placement,
        expectedElements: elements,
        priorHashes: input.prior?.hashes ?? null,
        currentHashes: input.current?.hashes,
        selectionMode: input.selectionMode ?? "LEGACY",
        placementReference: input.placementReference
          ? createHash("sha256").update(input.placementReference).digest("hex")
          : null,
        failedChecks: input.failedChecks,
        detailReviewVersion: 3,
      }),
    )
    .digest("hex");
  const frames: [string, Uint8Array][] = [
    ["CLEAN_PLATE", input.cleanPlate],
    ["ARTWORK", fitted?.bytes ?? input.artwork],
  ];
  if (input.placementReference)
    frames.push(["PLACEMENT_REFERENCE", input.placementReference]);
  if (input.current) {
    frames.push(["CURRENT_DAY", input.current.day]);
    if (input.current.night)
      frames.push(["CURRENT_NIGHT", input.current.night]);
  }
  frames.push(["DAY_CANDIDATE", input.day]);
  if (input.night) frames.push(["NIGHT_CANDIDATE", input.night]);
  const images = await Promise.all(
    frames.map(([label, bytes]) =>
      label === "ARTWORK" && fitted
        ? fitted
        : modelImage(bytes, label === "ARTWORK" && !composition),
    ),
  );
  const elementDetails = elements
    ? await Promise.all(
        elements.map(async (element) => {
          const prior =
            input.prior ??
            (element.role === "EXISTING" ? retainedCurrent : undefined);
          return {
            day: await modelElementDetailImage(input.day, element.region),
            night: input.night
              ? await modelElementDetailImage(input.night, element.region)
              : null,
            priorDay: prior
              ? await modelElementDetailImage(prior.day, element.region)
              : null,
            priorNight: prior?.night
              ? await modelElementDetailImage(prior.night, element.region)
              : null,
            source:
              composition &&
              compositionBounds.has(`${element.kind}:${element.id}`)
                ? await modelCompositionSourceDetailImage(
                    input.artwork,
                    compositionBounds.get(`${element.kind}:${element.id}`)!,
                  )
                : null,
          };
        }),
      )
    : [];
  const singleDetails = elements
    ? []
    : await Promise.all(
        [input.day, input.night]
          .filter((bytes): bytes is Uint8Array => bytes !== null)
          .map((bytes) =>
            modelSignDetailImage(
              bytes,
              fitted?.bytes ?? input.artwork,
              input.placement,
            ),
          ),
      );
  const priorImages = input.prior
    ? await Promise.all(
        [input.prior.day, input.prior.night]
          .filter((bytes): bytes is Uint8Array => bytes !== null)
          .map((bytes) => modelImage(bytes)),
      )
    : [];
  const detailImages = elements
    ? elementDetails.flatMap((detail) =>
        [
          detail.source,
          detail.priorDay,
          detail.priorNight,
          detail.day,
          detail.night,
        ].filter((image) => image !== null),
      )
    : singleDetails;
  if (
    [...images, ...priorImages, ...detailImages].reduce(
      (sum, image) => sum + image.bytes.length,
      0,
    ) > input.profile.maxInputBytes
  )
    throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
  const colors = {
    signType: input.spec.signType,
    cabinet: input.spec.cabinet,
    lighting: input.spec.lighting,
    mounting: input.spec.mounting,
    face: input.spec.face,
    return: input.spec.return,
    backer: input.spec.backer,
    led: input.spec.led,
    placement: input.placement,
    nightRequested: input.night !== null,
  };
  const elementTargets = elements?.map((element, index) => {
    const line = composition?.textLines.find(
      (item) => element.kind === "text" && item.id === element.id,
    );
    const artwork = composition?.artworkElements.find(
      (item) =>
        element.kind === "artwork" && item.artworkVersionId === element.id,
    );
    const selected = line
      ? {
          signType: line.signType,
          cabinet: line.cabinet,
          lighting: line.lighting,
          mounting: line.mount,
          material: line.material,
          faceColor: line.faceColor,
          returnColor: line.returnColor,
          ledColor: line.ledColor,
        }
      : (artwork?.spec ?? (element.role === "NEW" ? colors : null));
    return {
      label: `ELEMENT_${index + 1}`,
      kind: element.kind,
      role: element.role,
      region: element.region,
      source: elementDetails[index]?.source
        ? `ELEMENT_${index + 1}_SOURCE_ARTWORK_DETAIL`
        : element.role === "NEW"
          ? "ARTWORK"
          : undefined,
      selected,
    };
  });
  const parts: Record<string, unknown>[] = [
    {
      text: `${promptTemplate}\n${MOCKUP_ARTWORK_IDENTITY_LOCK}\nREVIEW ENFORCEMENT: Any altered front graphic or invented cutout fails artworkIdentity and frontFaceShape; when DAY and NIGHT differ it also fails nightSignPresent.\nTARGET: ${JSON.stringify(colors)}${
        elements
          ? `\nELEMENT REVIEW: Inspect every listed element independently at its own wall region. The output checks are aggregate checks: a check is PASS only if every applicable element passes; one FAIL makes the aggregate FAIL, and any uncertainty makes it UNCERTAIN. For frontFaceShape, compare each installed element's front-face outline, corner radii, proportions, aspect ratio and confirmed size against its source image listed in ELEMENTS: a rounded rectangle must stay rounded with the same radius, no edge may be squared off or redrawn, no generic rectangle/cabinet/panel/backer may replace the confirmed face, and the sign must not be scaled up or down. Keep all prior installed elements and assess the new element; do not treat a prior sign as an old sign to remove. ${hasCabinet ? "Only independently mounted illuminated letters must emit their own selected light." : "An illuminated element's small lower text must emit its own selected light."} Never approve missing, moved, merged, recolored, reshaped, resized or extra elements. Element IDs are ordinal review labels only. ELEMENTS: ${JSON.stringify(elementTargets)}`
          : ""
      }`,
    },
  ];
  images.forEach((image, index) => {
    parts.push({ text: `${frames[index]![0]}:` });
    parts.push({
      inlineData: {
        mimeType: image.mimeType,
        data: image.bytes.toString("base64"),
      },
    });
  });
  parts.push({
    text: `DETAIL REVIEW: Use full frames for scene preservation and individual detail crops for every small glyph, material, wall contact and selected light. ${hasCabinet ? "For independently lit letters, a dark lower line fails nightSignPresent." : "A bright main word with a dark lower line fails nightSignPresent."} Detail crops are evidence only, never extra signs.`,
  });
  if (elements) {
    priorImages.forEach((image, index) => {
      parts.push({
        text: `${index === 0 ? "PRIOR_DAY" : "PRIOR_NIGHT"}_FULL_FRAME:`,
      });
      parts.push({
        inlineData: {
          mimeType: image.mimeType,
          data: image.bytes.toString("base64"),
        },
      });
    });
    elementDetails.forEach((detail, index) => {
      for (const [label, image] of [
        ["SOURCE_ARTWORK", detail.source],
        ["PRIOR_DAY", detail.priorDay],
        ["PRIOR_NIGHT", detail.priorNight],
        ["DAY", detail.day],
        ["NIGHT", detail.night],
      ] as const) {
        if (!image) continue;
        parts.push({ text: `ELEMENT_${index + 1}_${label}_DETAIL:` });
        parts.push({
          inlineData: {
            mimeType: image.mimeType,
            data: image.bytes.toString("base64"),
          },
        });
      }
    });
  } else {
    singleDetails.forEach((image, index) => {
      parts.push({ text: `${index === 0 ? "DAY" : "NIGHT"}_SIGN_DETAIL:` });
      parts.push({
        inlineData: {
          mimeType: image.mimeType,
          data: image.bytes.toString("base64"),
        },
      });
    });
  }
  const labels = parts.flatMap((entry, i) =>
    entry.inlineData ? [String(parts[i - 1]?.text).replace(/:$/, "")] : [],
  );
  const first = parts[0]!;
  first.text = [
    first.text,
    `ATTACHED IMAGES IN ORDER: ${labels.join(", ")}. Each label identifies only the image immediately after it.`,
    input.placementReference
      ? "Use PLACEMENT_REFERENCE for the confirmed footprint. Compare the outer path, internal color boundaries, gaps and solid regions of ARTWORK with each labeled candidate detail individually, then compare views. Ignore only depth and external shadows. If the evidence is insufficient, mark the affected check UNCERTAIN. Similar overall appearance is insufficient for PASS."
      : "",
    ...(input.failedChecks
      ? Object.entries(input.failedChecks).map(
          ([mode, checks]) =>
            `PROGRAM CHECK on ${mode}_CANDIDATE failed: ${checks.join(", ")}. Inspect these specific failures against CLEAN_PLATE and ARTWORK. Do not approve an unresolved violation. Describe the location, visible discrepancy and precise edit for each failure. If it cannot be localized, report UNCERTAIN and the missing evidence. Do not invent defects.`,
        )
      : []),
  ]
    .filter(Boolean)
    .join("\n");
  const requestBody = JSON.stringify({
    contents: [{ role: "user", parts }],
    generationConfig: {
      temperature: 0,
      maxOutputTokens: input.profile.maxOutputTokens,
      responseMimeType: "application/json",
      responseSchema: prompt.outputSchema,
    },
  });
  if (Date.now() >= deadlineAt) throw new Error("MOCKUP_REVIEW_DEADLINE");
  await persistImageModelRequest(
    input.profile,
    requestBody,
    input.recordRequest,
  );
  const startedAt = Date.now();
  const remainingMs = deadlineAt - startedAt;
  if (remainingMs < 1) throw new Error("MOCKUP_REVIEW_DEADLINE");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), remainingMs);
  try {
    let response: Response;
    try {
      response = await (input.fetcher ?? fetch)(input.profile.endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": input.apiKey,
        },
        body: requestBody,
        signal: controller.signal,
        redirect: "error",
        cache: "no-store",
      });
    } catch (error) {
      throw new MockupReviewTransportError(transportCategory(error));
    }
    if (!response.ok) throw new Error("MOCKUP_REVIEW_PROVIDER_FAILED");
    let raw: string;
    try {
      raw = await response.text();
    } catch {
      throw new Error("MOCKUP_REVIEW_PROVIDER_RESPONSE_FAILED");
    }
    // The registry caps answer bytes. Bound provider metadata independently,
    // including signatures and escaped JSON, without logging provider text.
    const responseBytes = Buffer.byteLength(raw);
    let usage: Readonly<Record<string, number>> = {};
    function invalid(reason: string): never {
      console.warn("mockup.review.invalid_output", {
        reason,
        responseBytes,
        ...usage,
      });
      throw new Error("MOCKUP_REVIEW_OUTPUT_INVALID");
    }
    if (responseBytes > input.profile.maxOutputBytes + 65_536)
      invalid("ENVELOPE_TOO_LARGE");
    let envelope: Record<string, unknown> | null;
    try {
      envelope = object(JSON.parse(raw));
    } catch {
      invalid("ENVELOPE_JSON");
    }
    usage = safeUsage(envelope?.usageMetadata);
    const candidates = envelope?.candidates;
    if (!Array.isArray(candidates) || candidates.length !== 1)
      invalid("CANDIDATE_COUNT");
    const candidate = object(candidates[0]);
    if (
      candidate?.finishReason !== undefined &&
      candidate.finishReason !== "STOP"
    )
      invalid(
        candidate.finishReason === "MAX_TOKENS"
          ? "MAX_TOKENS"
          : "FINISH_REASON",
      );
    const responseParts = object(candidate?.content)?.parts;
    if (!Array.isArray(responseParts) || !responseParts.length)
      invalid("MISSING_PARTS");
    const textParts: string[] = [];
    for (const part of responseParts) {
      const value = object(part);
      if (value?.thought === true) continue;
      if (typeof value?.text !== "string") invalid("NON_TEXT_PART");
      textParts.push(value.text);
    }
    const answerText = textParts.join("");
    if (!answerText.trim()) invalid("EMPTY_ANSWER");
    if (Buffer.byteLength(answerText) > input.profile.maxOutputBytes)
      invalid("ANSWER_TOO_LARGE");
    let answerFields: Record<string, unknown> | null;
    try {
      answerFields = object(JSON.parse(answerText));
    } catch {
      invalid("ANSWER_JSON");
    }
    let assessment;
    try {
      assessment = {
        ...parseResult(answerFields, collectAll),
        ...(input.current
          ? {
              currentReview: parseResult(
                answerFields?.currentReview,
                collectAll,
              ),
              comparison: parseComparison(answerFields?.comparison),
            }
          : {}),
      };
    } catch {
      invalid("ANSWER_SCHEMA");
    }
    return {
      ...assessment,
      inputHash,
      outputHash: createHash("sha256").update(answerText).digest("hex"),
      routeKey: input.profile.routeKey,
      modelId: input.profile.modelId,
      usage,
      estimatedCostMicros: input.profile.unitCostMicros,
      elapsedMs: Date.now() - startedAt,
    };
  } catch (error) {
    if (controller.signal.aborted) throw new Error("MOCKUP_REVIEW_TIMEOUT");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
