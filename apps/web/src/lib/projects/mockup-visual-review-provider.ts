import "server-only";

import { createHash } from "node:crypto";
import sharp from "sharp";
import type {
  MockupPromptPlacement,
  MockupPromptSpec,
} from "@signflow/vertical-signage";

const HASH = /^[0-9a-f]{64}$/;
const MODEL_ID = /^[a-z0-9][a-z0-9.-]{1,100}$/;
const CHECK_NAMES = [
  "artworkIdentity",
  "oldSignRemoved",
  "dayLightsOff",
  "nightSignPresent",
  "sceneConsistency",
  "returnAppearance",
] as const;
type CheckName = (typeof CHECK_NAMES)[number];
type CheckResult = "PASS" | "FAIL" | "UNCERTAIN";
type Verdict = "PASS" | "REJECT" | "UNCERTAIN";

export type MockupVisualReviewProfile = Readonly<{
  routeKey: "image.mockup.visual_review";
  provider: "GOOGLE";
  modelId: string;
  status: "APPROVED" | "PENDING_EVALUATION";
  evaluatedAt: string | null;
  endpoint: string;
  promptTemplate: string;
  outputSchema: Record<string, unknown>;
  timeoutMs: number;
  maxInputBytes: number;
  maxOutputBytes: number;
  maxOutputTokens: number;
  unitCostMicros: number;
}>;

export type MockupVisualReviewResult = Readonly<{
  verdict: Verdict;
  checks: Readonly<Record<CheckName, CheckResult>>;
  confidence: number;
  inputHash: string;
  outputHash: string;
  routeKey: "image.mockup.visual_review";
  modelId: string;
  usage: Readonly<Record<string, number>>;
  estimatedCostMicros: number;
  elapsedMs: number;
}>;

