import sharp from "sharp";
import {
  persistImageModelRequest,
  type ImageModelRequestRecord,
} from "./image-model-request-record";
import { validateCleanupMask, type CleanupPoint } from "./cleanup-processing";
import { recordLocalCleanupEvent } from "./cleanup-local-diagnostics";
import type {
  CleanupSessionWorkerDependencies,
  CleanupWorkerClaim,
} from "./cleanup-session-worker";

type ProviderDiagnosticContext = Readonly<{
  jobId: string;
  operation: CleanupWorkerClaim["operation"];
  sourceBytes?: number;
  requestBytes?: number;
  widthPixels?: number;
  heightPixels?: number;
}>;

export function createCleanupSessionProvider(
  input: Readonly<{
    environment: Readonly<Record<string, string | undefined>>;
    fetcher?: typeof fetch;
    wait?: (milliseconds: number) => Promise<void>;
    recordRequest?: (
      claim: CleanupWorkerClaim,
      request: ImageModelRequestRecord,
    ) => Promise<void>;
  }>,
): Pick<CleanupSessionWorkerDependencies, "detect" | "fill"> {
  const fetcher = input.fetcher ?? fetch;
  function configuration(claim: CleanupWorkerClaim, detect: boolean) {
    if (input.environment.CLEANUP_WORKER_ENABLED !== "1")
      throw failure("EXECUTOR_DISABLED");
    const profile = claim.profile;
    if (
      !["APPROVED", "PENDING_EVALUATION"].includes(profile.status) ||
      (profile.status === "APPROVED" &&
        (!profile.evaluatedAt ||
          !Number.isFinite(Date.parse(profile.evaluatedAt)))) ||
      (profile.status === "PENDING_EVALUATION" && profile.evaluatedAt !== null)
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
    if (
      profile.unitCostMicros !== null &&
      (!Number.isSafeInteger(profile.unitCostMicros) ||
        profile.unitCostMicros < 0)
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
      if (baseline && claim.correctionText?.trim()) {
        prompt += `\n\nUser's requested adjustment: ${claim.correctionText.trim()}\nIdentify the sign area described by this request in the current edited image. Keep the original system constraints and protected regions unchanged.`;
      }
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
            body: await recordedBody(
              claim,
              JSON.stringify({
                model: c.profile.modelId,
                input: parts,
                response_format: {
                  type: "text",
                  mime_type: "application/json",
                  schema: c.profile.outputSchema,
                },
                generation_config: {
                  thinking_level: "low",
                  max_output_tokens: maxOutputTokens,
                },
                store: false,
              }),
            ),
          },
          signal,
          true,
          { jobId: claim.jobId, operation: claim.operation },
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
              c.profile.unitCostMicros,
            ),
          },
        };
      });
    },
    async fill(source, mask, claim, originalReference) {
      const c = configuration(claim, false);
      if (
        source.length + (mask?.length ?? 0) + (originalReference?.length ?? 0) >
        c.maxInput
      )
        throw failure("LIMITS_INVALID");
      if (originalReference) {
        if (claim.operation !== "REFINE") throw failure("LIMITS_INVALID");
        await image(
          originalReference,
          c.maxInput,
          c.maxPixels,
          claim.baseline.widthPixels,
          claim.baseline.heightPixels,
          claim.baseline.mimeType,
        );
      }
      await image(
        source,
        c.maxInput,
        c.maxPixels,
        claim.source.widthPixels,
        claim.source.heightPixels,
      );
      if (mask)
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
      const correctionText = claim.correctionText?.trim();
      if (correctionText) {
        prompt += `\n\nUser's requested adjustment: ${correctionText}`;
      }
      return timed(c.timeout, async (signal) => {
        const requestBody = JSON.stringify({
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
                ...(mask
                  ? [
                      {
                        inlineData: {
                          mimeType: "image/png",
                          data: Buffer.from(mask).toString("base64"),
                        },
                      },
                    ]
                  : []),
                ...(originalReference
                  ? [
                      {
                        text: "ORIGINAL_PHOTO reference: use only its unchanged background color, material and lighting. Edit the first image; do not restore the removed sign from this reference.",
                      },
                      {
                        inlineData: {
                          mimeType: claim.baseline.mimeType,
                          data: Buffer.from(originalReference).toString(
                            "base64",
                          ),
                        },
                      },
                    ]
                  : []),
              ],
            },
          ],
          generationConfig: { responseModalities: ["IMAGE"] },
        });
        const body = await json(
          await request(
            c.endpoint,
            {
              method: "POST",
              headers: {
                "content-type": "application/json",
                "x-goog-api-key": c.key,
              },
              body: await recordedBody(claim, requestBody),
            },
            signal,
            true,
            {
              jobId: claim.jobId,
              operation: claim.operation,
              sourceBytes: source.byteLength,
              requestBytes: Buffer.byteLength(requestBody),
              widthPixels: claim.source.widthPixels,
              heightPixels: claim.source.heightPixels,
            },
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
              c.profile.unitCostMicros,
            ),
            outputBytes: bytes.length,
          },
        };
      });
    },
  };
  async function recordedBody(
    claim: CleanupWorkerClaim,
    body: string,
  ): Promise<string> {
    await persistImageModelRequest(
      {
        routeKey: claim.profile.routeKey,
        provider: "GOOGLE",
        modelId: claim.profile.modelId,
      },
      body,
      input.recordRequest
        ? (request) => input.recordRequest!(claim, request)
        : undefined,
    );
    return body;
  }
  async function request(
    endpoint: string,
    init: RequestInit,
    signal: AbortSignal,
    googleDetect = false,
    diagnosticContext?: ProviderDiagnosticContext,
  ) {
    let response: Response;
    try {
      response = await fetcher(endpoint, {
        ...init,
        signal,
        redirect: "error",
        cache: "no-store",
      });
    } catch (error) {
      const suffix = signal.aborted ? "TIMEOUT" : "REQUEST_FAILED";
      if (diagnosticContext)
        logProviderRequestError(
          diagnosticContext,
          safeProviderTransportCode(error),
          suffix,
        );
      throw failure(suffix);
    }
    if (response.redirected) throw failure("RESPONSE_INVALID");
    if (!response.ok) {
      // Read only bounded Google DETECT 400 bodies for fixed categories.
      // Never retain or include provider text, field paths, or descriptions.
      if (googleDetect && response.status === 400) {
        const diagnostic = await googleBadRequestCategory(response);
        if (
          diagnosticContext &&
          diagnostic.bodyShape !== "GOOGLE_FIELD_CLASSIFIED" &&
          diagnostic.bodyShape !== "GOOGLE_MESSAGE_CLASSIFIED"
        )
          logGoogleBadRequest(response, diagnosticContext, diagnostic);
        throw failure(diagnostic.errorCode);
      }
      const statusCodes: Readonly<Record<number, string>> = {
        400: "HTTP_BAD_REQUEST",
        401: "HTTP_UNAUTHORIZED",
        402: "HTTP_PAYMENT_REQUIRED",
        403: "HTTP_FORBIDDEN",
        404: "HTTP_NOT_FOUND",
        408: "HTTP_TIMEOUT",
        413: "HTTP_PAYLOAD_TOO_LARGE",
        415: "HTTP_MEDIA_TYPE_UNSUPPORTED",
        416: "HTTP_RANGE_INVALID",
        429: "HTTP_RATE_LIMITED",
        504: "HTTP_TIMEOUT",
      };
      const suffix =
        statusCodes[response.status] ??
        (response.status >= 500 && response.status <= 599
          ? "HTTP_SERVER_ERROR"
          : "HTTP_FAILED");
      if (diagnosticContext)
        logProviderHttpStatus(
          response,
          diagnosticContext,
          suffix,
          response.status === 402
            ? await googlePaymentCategory(response)
            : undefined,
        );
      throw failure(suffix);
    }
    return response;
  }
}

