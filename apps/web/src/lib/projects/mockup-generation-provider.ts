import "server-only";

import { normalizeMockupAcceptancePrompt } from "@signflow/vertical-signage/mockup-prompt";
import sharp from "sharp";
import {
  persistImageModelRequest,
  type RecordImageModelRequest,
} from "./image-model-request-record";

export type MockupModelProfile = Readonly<{
  routeKey: string;
  provider: "GOOGLE";
  modelId: string;
  status: "APPROVED" | "PENDING_EVALUATION";
  evaluatedAt: string | null;
  endpoint: string;
  timeoutMs: number;
  maxInputBytes: number;
  maxOutputBytes: number;
  unitCostMicros: number | null;
  fallbackMaxUnitCostMicros?: number;
  fallbackProfiles?: readonly MockupModelProfile[];
}>;

export type MockupProviderAttempt = Readonly<{
  routeKey: string;
  provider: "GOOGLE";
  modelId: string;
  status: "SUCCEEDED" | "RATE_LIMITED" | "FAILED";
  httpStatus: number | null;
  elapsedMs: number;
  usage: Readonly<Record<string, number>>;
  estimatedCostMicros: number | null;
}>;

type MockupProviderRouting = Readonly<{
  recordRequest?: RecordImageModelRequest;
  /** Registry ceiling minus reserve for the remaining mandatory stage. */
  costCeilingMicros?: number;
  routingState?: { rateLimitedModelIds: Set<string> };
  costState?: { estimatedCostMicros: number; hasUnknownCost: boolean };
  onAttempt?: (attempt: MockupProviderAttempt) => void;
}>;

export type MockupProviderImage = Readonly<{
  bytes: Uint8Array;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
}>;

export type MockupGenerationCheckName =
  | "artworkIdentity"
  | "frontFaceShape"
  | "oldSignRemoved"
  | "dayLightsOff"
  | "nightSignPresent"
  | "sceneConsistency"
  | "returnAppearance";

export type MockupGenerationCheckResult = "PASS" | "FAIL" | "UNCERTAIN";
export type MockupGenerationVerdict = "PASS" | "REJECT" | "UNCERTAIN";

export type MockupGenerationFailure = Readonly<{
  check: MockupGenerationCheckName;
  reason: string;
  fix: string;
}>;

export type MockupGenerationSelfAssessment = Readonly<{
  verdict: MockupGenerationVerdict;
  confidence: number;
  checks: Readonly<
    Record<MockupGenerationCheckName, MockupGenerationCheckResult>
  >;
  /** Empty when verdict is PASS; otherwise every non-PASS check name. */
  failedChecks: readonly MockupGenerationCheckName[];
  /** One detailed reason and concrete fix for each non-PASS check. */
  failures: readonly MockupGenerationFailure[];
  /** Empty when verdict is PASS; otherwise concrete correction instructions. */
  optimizationNotes: string;
}>;

export type MockupProviderResult = Readonly<{
  bytes: Uint8Array;
  usage: Readonly<Record<string, number>>;
  /** Mandatory structured return for sign-stage generation. */
  selfAssessment?: MockupGenerationSelfAssessment | null;
}>;

const SELF_ASSESSMENT_CHECKS = [
  "artworkIdentity",
  "frontFaceShape",
  "oldSignRemoved",
  "dayLightsOff",
  "nightSignPresent",
  "sceneConsistency",
  "returnAppearance",
] as const satisfies readonly MockupGenerationCheckName[];

function isCheckResult(value: unknown): value is MockupGenerationCheckResult {
  return value === "PASS" || value === "FAIL" || value === "UNCERTAIN";
}