export type MockupVisualReviewInput = Readonly<{
  profile: MockupVisualReviewProfile;
  apiKey: string;
  cleanPlate: Uint8Array;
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
  fetcher?: typeof fetch;
}>;

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function assertProfile(profile: MockupVisualReviewProfile): void {
  if (
    profile.routeKey !== "image.mockup.visual_review" ||
    profile.provider !== "GOOGLE" ||
    !MODEL_ID.test(profile.modelId) ||
    profile.status !== "APPROVED" ||
    !profile.evaluatedAt ||
    !Number.isFinite(Date.parse(profile.evaluatedAt)) ||
    Date.parse(profile.evaluatedAt) > Date.now() ||
    profile.endpoint !==
      `https://generativelanguage.googleapis.com/v1beta/models/${profile.modelId}:generateContent` ||
    typeof profile.promptTemplate !== "string" ||
    profile.promptTemplate.length < 20 ||
    profile.promptTemplate.length > 8000 ||
    !object(profile.outputSchema) ||
    profile.outputSchema.type !== "OBJECT" ||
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

async function modelImage(bytes: Uint8Array): Promise<Buffer> {
  try {
    const image = sharp(bytes, {
      failOn: "error",
      limitInputPixels: 40_000_000,
    });
    const metadata = await image.metadata();
    if ((metadata.pages ?? 1) !== 1)
      throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
    return await image
      .rotate()
      .resize({
        width: 1024,
        height: 1024,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 78 })
      .toBuffer();
  } catch {
    throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
  }
}

function parseResult(
  value: unknown,
): Pick<MockupVisualReviewResult, "verdict" | "checks" | "confidence"> {
  const row = object(value);
  const checks = object(row?.checks);
  if (
    !row ||
    !checks ||
    !["PASS", "REJECT", "UNCERTAIN"].includes(String(row.verdict)) ||
    typeof row.confidence !== "number" ||
    !Number.isFinite(row.confidence) ||
    row.confidence < 0 ||
    row.confidence > 1 ||
    CHECK_NAMES.some(
      (name) => !["PASS", "FAIL", "UNCERTAIN"].includes(String(checks[name])),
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
          row.confidence >= 0.95 &&
          Object.values(typedChecks).every((check) => check === "PASS")
        ? "PASS"
        : "UNCERTAIN";
  return { verdict, checks: typedChecks, confidence: row.confidence };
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
  assertProfile(input.profile);
  if (input.spec.composition !== undefined)
    throw new Error("MOCKUP_REVIEW_COMPOSITION_UNSUPPORTED");
  if (!input.apiKey) throw new Error("MOCKUP_REVIEW_CREDENTIAL_MISSING");
  assertHash(input.cleanPlate, input.hashes.cleanPlate);
  assertHash(input.artwork, input.hashes.artwork);
  assertHash(input.day, input.hashes.day);
  assertHash(input.night, input.hashes.night);
  const inputHash = createHash("sha256")
    .update(
      JSON.stringify({
        routeKey: input.profile.routeKey,
        modelId: input.profile.modelId,
        promptTemplate: input.profile.promptTemplate,
        outputSchema: input.profile.outputSchema,
        hashes: input.hashes,
        spec: input.spec,
        placement: input.placement,
      }),
    )
    .digest("hex");
  const images = await Promise.all(
    [input.cleanPlate, input.artwork, input.day, input.night]
      .filter((bytes): bytes is Uint8Array => bytes !== null)
      .map(modelImage),
  );
  if (
    images.reduce((sum, bytes) => sum + bytes.length, 0) >
    input.profile.maxInputBytes
  )
    throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
  const colors = {
    signType: input.spec.signType,
    lighting: input.spec.lighting,
    mounting: input.spec.mounting,
    face: input.spec.face,
    return: input.spec.return,
    led: input.spec.led,
    placement: input.placement,
    nightRequested: input.night !== null,
  };
  const parts: Record<string, unknown>[] = [
    {
      text: `${input.profile.promptTemplate}\nTARGET: ${JSON.stringify(colors)}`,
    },
  ];
  const labels = ["CLEAN_PLATE", "ARTWORK", "DAY_CANDIDATE", "NIGHT_CANDIDATE"];
  images.forEach((bytes, index) => {
    parts.push({ text: `${labels[index]}:` });
    parts.push({
      inlineData: { mimeType: "image/jpeg", data: bytes.toString("base64") },
    });
  });
  const controller = new AbortController();
  const startedAt = Date.now();
  const timer = setTimeout(() => controller.abort(), input.profile.timeoutMs);
  try {
    let response: Response;
    try {
      response = await (input.fetcher ?? fetch)(input.profile.endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": input.apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            temperature: 0,
            maxOutputTokens: input.profile.maxOutputTokens,
            responseMimeType: "application/json",
            responseSchema: input.profile.outputSchema,
          },
        }),
        signal: controller.signal,
        redirect: "error",
        cache: "no-store",
      });
    } catch {
      throw new Error("MOCKUP_REVIEW_PROVIDER_REQUEST_FAILED");
    }
    if (!response.ok) throw new Error("MOCKUP_REVIEW_PROVIDER_FAILED");
    let raw: string;
    try {
      raw = await response.text();
    } catch {
      throw new Error("MOCKUP_REVIEW_PROVIDER_RESPONSE_FAILED");
    }
    if (Buffer.byteLength(raw) > input.profile.maxOutputBytes)
      throw new Error("MOCKUP_REVIEW_OUTPUT_INVALID");
    let envelope: Record<string, unknown> | null;
    try {
      envelope = object(JSON.parse(raw));
    } catch {
      throw new Error("MOCKUP_REVIEW_OUTPUT_INVALID");
    }
    const candidates = envelope?.candidates;
    if (!Array.isArray(candidates) || candidates.length !== 1)
      throw new Error("MOCKUP_REVIEW_OUTPUT_INVALID");
    const candidate = object(candidates[0]);
    const content = object(candidate?.content);
    const responseParts = content?.parts;
    if (!Array.isArray(responseParts) || responseParts.length !== 1)
      throw new Error("MOCKUP_REVIEW_OUTPUT_INVALID");
    const answer = object(responseParts[0]);
    if (typeof answer?.text !== "string")
      throw new Error("MOCKUP_REVIEW_OUTPUT_INVALID");
    let parsed: unknown;
    try {
      parsed = JSON.parse(answer.text);
    } catch {
      throw new Error("MOCKUP_REVIEW_OUTPUT_INVALID");
    }
    return {
      ...parseResult(parsed),
      inputHash,
      outputHash: createHash("sha256").update(answer.text).digest("hex"),
      routeKey: input.profile.routeKey,
      modelId: input.profile.modelId,
      usage: safeUsage(envelope?.usageMetadata),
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