function logProviderRequestError(
  context: ProviderDiagnosticContext,
  transportCode: string,
  suffix: string,
): void {
  const fields = {
    ...context,
    provider: "GOOGLE",
    transportCode,
    errorCode: `CLEANUP_PROVIDER_${suffix}`,
  };
  try {
    console.warn("cleanup.provider.request_error", fields);
    recordLocalCleanupEvent("cleanup.provider.request_error", fields);
  } catch {
    // Provider diagnostics must never change the model request outcome.
  }
}

function safeProviderTransportCode(error: unknown): string {
  const allowed = new Set([
    "ABORT_ERR",
    "EAI_AGAIN",
    "ECONNREFUSED",
    "ECONNRESET",
    "EHOSTUNREACH",
    "ENETUNREACH",
    "ETIMEDOUT",
    "UND_ERR_BODY_TIMEOUT",
    "UND_ERR_CONNECT_TIMEOUT",
    "UND_ERR_HEADERS_TIMEOUT",
    "UND_ERR_SOCKET",
  ]);
  const readCode = (value: unknown): string | null => {
    if (!value || typeof value !== "object" || !("code" in value)) return null;
    const code = (value as { code?: unknown }).code;
    return typeof code === "string" && allowed.has(code) ? code : null;
  };
  if (readCode(error)) return readCode(error)!;
  if (error && typeof error === "object" && "cause" in error) {
    const causeCode = readCode((error as { cause?: unknown }).cause);
    if (causeCode) return causeCode;
  }
  return "UNKNOWN";
}