function parseGeneratorSelfAssessment(
  parts: unknown[],
): MockupGenerationSelfAssessment | null {
  const textParts = parts
    .map((part) => asRecord(part))
    .filter((part) => part.thought !== true && typeof part.text === "string")
    .map((part) => part.text as string);
  if (textParts.length !== 1 || textParts[0]!.length > 2048) return null;
  let parsed: Record<string, unknown>;
  try {
    parsed = asRecord(JSON.parse(textParts[0]!));
  } catch {
    return null;
  }
  const checks = asRecord(parsed.checks);
  const verdict = parsed.verdict;
  if (
    (verdict !== "PASS" && verdict !== "REJECT" && verdict !== "UNCERTAIN") ||
    typeof parsed.confidence !== "number" ||
    !Number.isFinite(parsed.confidence) ||
    parsed.confidence < 0 ||
    parsed.confidence > 1 ||
    !Array.isArray(parsed.failedChecks) ||
    !Array.isArray(parsed.failures) ||
    typeof parsed.optimizationNotes !== "string" ||
    parsed.optimizationNotes.length > 2048 ||
    Object.keys(checks).length !== SELF_ASSESSMENT_CHECKS.length ||
    SELF_ASSESSMENT_CHECKS.some((name) => !isCheckResult(checks[name]))
  )
    return null;

  const failedChecks = parsed.failedChecks;
  if (
    failedChecks.some(
      (name) =>
        !SELF_ASSESSMENT_CHECKS.includes(name as MockupGenerationCheckName),
    ) ||
    new Set(failedChecks).size !== failedChecks.length
  )
    return null;
  const failures = parsed.failures;
  const expectedFailed = SELF_ASSESSMENT_CHECKS.filter(
    (name) => checks[name] !== "PASS",
  );
  if (
    failures.length !== expectedFailed.length ||
    failures.some((item) => {
      const failure = asRecord(item);
      return (
        !SELF_ASSESSMENT_CHECKS.includes(
          failure.check as MockupGenerationCheckName,
        ) ||
        typeof failure.reason !== "string" ||
        failure.reason.trim().length < 1 ||
        failure.reason.length > 1024 ||
        typeof failure.fix !== "string" ||
        failure.fix.trim().length < 1 ||
        failure.fix.length > 1024
      );
    }) ||
    expectedFailed.some(
      (name) => !failures.some((item) => asRecord(item).check === name),
    ) ||
    failedChecks.length !== expectedFailed.length ||
    expectedFailed.some((name) => !failedChecks.includes(name)) ||
    (verdict === "PASS" &&
      (expectedFailed.length > 0 || parsed.optimizationNotes !== "")) ||
    (verdict !== "PASS" &&
      (expectedFailed.length === 0 || parsed.optimizationNotes.trim() === ""))
  )
    return null;

  return {
    verdict,
    confidence: parsed.confidence,
    checks: Object.fromEntries(
      SELF_ASSESSMENT_CHECKS.map((name) => [name, checks[name]]),
    ) as MockupGenerationSelfAssessment["checks"],
    failedChecks:
      failedChecks as MockupGenerationSelfAssessment["failedChecks"],
    failures: failures as MockupGenerationSelfAssessment["failures"],
    optimizationNotes: parsed.optimizationNotes,
  };
}

export type MockupProviderTransportDiagnostic = Readonly<{
  failurePoint: "FETCH" | "RESPONSE_BODY";
  failureCategory: "DNS" | "CONNECT" | "TLS" | "SOCKET" | "UNKNOWN";
}>;

class MockupProviderTransportError extends Error {
  readonly diagnostic: MockupProviderTransportDiagnostic;

  constructor(diagnostic: MockupProviderTransportDiagnostic) {
    super("MOCKUP_PROVIDER_REQUEST_FAILED");
    this.name = "MockupProviderTransportError";
    this.diagnostic = diagnostic;
  }
}

export function mockupProviderTransportDiagnostics(
  error: unknown,
): MockupProviderTransportDiagnostic | null {
  return error instanceof MockupProviderTransportError
    ? error.diagnostic
    : null;
}

class MockupProviderHttpError extends Error {
  constructor(readonly httpStatus: number) {
    super(
      httpStatus === 402
        ? "MOCKUP_PROVIDER_PAYMENT_REQUIRED"
        : httpStatus === 429
          ? "MOCKUP_PROVIDER_RATE_LIMITED"
          : "MOCKUP_PROVIDER_FAILED",
    );
    this.name = "MockupProviderHttpError";
  }
}

/** Status only; never retain the provider body, request headers or cause. */
export function mockupProviderHttpStatus(error: unknown): number | null {
  return error instanceof MockupProviderHttpError ? error.httpStatus : null;
}

const PROVIDER_HOST = "generativelanguage.googleapis.com";
const CANDIDATE_MODEL_ID = "gemini-nano-banana-2.1";

