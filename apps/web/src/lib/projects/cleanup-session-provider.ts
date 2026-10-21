import sharp from "sharp";
import {
  cleanupEvaluationScope,
  cleanupPendingProfileAllowed,
  cleanupEvaluationApplies,
} from "./cleanup-evaluation";
import type {
  CleanupSessionWorkerDependencies,
  CleanupWorkerClaim,
} from "./cleanup-session-worker";

export function createCleanupSessionProvider(
  input: Readonly<{
    environment: Readonly<Record<string, string | undefined>>;
    fetcher?: typeof fetch;
    wait?: (milliseconds: number) => Promise<void>;
  }>,
): Pick<CleanupSessionWorkerDependencies, "detect" | "fill"> {
  const fetcher = input.fetcher ?? fetch;
  function configuration(claim: CleanupWorkerClaim, detect: boolean) {
    if (input.environment.CLEANUP_WORKER_ENABLED !== "1")
      throw failure("EXECUTOR_DISABLED");
    const profile = claim.profile;
    const evaluation = cleanupEvaluationScope(input.environment);
    if (
      input.environment.CLEANUP_EVALUATION_ENABLED === "1" &&
      (!evaluation ||
        claim.createdAt === undefined ||
        !cleanupEvaluationApplies(evaluation, claim, claim.createdAt))
    )
      throw failure("EVALUATION_SCOPE_DENIED");
    if (
      (profile.status !== "APPROVED" || !profile.evaluatedAt) &&
      !cleanupPendingProfileAllowed(
        profile,
        claim,
        cleanupEvaluationScope(input.environment),
      )
    )
      throw failure("MODEL_NOT_APPROVED");
    if (
      detect
        ? claim.operation !== "DETECT" ||
          profile.provider !== "GOOGLE" ||
          profile.routeKey !== "image.cleanup.detect" ||
          profile.purpose !== "SIGN_COMPONENT_DETECTION"
        : claim.operation === "DETECT" ||
          profile.provider !== "GOOGLE" ||
          profile.routeKey !==
            `image.cleanup.${claim.operation.toLowerCase()}` ||
          profile.purpose !==
            (claim.operation === "REFINE"
              ? "SIGN_REMOVAL_REFINEMENT"
              : "SIGN_REMOVAL")
    )
      throw failure("ROUTE_INVALID");
    const key = input.environment.GEMINI_API_KEY;
    if (!key) throw failure("CREDENTIAL_MISSING");
    const limits = profile.requestLimits;
    const maxCost = numeric(limits.max_cost_micros, 0, 1_000_000_000, true);
    if (
      typeof profile.unitCostMicros !== "number" ||
      !Number.isSafeInteger(profile.unitCostMicros) ||
      profile.unitCostMicros < 0 ||
      profile.unitCostMicros > maxCost
    )
      throw failure("LIMITS_INVALID");
    const maxInput = numeric(limits.max_input_bytes, 1, 12 * 1024 * 1024, true),
      maxOutput = numeric(limits.max_output_bytes, 1, 12 * 1024 * 1024, true),
      maxPixels = numeric(limits.max_pixels, 1, 40_000_000, true),
      timeout = numeric(limits.timeout_ms, 1, detect ? 180_000 : 60_000, true);
    if (!profile.promptTemplate || profile.promptTemplate.length > 10000)
      throw failure("LIMITS_INVALID");
    const endpoint = url(limits.endpoint, "ENDPOINT_INVALID");
    if (
      endpoint.search ||
      endpoint.hash ||
      endpoint.hostname !== "generativelanguage.googleapis.com" ||
      endpoint.pathname !==
        (detect
          ? "/v1beta/interactions"
          : `/v1beta/models/${profile.modelId}:generateContent`) ||
      !/^[a-zA-Z0-9._-]+$/.test(profile.modelId)
    )
      throw failure("ENDPOINT_INVALID");
    return {
      key,
      profile,
      limits,
      maxInput,
      maxOutput,
      maxPixels,
      timeout,
      endpoint: endpoint.href,
    };
  }
  return {
    async detect(source, claim, baseline) {
      const c = configuration(claim, true);
      const maxOutputTokens = numeric(
        c.limits.max_output_tokens,
        1,
        65536,
        true,
      );
      await image(
        source,
        c.maxInput,
        c.maxPixels,
        claim.source.widthPixels,
        claim.source.heightPixels,
      );
      if (!c.profile.outputSchema || typeof c.profile.outputSchema !== "object")
        throw failure("LIMITS_INVALID");
      let prompt = c.profile.promptTemplate;
      if (baseline) {
        if (
          !["REMOVE_RESIDUAL", "REPAIR_TEXTURE", "REPAIR_SEAM"].includes(
            claim.correctionGoal ?? "",
          ) ||
          !prompt.includes("{{correctionGoal}}") ||
          source.byteLength + baseline.byteLength > c.maxInput
        )
          throw failure("LIMITS_INVALID");
        await image(
          baseline,
          c.maxInput,
          c.maxPixels,
          claim.baseline.widthPixels,
          claim.baseline.heightPixels,
        );
      }
      prompt = prompt.replaceAll(
        "{{correctionGoal}}",
        baseline ? claim.correctionGoal! : "INITIAL_SIGN_REMOVAL",
      );
      const schemaText = JSON.stringify(c.profile.outputSchema);
      if (!schemaText || schemaText.length > 10_000)
        throw failure("LIMITS_INVALID");
      const parts = [
        { type: "text", text: prompt },
        {
          type: "image",
          mime_type: claim.source.mimeType,
          data: Buffer.from(source).toString("base64"),
        },
        ...(baseline
          ? [
              {
                type: "image",
                mime_type: claim.baseline.mimeType,
                data: Buffer.from(baseline).toString("base64"),
              },
            ]
          : []),
      ];
      return timed(c.timeout, async (signal) => {
        const response = await request(
          c.endpoint,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-goog-api-key": c.key,
            },
            body: JSON.stringify({
              model: c.profile.modelId,
              input: parts,
              response_format: {
                type: "text",
                mime_type: "application/json",
                schema: c.profile.outputSchema,
              },
              generation_config: {
                thinking_level: "minimal",
                max_output_tokens: maxOutputTokens,
              },
              store: false,
            }),
          },
          signal,
          true,
        );
        const body = await json(response, Math.min(c.maxOutput, 1024 * 1024));
        if (body.status !== "completed")
          throw failure("DETECTION_FINISH_INVALID");
        const modelSteps = Array.isArray(body.steps)
          ? body.steps.filter((step) => step?.type === "model_output")
          : [];
        if (modelSteps.length !== 1)
          throw failure("DETECTION_CANDIDATES_INVALID");
        const resultParts = modelSteps[0].content;
        if (
          !Array.isArray(resultParts) ||
          resultParts.length !== 1 ||
          resultParts[0]?.type !== "text" ||
          typeof resultParts[0].text !== "string"
        )
          throw failure("DETECTION_PARTS_INVALID");
        let parsed: unknown;
        try {
          parsed = JSON.parse(resultParts[0].text);
        } catch {
          throw failure("DETECTION_JSON_INVALID");
        }
        const candidateValues =
          parsed && typeof parsed === "object" && !Array.isArray(parsed)
            ? (parsed as { candidates?: unknown }).candidates
            : null;
        if (!Array.isArray(candidateValues))
          throw failure("DETECTION_SHAPE_INVALID");
        return {
          candidates: normalizeSegmentation(candidateValues),
          usage: {
            requests: 1,
            ...googleUsage(
              interactionUsage(body.usage),
              c.limits,
              c.profile.unitCostMicros!,
            ),
          },
        };
      });
    },
    async fill(source, mask, claim) {
      const c = configuration(claim, false);
      if (source.length + mask.length > c.maxInput)
        throw failure("LIMITS_INVALID");
      await image(
        source,
        c.maxInput,
        c.maxPixels,
        claim.source.widthPixels,
        claim.source.heightPixels,
      );
      await image(
        mask,
        c.maxInput,
        c.maxPixels,
        claim.source.widthPixels,
        claim.source.heightPixels,
        "image/png",
      );
      let prompt = c.profile.promptTemplate;
      if (claim.operation === "REFINE") {
        if (
          !prompt.includes("{{correctionGoal}}") ||
          !["REMOVE_RESIDUAL", "REPAIR_TEXTURE", "REPAIR_SEAM"].includes(
            claim.correctionGoal ?? "",
          )
        )
          throw failure("LIMITS_INVALID");
        prompt = prompt.replaceAll("{{correctionGoal}}", claim.correctionGoal!);
      }
      return timed(c.timeout, async (signal) => {
        const body = await json(
          await request(
            c.endpoint,
            {
              method: "POST",
              headers: {
                "content-type": "application/json",
                "x-goog-api-key": c.key,
              },
              body: JSON.stringify({
                contents: [
                  {
                    role: "user",
                    parts: [
                      { text: prompt },
                      {
                        inlineData: {
                          mimeType: claim.source.mimeType,
                          data: Buffer.from(source).toString("base64"),
                        },
                      },
                      {
                        inlineData: {
                          mimeType: "image/png",
                          data: Buffer.from(mask).toString("base64"),
                        },
                      },
                    ],
                  },
                ],
                generationConfig: { responseModalities: ["IMAGE"] },
              }),
            },
            signal,
            true,
          ),
          Math.ceil((c.maxOutput * 4) / 3) + 65536,
        );
        const candidates = body.candidates as
          | {
              finishReason?: unknown;
              content?: {
                parts?: {
                  inlineData?: { mimeType?: unknown; data?: unknown };
                }[];
              };
            }[]
          | undefined;
        if (
          !Array.isArray(candidates) ||
          candidates.length !== 1 ||
          candidates[0].finishReason !== "STOP" ||
          body.promptFeedback
        )
          throw failure("OUTPUT_INVALID");
        const parts = candidates[0].content?.parts;
        if (!Array.isArray(parts)) throw failure("OUTPUT_INVALID");
        const images = parts
          .map((part) => part.inlineData)
          .filter((part) => part !== undefined);
        if (images.length !== 1) throw failure("OUTPUT_INVALID");
        const output = images[0];
        if (
          !output ||
          typeof output.data !== "string" ||
          !["image/png", "image/jpeg", "image/webp"].includes(
            String(output.mimeType),
          ) ||
          !output.data.length ||
          output.data.length % 4 !== 0 ||
          output.data.length > Math.ceil(c.maxOutput / 3) * 4 ||
          !/^[A-Za-z0-9+/]+={0,2}$/.test(output.data)
        )
          throw failure("OUTPUT_INVALID");
        const generated = Buffer.from(output.data, "base64");
        if (!generated.length || generated.length > c.maxOutput)
          throw failure("OUTPUT_INVALID");
        let bytes: Uint8Array;
        try {
          const frame = sharp(generated, {
            limitInputPixels: c.maxPixels,
            failOn: "error",
          });
          const metadata = await frame.metadata();
          const formats: Record<string, string> = {
            "image/png": "png",
            "image/jpeg": "jpeg",
            "image/webp": "webp",
          };
          if (
            metadata.format !== formats[String(output.mimeType)] ||
            (metadata.pages ?? 1) !== 1 ||
            !metadata.width ||
            !metadata.height ||
            Math.abs(
              metadata.width / metadata.height -
                claim.source.widthPixels / claim.source.heightPixels,
            ) > 0.02
          )
            throw new Error();
          bytes =
            metadata.format === "png" &&
            metadata.width === claim.source.widthPixels &&
            metadata.height === claim.source.heightPixels
              ? new Uint8Array(generated)
              : new Uint8Array(
                  await frame
                    .resize(
                      claim.source.widthPixels,
                      claim.source.heightPixels,
                      { fit: "fill" },
                    )
                    .png()
                    .toBuffer(),
                );
        } catch {
          throw failure("OUTPUT_INVALID");
        }
        await image(
          bytes,
          c.maxOutput,
          c.maxPixels,
          claim.source.widthPixels,
          claim.source.heightPixels,
          "image/png",
        );
        return {
          bytes,
          usage: {
            requests: 1,
            ...googleUsage(
              body.usageMetadata,
              c.limits,
              c.profile.unitCostMicros!,
            ),
            outputBytes: bytes.length,
          },
        };
      });
    },
  };
  async function request(
    endpoint: string,
    init: RequestInit,
    signal: AbortSignal,
    googleDetect = false,
  ) {
    let response: Response;
    try {
      response = await fetcher(endpoint, {
        ...init,
        signal,
        redirect: "error",
        cache: "no-store",
      });
    } catch {
      throw failure(signal.aborted ? "TIMEOUT" : "REQUEST_FAILED");
    }
    if (response.redirected) throw failure("RESPONSE_INVALID");
    if (!response.ok) {
      // Read only bounded Google DETECT 400 bodies for fixed categories.
      // Never retain or include provider text, field paths, or descriptions.
      if (googleDetect && response.status === 400)
        throw failure(await googleBadRequestCategory(response));
      const statusCodes: Readonly<Record<number, string>> = {
        400: "HTTP_BAD_REQUEST",
        401: "HTTP_UNAUTHORIZED",
        403: "HTTP_FORBIDDEN",
        404: "HTTP_NOT_FOUND",
        408: "HTTP_TIMEOUT",
        429: "HTTP_RATE_LIMITED",
        504: "HTTP_TIMEOUT",
      };
      const suffix =
        statusCodes[response.status] ??
        (response.status >= 500 && response.status <= 599
          ? "HTTP_SERVER_ERROR"
          : "HTTP_FAILED");
      throw failure(suffix);
    }
    return response;
  }
}