function logProviderHttpStatus(
  response: Response,
  context: ProviderDiagnosticContext,
  suffix: string,
  reason?: string,
): void {
  const fields = {
    ...context,
    provider: "GOOGLE",
    httpStatus: response.status,
    contentType: safeProviderContentType(response),
    errorCode: `CLEANUP_PROVIDER_${suffix}`,
    ...(reason ? { reason } : {}),
  };
  try {
    console.warn("cleanup.provider.http_error", fields);
    recordLocalCleanupEvent("cleanup.provider.http_error", fields);
  } catch {
    // Provider diagnostics must never change the model request outcome.
  }
}

async function googlePaymentCategory(response: Response): Promise<string> {
  try {
    const body = await json(response, 8192);
    const error = body.error;
    if (error && typeof error === "object" && !Array.isArray(error)) {
      const detail = error as Record<string, unknown>;
      if (
        detail.code === 402 &&
        detail.status === "RESOURCE_EXHAUSTED" &&
        typeof detail.message === "string" &&
        /prepayment credits are depleted/i.test(detail.message)
      )
        return "PREPAY_CREDITS_DEPLETED";
    }
  } catch {
    // Unknown and oversized bodies remain unclassified. Never log body text.
  }
  return "PAYMENT_REQUIRED_UNCLASSIFIED";
}

type GoogleBadRequestDiagnostic = Readonly<{
  errorCode: string;
  bodyShape:
    | "BODY_INVALID_JSON"
    | "BODY_TOO_LARGE"
    | "ERROR_OBJECT_MISSING"
    | "GOOGLE_ERROR_UNCLASSIFIED"
    | "GOOGLE_MESSAGE_CLASSIFIED"
    | "GOOGLE_FIELD_CLASSIFIED"
    | "GOOGLE_FIELD_UNCLASSIFIED";
  googleCode: number | null;
  googleStatus: string | null;
}>;

async function googleBadRequestCategory(
  response: Response,
): Promise<GoogleBadRequestDiagnostic> {
  const fallback = "HTTP_BAD_REQUEST";
  const result = (
    errorCode: string,
    bodyShape: GoogleBadRequestDiagnostic["bodyShape"],
    googleCode: number | null = null,
    googleStatus: string | null = null,
  ): GoogleBadRequestDiagnostic => ({
    errorCode,
    bodyShape,
    googleCode,
    googleStatus,
  });
  let body: Record<string, unknown>;
  try {
    body = await json(response, 8192);
  } catch (error) {
    return result(
      fallback,
      error instanceof Error &&
        error.message === "CLEANUP_PROVIDER_RESPONSE_TOO_LARGE"
        ? "BODY_TOO_LARGE"
        : "BODY_INVALID_JSON",
    );
  }
  const error = body.error;
  if (!error || typeof error !== "object" || Array.isArray(error))
    return result(fallback, "ERROR_OBJECT_MISSING");
  const detail = error as Record<string, unknown>;
  const googleCode = safeGoogleCode(detail.code);
  const googleStatus = safeGoogleStatus(detail.status);
  if (detail.code !== 400 || detail.status !== "INVALID_ARGUMENT")
    return result(
      fallback,
      "GOOGLE_ERROR_UNCLASSIFIED",
      googleCode,
      googleStatus,
    );
  const generic = "HTTP_BAD_REQUEST_INVALID_ARGUMENT";
  if (!Array.isArray(detail.details))
    return result(
      googleBadRequestMessage(detail.message) ?? generic,
      googleBadRequestMessage(detail.message)
        ? "GOOGLE_MESSAGE_CLASSIFIED"
        : "GOOGLE_ERROR_UNCLASSIFIED",
      googleCode,
      googleStatus,
    );
  if (detail.details.length > 8)
    return result(
      generic,
      "GOOGLE_FIELD_UNCLASSIFIED",
      googleCode,
      googleStatus,
    );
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
      if (!violation || typeof violation !== "object")
        return result(
          generic,
          "GOOGLE_FIELD_UNCLASSIFIED",
          googleCode,
          googleStatus,
        );
      const category = googleBadRequestField(violation.field);
      if (!category)
        return result(
          generic,
          "GOOGLE_FIELD_UNCLASSIFIED",
          googleCode,
          googleStatus,
        );
      categories.add(category);
    }
  }
  if (categories.size === 1)
    return result(
      [...categories][0],
      "GOOGLE_FIELD_CLASSIFIED",
      googleCode,
      googleStatus,
    );
  return result(generic, "GOOGLE_FIELD_UNCLASSIFIED", googleCode, googleStatus);
}

function safeGoogleCode(value: unknown): number | null {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 100 &&
    value <= 599
    ? value
    : null;
}

function safeGoogleStatus(value: unknown): string | null {
  const statuses = new Set([
    "INVALID_ARGUMENT",
    "FAILED_PRECONDITION",
    "PERMISSION_DENIED",
    "UNAUTHENTICATED",
    "NOT_FOUND",
    "RESOURCE_EXHAUSTED",
    "UNAVAILABLE",
    "DEADLINE_EXCEEDED",
    "INTERNAL",
    "UNKNOWN",
  ]);
  return typeof value === "string" && statuses.has(value) ? value : null;
}