export async function generateMockupImage(
  input: MockupProviderRouting &
    Readonly<{
      profile: MockupModelProfile;
      apiKey: string;
      prompt: string;
      cleanPlate: MockupProviderImage;
      artwork: MockupProviderImage;
      placementReference: MockupProviderImage;
      componentColorReference?: MockupProviderImage | null;
      currentRender?: MockupProviderImage;
      pairedDayReference?: MockupProviderImage;
      fetcher?: typeof fetch;
    }>,
): Promise<MockupProviderResult> {
  return generateImageRequest(
    input,
    [
      { label: "CLEAN_PLATE", image: input.cleanPlate },
      { label: "ARTWORK", image: input.artwork },
      { label: "PLACEMENT_REFERENCE", image: input.placementReference },
      ...(input.componentColorReference
        ? [
            {
              label: "COMPONENT_COLOR_REFERENCE",
              image: input.componentColorReference,
            },
          ]
        : []),
      ...(input.currentRender
        ? [{ label: "CURRENT_RENDER", image: input.currentRender }]
        : []),
      ...(input.pairedDayReference
        ? [{ label: "PAIRED_DAY_REFERENCE", image: input.pairedDayReference }]
        : []),
    ],
    true,
  );
}

/** Relight the source scene without supplying artwork or sign-placement cues. */
export async function generateSceneRelightImage(
  input: MockupProviderRouting &
    Readonly<{
      profile: MockupModelProfile;
      apiKey: string;
      prompt: string;
      cleanPlate: MockupProviderImage;
      fetcher?: typeof fetch;
    }>,
): Promise<MockupProviderResult> {
  return generateImageRequest(input, [
    { label: "CLEAN_PLATE", image: input.cleanPlate },
  ]);
}