async function googleBadRequestCategory(response: Response): Promise<string> {
  const fallback = "HTTP_BAD_REQUEST";
  let body: Record<string, unknown>;
  try {
    body = await json(response, 8192);
  } catch {
    return fallback;
  }
  const error = body.error;
  if (!error || typeof error !== "object" || Array.isArray(error))
    return fallback;
  const detail = error as Record<string, unknown>;
  if (detail.code !== 400 || detail.status !== "INVALID_ARGUMENT")
    return fallback;
  const generic = "HTTP_BAD_REQUEST_INVALID_ARGUMENT";
  if (!Array.isArray(detail.details))
    return googleBadRequestMessage(detail.message) ?? generic;
  if (detail.details.length > 8) return generic;
  const categories = new Set<string>();
  for (const item of detail.details) {
    if (
      !item ||
      typeof item !== "object" ||
      item["@type"] !== "type.googleapis.com/google.rpc.BadRequest" ||
      !Array.isArray(item.fieldViolations) ||
      item.fieldViolations.length > 16
    )
      continue;
    for (const violation of item.fieldViolations) {
      if (!violation || typeof violation !== "object") return generic;
      const category = googleBadRequestField(violation.field);
      if (!category) return generic;
      categories.add(category);
    }
  }
  return categories.size === 1 ? [...categories][0] : generic;
}