function safeProviderContentType(response: Response): string {
  const mediaType = response.headers
    .get("content-type")
    ?.split(";", 1)[0]
    ?.trim()
    .toLowerCase();
  return [
    "application/json",
    "application/problem+json",
    "text/html",
    "text/plain",
  ].includes(mediaType ?? "")
    ? mediaType!
    : "other";
}

function logGoogleBadRequest(
  response: Response,
  context: Readonly<{
    jobId: string;
    operation: CleanupWorkerClaim["operation"];
  }>,
  diagnostic: GoogleBadRequestDiagnostic,
): void {
  const fields = {
    ...context,
    provider: "GOOGLE",
    httpStatus: response.status,
    contentType: safeProviderContentType(response),
    errorCode: `CLEANUP_PROVIDER_${diagnostic.errorCode}`,
    bodyShape: diagnostic.bodyShape,
    ...(diagnostic.googleCode === null
      ? {}
      : { googleCode: diagnostic.googleCode }),
    ...(diagnostic.googleStatus === null
      ? {}
      : { googleStatus: diagnostic.googleStatus }),
  };
  try {
    console.warn("cleanup.provider.http_error", fields);
    recordLocalCleanupEvent("cleanup.provider.http_error", fields);
  } catch {
    // Provider diagnostics must never change the model request outcome.
  }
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

function validPolygon(polygon: readonly CleanupPoint[]): boolean {
  try {
    validateCleanupMask({ remove: [polygon], keep: [] });
    return true;
  } catch {
    return false;
  }
}

function repairPolygon(
  polygon: readonly CleanupPoint[],
  allowReorder: boolean,
): CleanupPoint[] {
  const cleaned: CleanupPoint[] = [];
  for (const point of polygon) {
    const previous = cleaned.at(-1);
    if (!previous || previous.x !== point.x || previous.y !== point.y)
      cleaned.push(point);
  }
  if (
    cleaned.length > 1 &&
    cleaned[0].x === cleaned.at(-1)?.x &&
    cleaned[0].y === cleaned.at(-1)?.y
  )
    cleaned.pop();
  if (validPolygon(cleaned)) return cleaned;
  if (!allowReorder) throw failure("DETECTION_SHAPE_INVALID");
  const unique = Array.from(
    new Map(cleaned.map((point) => [`${point.x},${point.y}`, point])).values(),
  );
  const sum = unique.reduce(
    (sum, point) => ({ x: sum.x + point.x, y: sum.y + point.y }),
    { x: 0, y: 0 },
  );
  const center = {
    x: sum.x / (unique.length || 1),
    y: sum.y / (unique.length || 1),
  };
  const repaired = unique.sort(
    (left, right) =>
      Math.atan2(left.y - center.y, left.x - center.x) -
      Math.atan2(right.y - center.y, right.x - center.x),
  );
  if (!validPolygon(repaired)) throw failure("DETECTION_SHAPE_INVALID");
  return repaired;
}

function normalizeSegmentation(values: unknown[]): unknown[] {
  if (values.length > 16) throw failure("DETECTION_SHAPE_INVALID");
  const polygons = (
    value: unknown,
    required: boolean,
    allowReorder: boolean,
  ) => {
    if (
      !Array.isArray(value) ||
      value.length > 32 ||
      (required && !value.length)
    )
      throw failure("DETECTION_SHAPE_INVALID");
    return value.map((polygon: unknown) => {
      if (!Array.isArray(polygon) || polygon.length < 3 || polygon.length > 256)
        throw failure("DETECTION_SHAPE_INVALID");
      return repairPolygon(
        polygon.map((point: unknown) => {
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
        }),
        allowReorder,
      );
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
    const removeMask = polygons(candidate.removeMask, true, true);
    const keepMask = polygons(candidate.keepMask, false, false);
    if (removeMask.length + keepMask.length > 32)
      throw failure("DETECTION_SHAPE_INVALID");
    return {
      id: candidate.id,
      label: candidate.label,
      confidence: candidate.confidence,
      ambiguous: candidate.ambiguous,
      removeMask,
      keepMask,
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
  fallbackCostMicros: number | null,
): Record<string, number> {
  const fallbackCost: Record<string, number> =
    fallbackCostMicros === null
      ? {}
      : { estimatedCostMicros: fallbackCostMicros };
  if (!value || typeof value !== "object" || Array.isArray(value))
    return fallbackCost;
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
    return fallbackCost;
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
    ...(calculated === null || !Number.isSafeInteger(calculated)
      ? fallbackCost
      : { estimatedCostMicros: calculated }),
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