async function generateImageRequest(
  input: MockupProviderRouting &
    Readonly<{
      profile: MockupModelProfile;
      apiKey: string;
      prompt: string;
      cleanPlate: MockupProviderImage;
      fetcher?: typeof fetch;
    }>,
  inputs: ReadonlyArray<
    Readonly<{ label: string; image: MockupProviderImage }>
  >,
  requestSelfAssessment = false,
): Promise<MockupProviderResult> {
  const { profile } = input;
  const fallbacks = profile.fallbackProfiles ?? [];
  if (!Array.isArray(fallbacks) || fallbacks.length > 3) {
    throw new Error("MOCKUP_MODEL_CONFIG_INVALID");
  }
  const limit = profile.fallbackMaxUnitCostMicros;
  const costState = input.costState ?? {
    estimatedCostMicros: 0,
    hasUnknownCost: false,
  };
  const ceiling = input.costCeilingMicros;
  const validCost = (value: unknown): value is number =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
  if (
    ceiling !== undefined &&
    (!validCost(ceiling) ||
      costState.hasUnknownCost ||
      !validCost(costState.estimatedCostMicros))
  )
    throw new Error("MOCKUP_PROVIDER_BUDGET_EXHAUSTED");
  let budgetBlocked = false;
  const eligible = fallbacks.filter(
    (candidate) =>
      candidate &&
      candidate.provider === "GOOGLE" &&
      candidate.routeKey.startsWith("image.mockup.generate.fallback.") &&
      candidate.status === "APPROVED" &&
      candidate.evaluatedAt !== null &&
      Number.isFinite(Date.parse(candidate.evaluatedAt)) &&
      Date.parse(candidate.evaluatedAt) <= Date.now() &&
      !candidate.fallbackProfiles?.length &&
      !costState.hasUnknownCost &&
      typeof limit === "number" &&
      Number.isSafeInteger(limit) &&
      limit >= 0 &&
      typeof candidate.unitCostMicros === "number" &&
      Number.isSafeInteger(candidate.unitCostMicros) &&
      candidate.unitCostMicros >= 0 &&
      candidate.unitCostMicros <= limit - costState.estimatedCostMicros,
  );
  const deadlineAt = Date.now() + profile.timeoutMs;
  const unavailable =
    input.routingState?.rateLimitedModelIds ?? new Set<string>();
  const attempted = new Set<string>();
  for (const candidate of [profile, ...eligible]) {
    if (attempted.has(candidate.modelId) || unavailable.has(candidate.modelId))
      continue;
    attempted.add(candidate.modelId);
    // A quota fallback must obey the same retry allocation as primary.
    // Never spend the reserve needed by the next mandatory stage.
    if (
      ceiling !== undefined &&
      (!validCost(candidate.unitCostMicros) ||
        candidate.unitCostMicros > ceiling - costState.estimatedCostMicros)
    ) {
      budgetBlocked = true;
      continue;
    }
    const startedAt = Date.now();
    const remainingMs = deadlineAt - startedAt;
    if (remainingMs < 1) throw new Error("MOCKUP_PROVIDER_TIMEOUT");
    let result: MockupProviderResult;
    try {
      result = await generateSingleImageRequest(
        {
          ...input,
          deadlineAt: Math.min(deadlineAt, startedAt + candidate.timeoutMs),
          profile: {
            ...candidate,
            timeoutMs: Math.min(candidate.timeoutMs, remainingMs),
          },
        },
        inputs,
        requestSelfAssessment,
      );
    } catch (error) {
      // Expired during preparation or archival. No model was contacted,
      // so there is no provider attempt, uncertain spend or quota fallback.
      if (error instanceof Error && error.message === "MOCKUP_WORKER_DEADLINE")
        throw error;
      const httpStatus = mockupProviderHttpStatus(error);
      // A complete HTTP 200 response that fails image QA is a known paid
      // result. Account for it so the durable quality retry can spend its next
      // reserved attempt; transport errors remain cost-ambiguous. Generator
      // review findings stay attached to a returned image and are not failures.
      const completedQualityResponse =
        error instanceof Error &&
        error.message === "MOCKUP_OUTPUT_ASPECT_INVALID";
      if (completedQualityResponse) {
        if (candidate.unitCostMicros === null) costState.hasUnknownCost = true;
        else costState.estimatedCostMicros += candidate.unitCostMicros;
      }
      input.onAttempt?.({
        routeKey: candidate.routeKey,
        provider: candidate.provider,
        modelId: candidate.modelId,
        status: httpStatus === 429 ? "RATE_LIMITED" : "FAILED",
        httpStatus: completedQualityResponse ? 200 : httpStatus,
        elapsedMs: Date.now() - startedAt,
        usage: {},
        estimatedCostMicros: completedQualityResponse
          ? candidate.unitCostMicros
          : null,
      });
      if (httpStatus !== 429) throw error;
      unavailable.add(candidate.modelId);
      if (Date.now() >= deadlineAt) throw new Error("MOCKUP_PROVIDER_TIMEOUT");
      continue;
    }
    if (candidate.unitCostMicros === null) costState.hasUnknownCost = true;
    else costState.estimatedCostMicros += candidate.unitCostMicros;
    input.onAttempt?.({
      routeKey: candidate.routeKey,
      provider: candidate.provider,
      modelId: candidate.modelId,
      status: "SUCCEEDED",
      httpStatus: 200,
      elapsedMs: Date.now() - startedAt,
      usage: result.usage,
      estimatedCostMicros: candidate.unitCostMicros,
    });
    return result;
  }
  if (budgetBlocked) throw new Error("MOCKUP_PROVIDER_BUDGET_EXHAUSTED");
  throw new MockupProviderHttpError(429);
}