function googleBadRequestMessage(message: unknown): string | null {
  if (typeof message !== "string" || message.length > 4096) return null;
  const normalized = message.replaceAll("_", "").toLowerCase();
  if (
    normalized.includes("responseformat.schema") ||
    normalized.includes("responseformat.text.schema")
  )
    return "HTTP_BAD_REQUEST_OUTPUT_SCHEMA";
  if (normalized.includes("responseformat"))
    return "HTTP_BAD_REQUEST_RESPONSE_FORMAT";
  if (normalized.includes("generationconfig"))
    return "HTTP_BAD_REQUEST_GENERATION_CONFIG";
  if (
    normalized.includes("input[") ||
    normalized.includes("contents") ||
    normalized.includes("systeminstruction")
  )
    return "HTTP_BAD_REQUEST_REQUEST_CONTENT";
  return null;
}

function googleBadRequestField(field: unknown): string | null {
  if (typeof field !== "string" || field.length > 256) return null;
  const within = (prefix: string) =>
    field === prefix ||
    field.startsWith(`${prefix}.`) ||
    field.startsWith(`${prefix}[`);
  if (
    within("response_format.schema") ||
    within("generationConfig.responseFormat.text.schema") ||
    within("generation_config.response_format.text.schema")
  )
    return "HTTP_BAD_REQUEST_OUTPUT_SCHEMA";
  if (
    within("response_format") ||
    within("generationConfig.responseFormat") ||
    within("generation_config.response_format")
  )
    return "HTTP_BAD_REQUEST_RESPONSE_FORMAT";
  if (within("generationConfig") || within("generation_config"))
    return "HTTP_BAD_REQUEST_GENERATION_CONFIG";
  if (
    within("input") ||
    within("contents") ||
    within("systemInstruction") ||
    within("system_instruction")
  )
    return "HTTP_BAD_REQUEST_REQUEST_CONTENT";
  return null;
}