async function generateSingleImageRequest(
  input: Pick<MockupProviderRouting, "recordRequest"> &
    Readonly<{
      deadlineAt: number;
      profile: MockupModelProfile;
      apiKey: string;
      prompt: string;
      cleanPlate: MockupProviderImage;
      fetcher?: typeof fetch;
    }>,
  inputs: ReadonlyArray<
    Readonly<{ label: string; image: MockupProviderImage }>
  >,
  requestSelfAssessment: boolean,
): Promise<MockupProviderResult> {
  const { profile } = input;
  if (
    !(
      profile.routeKey === "image.mockup.generate" ||
      (profile.routeKey.startsWith("image.mockup.generate.fallback.") &&
        profile.status === "APPROVED")
    ) ||
    profile.provider !== "GOOGLE" ||
    (profile.status !== "APPROVED" &&
      profile.status !== "PENDING_EVALUATION") ||
    (profile.status === "APPROVED" &&
      (profile.evaluatedAt === null ||
        !Number.isFinite(Date.parse(profile.evaluatedAt)))) ||
    (profile.status === "PENDING_EVALUATION" &&
      (profile.evaluatedAt !== null ||
        profile.modelId !== CANDIDATE_MODEL_ID)) ||
    !/^[a-zA-Z0-9._-]+$/.test(profile.modelId)
  ) {
    throw new Error("MOCKUP_MODEL_NOT_APPROVED");
  }
  const endpoint = new URL(profile.endpoint);
  if (
    endpoint.protocol !== "https:" ||
    endpoint.hostname !== PROVIDER_HOST ||
    endpoint.username ||
    endpoint.password ||
    endpoint.search ||
    endpoint.hash ||
    endpoint.pathname !== `/v1beta/models/${profile.modelId}:generateContent`
  ) {
    throw new Error("MOCKUP_MODEL_ENDPOINT_INVALID");
  }
  if (
    !input.apiKey ||
    !input.prompt ||
    !Number.isSafeInteger(profile.timeoutMs) ||
    profile.timeoutMs < 1 ||
    profile.timeoutMs > 180_000 ||
    !Number.isSafeInteger(profile.maxInputBytes) ||
    profile.maxInputBytes < 1 ||
    profile.maxInputBytes > 36 * 1024 * 1024 ||
    !Number.isSafeInteger(profile.maxOutputBytes) ||
    profile.maxOutputBytes < 1 ||
    profile.maxOutputBytes > 16 * 1024 * 1024
  ) {
    throw new Error("MOCKUP_MODEL_CONFIG_INVALID");
  }
  if (
    inputs.some(({ image }) => !image.bytes.length) ||
    inputs.reduce((size, { image }) => size + image.bytes.length, 0) >
      profile.maxInputBytes
  ) {
    throw new Error("MOCKUP_MODEL_INPUT_INVALID");
  }
  const { width: sourceWidth, height: sourceHeight } = await sharp(
    input.cleanPlate.bytes,
  ).metadata();
  if (!sourceWidth || !sourceHeight)
    throw new Error("MOCKUP_MODEL_INPUT_INVALID");
  const canvas = supportedOutputCanvas(sourceWidth, sourceHeight);
  // Sign-stage prompts use photograph-relative coordinates. Keep their
  // original frame; only single-image scene relighting uses added padding.
  const usesCanvas =
    inputs.length === 1 ||
    (canvas.width === sourceWidth && canvas.height === sourceHeight);
  const hasPadding =
    usesCanvas &&
    (canvas.width !== sourceWidth || canvas.height !== sourceHeight);
  const preparedInputs = hasPadding
    ? [
        {
          label: inputs[0]!.label,
          image: {
            bytes: new Uint8Array(
              await sharp(input.cleanPlate.bytes, {
                limitInputPixels: 40_000_000,
              })
                .extend({
                  left: canvas.left,
                  right: canvas.width - sourceWidth - canvas.left,
                  top: canvas.top,
                  bottom: canvas.height - sourceHeight - canvas.top,
                  background: "#ffffff",
                })
                .png()
                .toBuffer(),
            ),
            mimeType: "image/png" as const,
          },
        },
      ]
    : inputs;
  if (
    preparedInputs.reduce((size, { image }) => size + image.bytes.length, 0) >
    profile.maxInputBytes
  )
    throw new Error("MOCKUP_MODEL_INPUT_INVALID");
  const parts = [
    {
      text: requestSelfAssessment
        ? `${normalizeMockupAcceptancePrompt(input.prompt)}\nATTACHED IMAGES IN ORDER: ${preparedInputs.map(({ label }) => label).join(", ")}. Each label identifies only the image immediately after it.`
        : input.prompt,
    },
    ...preparedInputs.flatMap(({ label, image }) => [
      { text: `${label} image:` },
      {
        inlineData: {
          mimeType: image.mimeType,
          data: Buffer.from(image.bytes).toString("base64"),
        },
      },
    ]),
  ];
  const requestBody = JSON.stringify({
    contents: [{ role: "user", parts }],
    generationConfig: {
      responseModalities: requestSelfAssessment ? ["TEXT", "IMAGE"] : ["IMAGE"],
      ...(usesCanvas
        ? { imageConfig: { aspectRatio: canvas.aspectRatio } }
        : {}),
    },
  });
  // Persist the final assembled request before any paid provider submission.
  if (Date.now() >= input.deadlineAt) throw new Error("MOCKUP_WORKER_DEADLINE");
  await persistImageModelRequest(profile, requestBody, input.recordRequest);
  const remainingMs = input.deadlineAt - Date.now();
  if (remainingMs < 1) throw new Error("MOCKUP_WORKER_DEADLINE");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), remainingMs);
  let response: Response;
  let bodyText = "";
  try {
    response = await (input.fetcher ?? fetch)(endpoint, {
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
    clearTimeout(timeout);
    if (controller.signal.aborted) throw new Error("MOCKUP_PROVIDER_TIMEOUT");
    throw new MockupProviderTransportError({
      failurePoint: "FETCH",
      failureCategory: transportFailureCategory(error),
    });
  }
  if (!response.ok) {
    clearTimeout(timeout);
    throw new MockupProviderHttpError(response.status);
  }
  try {
    try {
      bodyText = await response.text();
    } catch (error) {
      throw controller.signal.aborted
        ? new Error("MOCKUP_PROVIDER_TIMEOUT")
        : new MockupProviderTransportError({
            failurePoint: "RESPONSE_BODY",
            failureCategory: transportFailureCategory(error),
          });
    }
  } finally {
    // Keep the provider deadline active until the image response body has been
    // fully read. Fetch can resolve headers while the streamed body is stalled.
    clearTimeout(timeout);
  }
  if (bodyText.length > Math.ceil(profile.maxOutputBytes * 1.5) + 65536) {
    throw new Error("MOCKUP_PROVIDER_OUTPUT_INVALID");
  }
  let payload: unknown;
  try {
    payload = JSON.parse(bodyText);
  } catch {
    throw new Error("MOCKUP_PROVIDER_OUTPUT_INVALID");
  }
  const body = asRecord(payload);
  const candidates = body.candidates;
  if (!Array.isArray(candidates) || candidates.length !== 1) {
    throw new Error("MOCKUP_PROVIDER_OUTPUT_INVALID");
  }
  const candidate = asRecord(candidates[0]);
  const content = asRecord(candidate.content);
  const responseParts = content.parts;
  if (!Array.isArray(responseParts)) {
    throw new Error("MOCKUP_PROVIDER_OUTPUT_INVALID");
  }
  const selfAssessment = requestSelfAssessment
    ? parseGeneratorSelfAssessment(responseParts)
    : null;
  const images = responseParts
    .map((part) => asRecord(part).inlineData)
    .filter((part) => part !== undefined);
  if (images.length !== 1) {
    throw new Error("MOCKUP_PROVIDER_OUTPUT_INVALID");
  }
  const output = asRecord(images[0]);
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(
      String(output.mimeType),
    ) ||
    typeof output.data !== "string" ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(output.data)
  ) {
    throw new Error("MOCKUP_PROVIDER_OUTPUT_INVALID");
  }
  const binary = Buffer.from(output.data, "base64");
  if (!binary.length || binary.length > profile.maxOutputBytes) {
    throw new Error("MOCKUP_PROVIDER_OUTPUT_INVALID");
  }
  const expectedFormat: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpeg",
    "image/webp": "webp",
  };
  const metadata = await sharp(binary, {
    failOn: "error",
    limitInputPixels: 40_000_000,
  }).metadata();
  if (
    metadata.format !== expectedFormat[String(output.mimeType)] ||
    !metadata.width ||
    !metadata.height ||
    (metadata.pages ?? 1) !== 1
  ) {
    throw new Error("MOCKUP_PROVIDER_OUTPUT_INVALID");
  }
  let outputBytes = new Uint8Array(binary);
  const hasNativeOutputSize =
    usesCanvas &&
    [1, 2, 4].some(
      (scale) =>
        metadata.width === canvas.nativeWidth * scale &&
        metadata.height === canvas.nativeHeight * scale,
    );
  if (hasPadding || hasNativeOutputSize) {
    const oriented = await sharp(binary).rotate().png().toBuffer();
    const dimensions = await sharp(oriented).metadata();
    const targetRatio = canvas.width / canvas.height;
    const edgeCropFraction = Math.max(
      1 - (dimensions.height! * targetRatio) / dimensions.width!,
      1 - dimensions.width! / targetRatio / dimensions.height!,
    );
    // The API's documented native sizes use a pixel grid, e.g. 768×1376 for
    // 9:16. Accept those exact sizes; reject other substantial ratio changes.
    // Uniform scaling and the original crop keep the worker's geometry QA active.
    const matchesNativeCanvas = [1, 2, 4].some(
      (scale) =>
        dimensions.width === canvas.nativeWidth * scale &&
        dimensions.height === canvas.nativeHeight * scale,
    );
    if (!matchesNativeCanvas && edgeCropFraction > 0.007)
      throw new Error("MOCKUP_OUTPUT_ASPECT_INVALID");
    outputBytes = new Uint8Array(
      await sharp(oriented)
        .resize(canvas.width, canvas.height, { fit: "cover" })
        .extract({
          left: canvas.left,
          top: canvas.top,
          width: sourceWidth,
          height: sourceHeight,
        })
        .png()
        .toBuffer(),
    );
    if (outputBytes.length > profile.maxOutputBytes)
      throw new Error("MOCKUP_PROVIDER_OUTPUT_INVALID");
  }
  const usage = asRecord(body.usageMetadata);
  return {
    bytes: outputBytes,
    ...(selfAssessment ? { selfAssessment } : {}),
    usage: Object.fromEntries(
      ["promptTokenCount", "candidatesTokenCount", "totalTokenCount"]
        .filter(
          (key) =>
            typeof usage[key] === "number" &&
            Number.isSafeInteger(usage[key]) &&
            (usage[key] as number) >= 0,
        )
        .map((key) => [key, usage[key] as number]),
    ),
  };
}

function supportedOutputCanvas(
  width: number,
  height: number,
): Readonly<{
  aspectRatio: string;
  width: number;
  height: number;
  nativeWidth: number;
  nativeHeight: number;
  left: number;
  top: number;
}> {
  // 1K output sizes from the API's aspect-ratios-and-image-size contract.
  const supported = [
    ["1:1", 1, 1, 1024, 1024],
    ["1:4", 1, 4, 512, 2048],
    ["4:1", 4, 1, 2048, 512],
    ["1:8", 1, 8, 384, 3072],
    ["8:1", 8, 1, 3072, 384],
    ["2:3", 2, 3, 848, 1264],
    ["3:2", 3, 2, 1264, 848],
    ["3:4", 3, 4, 896, 1200],
    ["4:3", 4, 3, 1200, 896],
    ["4:5", 4, 5, 928, 1152],
    ["5:4", 5, 4, 1152, 928],
    ["9:16", 9, 16, 768, 1376],
    ["16:9", 16, 9, 1376, 768],
    ["21:9", 21, 9, 1584, 672],
  ] as const;
  const sourceRatio = width / height;
  const exact = supported.find(
    ([, x, y]) => Math.abs(sourceRatio / (x / y) - 1) <= 0.001,
  );
  if (exact)
    return {
      aspectRatio: exact[0],
      width,
      height,
      nativeWidth: exact[3],
      nativeHeight: exact[4],
      left: 0,
      top: 0,
    };
  const candidates = supported.map(
    ([aspectRatio, x, y, nativeWidth, nativeHeight]) => {
      const scale = Math.ceil(Math.max(width / x, height / y));
      return {
        aspectRatio,
        width: x * scale,
        height: y * scale,
        nativeWidth,
        nativeHeight,
      };
    },
  );
  const canvas = candidates.reduce((best, candidate) =>
    candidate.width * candidate.height < best.width * best.height
      ? candidate
      : best,
  );
  if (canvas.width * canvas.height > 40_000_000)
    throw new Error("MOCKUP_MODEL_INPUT_INVALID");
  return {
    ...canvas,
    left: Math.floor((canvas.width - width) / 2),
    top: Math.floor((canvas.height - height) / 2),
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function transportFailureCategory(
  error: unknown,
): MockupProviderTransportDiagnostic["failureCategory"] {
  let current = error;
  for (let depth = 0; depth < 4; depth += 1) {
    if (!current || typeof current !== "object") break;
    const record = current as { code?: unknown; cause?: unknown };
    const code =
      typeof record.code === "string" ? record.code.toUpperCase() : "";
    if (/^(EAI_AGAIN|EAI_NONAME|ENOTFOUND|ENODATA)$/.test(code)) return "DNS";
    if (/^(ERR_TLS|CERT_|UNABLE_TO_VERIFY|SELF_SIGNED)/.test(code))
      return "TLS";
    if (
      /^(ECONNRESET|EPIPE|UND_ERR_SOCKET|ERR_STREAM_PREMATURE_CLOSE)$/.test(
        code,
      )
    ) {
      return "SOCKET";
    }
    if (
      /^(ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|UND_ERR_CONNECT_TIMEOUT)$/.test(
        code,
      )
    ) {
      return "CONNECT";
    }
    current = record.cause;
  }
  return "UNKNOWN";
}