function failure(suffix: string) {
  return new Error(`CLEANUP_PROVIDER_${suffix}`);
}
function interactionUsage(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const usage = value as Record<string, unknown>;
  return {
    promptTokenCount: usage.total_input_tokens,
    candidatesTokenCount: usage.total_output_tokens,
    thoughtsTokenCount: usage.total_thought_tokens,
    totalTokenCount: usage.total_tokens,
  };
}
function normalizeSegmentation(values: unknown[]): unknown[] {
  if (values.length > 16) throw failure("DETECTION_SHAPE_INVALID");
  const polygons = (value: unknown, required: boolean) => {
    if (
      !Array.isArray(value) ||
      value.length > 32 ||
      (required && !value.length)
    )
      throw failure("DETECTION_SHAPE_INVALID");
    return value.map((polygon: unknown) => {
      if (!Array.isArray(polygon) || polygon.length < 3 || polygon.length > 256)
        throw failure("DETECTION_SHAPE_INVALID");
      return polygon.map((point: unknown) => {
        if (
          !point ||
          typeof point !== "object" ||
          Array.isArray(point) ||
          Object.keys(point).sort().join(",") !== "x,y"
        )
          throw failure("DETECTION_SHAPE_INVALID");
        const { x, y } = point as { x: unknown; y: unknown };
        if (
          ![x, y].every(
            (coordinate) =>
              typeof coordinate === "number" &&
              Number.isInteger(coordinate) &&
              coordinate >= 0 &&
              coordinate <= 1000,
          )
        )
          throw failure("DETECTION_SHAPE_INVALID");
        return { x: (x as number) / 1000, y: (y as number) / 1000 };
      });
    });
  };
  return values.map((value) => {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value) ||
      Object.keys(value).sort().join(",") !==
        "ambiguous,confidence,id,keepMask,label,removeMask"
    )
      throw failure("DETECTION_SHAPE_INVALID");
    const candidate = value as Record<string, unknown>;
    if (
      typeof candidate.id !== "string" ||
      !/^[a-zA-Z0-9_.-]{1,80}$/.test(candidate.id) ||
      typeof candidate.label !== "string" ||
      !candidate.label.length ||
      candidate.label.length > 200 ||
      typeof candidate.confidence !== "number" ||
      !Number.isFinite(candidate.confidence) ||
      candidate.confidence < 0 ||
      candidate.confidence > 1 ||
      typeof candidate.ambiguous !== "boolean"
    )
      throw failure("DETECTION_SHAPE_INVALID");
    return {
      id: candidate.id,
      label: candidate.label,
      confidence: candidate.confidence,
      ambiguous: candidate.ambiguous,
      removeMask: polygons(candidate.removeMask, true),
      keepMask: polygons(candidate.keepMask, false),
    };
  });
}
function numeric(value: unknown, min: number, max: number, integer: boolean) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < min ||
    value > max ||
    (integer && !Number.isSafeInteger(value))
  )
    throw failure("LIMITS_INVALID");
  return value;
}
function googleUsage(
  value: unknown,
  limits: Readonly<Record<string, unknown>>,
  upperBoundMicros: number,
): Record<string, number> {
  const upperBound = { estimatedCostMicros: upperBoundMicros };
  if (!value || typeof value !== "object" || Array.isArray(value))
    return upperBound;
  const usage = value as Record<string, unknown>;
  const input = safeToken(usage.promptTokenCount);
  const visible = safeToken(usage.candidatesTokenCount);
  const thinking =
    usage.thoughtsTokenCount === undefined
      ? 0
      : safeToken(usage.thoughtsTokenCount);
  const total = safeToken(usage.totalTokenCount);
  if (
    input === null ||
    visible === null ||
    thinking === null ||
    total === null ||
    total < input + visible + thinking
  )
    return upperBound;
  const inputPrice = safeToken(limits.input_price_micros_per_million);
  const outputPrice = safeToken(limits.output_price_micros_per_million);
  const billedOutput = Math.max(visible + thinking, total - input);
  const calculated =
    inputPrice === null || outputPrice === null
      ? null
      : Math.ceil(
          (input * inputPrice + billedOutput * outputPrice) / 1_000_000,
        );
  return {
    estimatedCostMicros:
      calculated === null || !Number.isSafeInteger(calculated)
        ? upperBoundMicros
        : Math.min(calculated, upperBoundMicros),
    inputTokens: input,
    outputTokens: visible,
    ...(usage.thoughtsTokenCount === undefined
      ? {}
      : { thinkingTokens: thinking }),
    totalTokens: total,
  };
}
function safeToken(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}
function url(value: unknown, code: string) {
  try {
    if (typeof value !== "string" || value.length > 4096) throw new Error();
    const parsed = new URL(value);
    if (
      parsed.protocol !== "https:" ||
      parsed.username ||
      parsed.password ||
      parsed.port
    )
      throw new Error();
    return parsed;
  } catch {
    throw failure(code);
  }
}
async function bounded(response: Response, maximum: number) {
  const declared = response.headers.get("content-length");
  if (declared && (Number(declared) > maximum || !/^\d+$/.test(declared)))
    throw failure("RESPONSE_TOO_LARGE");
  if (!response.body) throw failure("RESPONSE_INVALID");
  const reader = response.body.getReader(),
    parts: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maximum) {
        await reader.cancel();
        throw failure("RESPONSE_TOO_LARGE");
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}
async function json(
  response: Response,
  maximum: number,
): Promise<Record<string, unknown>> {
  try {
    const value = JSON.parse(
      new TextDecoder().decode(await bounded(response, maximum)),
    );
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new Error();
    return value;
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "CLEANUP_PROVIDER_RESPONSE_TOO_LARGE"
    )
      throw error;
    throw failure("RESPONSE_INVALID");
  }
}
async function image(
  bytes: Uint8Array,
  maximum: number,
  pixels: number,
  width: number,
  height: number,
  mime?: string,
) {
  if (bytes.length > maximum || !bytes.length) throw failure("OUTPUT_INVALID");
  try {
    const metadata = await sharp(bytes, {
      limitInputPixels: pixels,
      failOn: "error",
    }).metadata();
    if (
      (metadata.pages ?? 1) !== 1 ||
      metadata.width !== width ||
      metadata.height !== height ||
      (mime === "image/png" && metadata.format !== "png")
    )
      throw new Error();
  } catch {
    throw failure("OUTPUT_INVALID");
  }
}
async function timed<T>(
  milliseconds: number,
  action: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      action(controller.signal),
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(failure("TIMEOUT"));
        }, milliseconds);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
    controller.abort();
  }
}
