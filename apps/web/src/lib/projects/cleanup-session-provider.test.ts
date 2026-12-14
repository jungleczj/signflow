import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

import { createCleanupSessionProvider } from "./cleanup-session-provider";
import type { CleanupWorkerClaim } from "./cleanup-session-worker";

const environment = {
  CLEANUP_WORKER_ENABLED: "1",
  GEMINI_API_KEY: "test-google-key",
};
const limits = {
  max_cost_micros: 50_000,
  max_input_bytes: 12 * 1024 * 1024,
  max_output_bytes: 12 * 1024 * 1024,
  max_pixels: 40_000_000,
  timeout_ms: 1000,
};
function claim(operation: "DETECT" | "GENERATE" | "REFINE" = "GENERATE"): Omit<
  CleanupWorkerClaim,
  "profile"
> & {
  profile: CleanupWorkerClaim["profile"];
} {
  const detect = operation === "DETECT";
  const asset = {
    contentHash: "a".repeat(64),
    storageObjectName: `1/project-assets/${"a".repeat(64)}`,
    mimeType: "image/png",
    widthPixels: 2,
    heightPixels: 2,
  };
  return {
    jobId: "8",
    sessionId: "7",
    organizationId: "1",
    projectId: "2",
    signId: "3",
    photoVersionId: "4",
    sessionRevision: 2,
    operation,
    source: asset,
    baseline: { ...asset, photoVersionId: "4" },
    removeMask: [],
    keepMask: [],
    inheritedRemoveMask: [],
    inheritedKeepMask: [],
    leaseToken: "00000000-0000-4000-8000-000000000008",
    correctionGoal: operation === "REFINE" ? "REPAIR_SEAM" : null,
    profile: {
      routeKey: `image.cleanup.${operation.toLowerCase()}`,
      provider: "GOOGLE",
      modelId: detect ? "registry-vision-model" : "gemini-nano-banana-2.1",
      purpose: detect
        ? "SIGN_COMPONENT_DETECTION"
        : operation === "REFINE"
          ? "SIGN_REMOVAL_REFINEMENT"
          : "SIGN_REMOVAL",
      status: "APPROVED",
      evaluatedAt: "2026-10-10T00:00:00.000Z",
      unitCostMicros: 30_000,
      promptTemplate:
        operation === "REFINE"
          ? "Registry-owned {{correctionGoal}} repair"
          : "Registry-owned prompt",
      requestLimits: detect
        ? {
            ...limits,
            endpoint:
              "https://generativelanguage.googleapis.com/v1beta/interactions",
            max_output_tokens: 257,
            temperature: 0.1,
          }
        : {
            ...limits,
            endpoint:
              "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent",
          },
      outputSchema: {
        type: "object",
        required: ["candidates"],
        properties: { candidates: { type: "array", maxItems: 16 } },
        additionalProperties: false,
      },
    },
  };
}
async function png(): Promise<Uint8Array> {
  return new Uint8Array(
    await sharp({
      create: { width: 2, height: 2, channels: 4, background: "white" },
    })
      .png()
      .toBuffer(),
  );
}
function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}
function google(text = '{"candidates":[]}'): Response {
  return interaction(text);
}
function googleImage(bytes: Uint8Array): Response {
  return json({
    candidates: [
      {
        finishReason: "STOP",
        content: {
          parts: [
            {
              inlineData: {
                mimeType: "image/png",
                data: Buffer.from(bytes).toString("base64"),
              },
            },
          ],
        },
      },
    ],
    usageMetadata: {
      promptTokenCount: 11,
      candidatesTokenCount: 7,
      totalTokenCount: 18,
    },
  });
}
function interaction(text = '{"candidates":[]}', usage?: unknown): Response {
  return json({
    status: "completed",
    steps: [{ type: "model_output", content: [{ type: "text", text }] }],
    usage: usage ?? {
      total_input_tokens: 11,
      total_output_tokens: 7,
      total_thought_tokens: 0,
      total_tokens: 18,
    },
  });
}
function harness(
  responses: readonly (Response | Error)[],
  overrides: Readonly<Record<string, string>> = {},
) {
  const requests: { url: string; init: RequestInit | undefined }[] = [],
    waits: number[] = [];
  const queue = [...responses];
  const fetcher: typeof fetch = async (url, init) => {
    requests.push({ url: String(url), init });
    const next = queue.shift();
    if (!next) throw new Error("test response missing");
    if (next instanceof Error) throw next;
    return next;
  };
  return {
    requests,
    waits,
    provider: createCleanupSessionProvider({
      environment: { ...environment, ...overrides },
      fetcher,
      wait: async (milliseconds) => {
        waits.push(milliseconds);
      },
    }),
  };
}

describe("Cleanup session provider protocol", () => {
  it("does not submit a paid Cleanup request if its final prompt could not be persisted", async () => {
    const fetcher = vi.fn(),
      source = await png();
    const provider = createCleanupSessionProvider({
      environment,
      fetcher,
      recordRequest: async () => {
        throw new Error("AI_PROMPT_WRITE_UNCONFIRMED");
      },
    });
    await expect(provider.fill(source, null, claim())).rejects.toThrow(
      "AI_PROMPT_WRITE_UNCONFIRMED",
    );
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("captures the final Cleanup Refine prompt including the user's edit before provider submission", async () => {
    const source = await png(),
      input = {
        ...claim("REFINE"),
        correctionText: "Remove the invented vertical seams.",
      };
    const records: import("./image-model-request-record").ImageModelRequestRecord[] =
      [];
    const provider = createCleanupSessionProvider({
      environment,
      recordRequest: async (actualClaim, record) => {
        expect(actualClaim).toBe(input);
        records.push(record);
      },
      fetcher: async (_url, init) => {
        expect(records).toHaveLength(1);
        expect(records[0].textParts.map((part) => part.text)).toEqual(
          JSON.parse(String(init?.body))
            .contents[0].parts.filter(
              (part: { text?: string }) => part.text !== undefined,
            )
            .map((part: { text: string }) => part.text),
        );
        return googleImage(source);
      },
    });
    await provider.fill(source, null, input);
    expect(records[0].promptText).toContain(
      "Registry-owned REPAIR_SEAM repair",
    );
    expect(records[0].promptText).toContain(
      "Remove the invented vertical seams.",
    );
    expect(JSON.stringify(records)).not.toContain(environment.GEMINI_API_KEY);
  });

  it("sends a stateless Interactions segmentation request and normalizes 0-1000 contours", async () => {
    const source = await png();
    const input = claim("DETECT");
    input.profile = {
      ...input.profile,
      requestLimits: {
        ...input.profile.requestLimits,
        endpoint:
          "https://generativelanguage.googleapis.com/v1beta/interactions",
      },
    };
    const candidate = {
      id: "sign-1",
      label: "current sign",
      confidence: 0.9,
      ambiguous: false,
      removeMask: [
        [
          { x: 100, y: 200 },
          { x: 900, y: 200 },
          { x: 900, y: 800 },
        ],
      ],
      keepMask: [],
    };
    const h = harness([
      interaction(JSON.stringify({ candidates: [candidate] })),
    ]);
    const result = (await h.provider.detect(source, input)) as {
      candidates: unknown[];
    };
    expect(result.candidates).toEqual([
      {
        ...candidate,
        removeMask: [
          [
            { x: 0.1, y: 0.2 },
            { x: 0.9, y: 0.2 },
            { x: 0.9, y: 0.8 },
          ],
        ],
      },
    ]);
    expect(h.requests).toHaveLength(1);
    expect(h.requests[0].url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/interactions",
    );
    expect(JSON.parse(String(h.requests[0].init?.body))).toEqual({
      model: input.profile.modelId,
      input: [
        { type: "text", text: input.profile.promptTemplate },
        {
          type: "image",
          data: Buffer.from(source).toString("base64"),
          mime_type: "image/png",
        },
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: input.profile.outputSchema,
      },
      generation_config: { thinking_level: "low", max_output_tokens: 257 },
      store: false,
    });
  });

  it("repairs a self-intersecting detection contour before the worker validates it", async () => {
    const source = await png();
    const input = claim("DETECT");
    input.profile = {
      ...input.profile,
      requestLimits: {
        ...input.profile.requestLimits,
        endpoint:
          "https://generativelanguage.googleapis.com/v1beta/interactions",
      },
    };
    const h = harness([
      interaction(
        JSON.stringify({
          candidates: [
            {
              id: "sign-1",
              label: "current sign",
              confidence: 0.9,
              ambiguous: false,
              removeMask: [
                [
                  { x: 100, y: 200 },
                  { x: 900, y: 800 },
                  { x: 900, y: 200 },
                  { x: 100, y: 800 },
                ],
              ],
              keepMask: [],
            },
          ],
        }),
      ),
    ]);

    const result = (await h.provider.detect(source, input)) as {
      candidates: Array<{ removeMask: unknown }>;
    };

    expect(result.candidates[0].removeMask).toEqual([
      [
        { x: 0.1, y: 0.2 },
        { x: 0.9, y: 0.2 },
        { x: 0.9, y: 0.8 },
        { x: 0.1, y: 0.8 },
      ],
    ]);
  });

  it("drops a repeated closing point without widening a concave remove contour", async () => {
    const source = await png();
    const input = claim("DETECT");
    input.profile = {
      ...input.profile,
      requestLimits: {
        ...input.profile.requestLimits,
        endpoint:
          "https://generativelanguage.googleapis.com/v1beta/interactions",
      },
    };
    const h = harness([
      interaction(
        JSON.stringify({
          candidates: [
            {
              id: "sign-1",
              label: "current sign",
              confidence: 0.9,
              ambiguous: false,
              removeMask: [
                [
                  { x: 100, y: 100 },
                  { x: 900, y: 100 },
                  { x: 900, y: 900 },
                  { x: 500, y: 500 },
                  { x: 100, y: 900 },
                  { x: 100, y: 100 },
                ],
              ],
              keepMask: [],
            },
          ],
        }),
      ),
    ]);

    const result = (await h.provider.detect(source, input)) as {
      candidates: Array<{ removeMask: unknown }>;
    };

    expect(result.candidates[0].removeMask).toEqual([
      [
        { x: 0.1, y: 0.1 },
        { x: 0.9, y: 0.1 },
        { x: 0.9, y: 0.9 },
        { x: 0.5, y: 0.5 },
        { x: 0.1, y: 0.9 },
      ],
    ]);
  });

  it("rejects more than 32 remove and keep polygons combined", async () => {
    const triangle = [
      { x: 100, y: 100 },
      { x: 200, y: 100 },
      { x: 100, y: 200 },
    ];
    const h = harness([
      interaction(
        JSON.stringify({
          candidates: [
            {
              id: "sign-1",
              label: "current sign",
              confidence: 0.9,
              ambiguous: false,
              removeMask: Array.from({ length: 17 }, () => triangle),
              keepMask: Array.from({ length: 16 }, () => triangle),
            },
          ],
        }),
      ),
    ]);

    await expect(
      h.provider.detect(await png(), claim("DETECT")),
    ).rejects.toThrow("CLEANUP_PROVIDER_DETECTION_SHAPE_INVALID");
  });
  it.each([
    [400, "CLEANUP_PROVIDER_HTTP_BAD_REQUEST"],
    [401, "CLEANUP_PROVIDER_HTTP_UNAUTHORIZED"],
    [402, "CLEANUP_PROVIDER_HTTP_PAYMENT_REQUIRED"],
    [403, "CLEANUP_PROVIDER_HTTP_FORBIDDEN"],
    [404, "CLEANUP_PROVIDER_HTTP_NOT_FOUND"],
    [408, "CLEANUP_PROVIDER_HTTP_TIMEOUT"],
    [413, "CLEANUP_PROVIDER_HTTP_PAYLOAD_TOO_LARGE"],
    [415, "CLEANUP_PROVIDER_HTTP_MEDIA_TYPE_UNSUPPORTED"],
    [416, "CLEANUP_PROVIDER_HTTP_RANGE_INVALID"],
    [429, "CLEANUP_PROVIDER_HTTP_RATE_LIMITED"],
    [500, "CLEANUP_PROVIDER_HTTP_SERVER_ERROR"],
    [503, "CLEANUP_PROVIDER_HTTP_SERVER_ERROR"],
    [504, "CLEANUP_PROVIDER_HTTP_TIMEOUT"],
    [422, "CLEANUP_PROVIDER_HTTP_FAILED"],
  ])(
    "classifies Google HTTP %s without exposing its error body",
    async (status, code) => {
      const response = json(
        {
          error: {
            message: "Authorization private-secret",
            prompt: "private-prompt",
          },
        },
        status as number,
      );
      const h = harness([response]);
      await expect(
        h.provider.detect(await png(), claim("DETECT")),
      ).rejects.toMatchObject({ message: code });
      expect(response.bodyUsed).toBe(status === 400 || status === 402);
      expect(h.requests).toHaveLength(1);
    },
  );
  it.each([
    [
      "Your prepayment credits are depleted. private-account",
      "PREPAY_CREDITS_DEPLETED",
    ],
    ["private-account private-prompt", "PAYMENT_REQUIRED_UNCLASSIFIED"],
  ])(
    "classifies a payment failure without retrying or retaining provider text",
    async (message, reason) => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      try {
        const h = harness([
          json(
            { error: { code: 402, status: "RESOURCE_EXHAUSTED", message } },
            402,
          ),
        ]);
        await expect(
          h.provider.fill(await png(), null, claim()),
        ).rejects.toThrow("CLEANUP_PROVIDER_HTTP_PAYMENT_REQUIRED");
        expect(h.requests).toHaveLength(1);
        expect(warn).toHaveBeenCalledWith(
          "cleanup.provider.http_error",
          expect.objectContaining({
            httpStatus: 402,
            reason,
            errorCode: "CLEANUP_PROVIDER_HTTP_PAYMENT_REQUIRED",
          }),
        );
        expect(JSON.stringify(warn.mock.calls)).not.toMatch(
          /private-account|private-prompt|test-google-key/,
        );
      } finally {
        warn.mockRestore();
      }
    },
  );
  it.each([
    [
      "response_format.mime_type",
      "CLEANUP_PROVIDER_HTTP_BAD_REQUEST_RESPONSE_FORMAT",
    ],
    [
      "response_format.schema.properties.candidates",
      "CLEANUP_PROVIDER_HTTP_BAD_REQUEST_OUTPUT_SCHEMA",
    ],
    [
      "generation_config.max_output_tokens",
      "CLEANUP_PROVIDER_HTTP_BAD_REQUEST_GENERATION_CONFIG",
    ],
    ["input[1].data", "CLEANUP_PROVIDER_HTTP_BAD_REQUEST_REQUEST_CONTENT"],
  ])(
    "classifies Google structured 400 field %s into a fixed category",
    async (field, code) => {
      const response = json(
        {
          error: {
            code: 400,
            status: "INVALID_ARGUMENT",
            message: "private-prompt private-key client@example.com",
            details: [
              {
                "@type": "type.googleapis.com/google.rpc.BadRequest",
                fieldViolations: [
                  { field, description: "private-image private-prompt" },
                ],
              },
            ],
          },
        },
        400,
      );
      const h = harness([response]);
      let caught: unknown;
      try {
        await h.provider.detect(await png(), claim("DETECT"));
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(Error);
      expect((caught as Error).message).toBe(code);
      expect(String(caught)).not.toMatch(/private-|client@example\.com/);
      expect(
        Object.getOwnPropertyNames(caught)
          .map((key) => String((caught as Record<string, unknown>)[key]))
          .join(" "),
      ).not.toMatch(/private-|client@example\.com/);
      expect(response.bodyUsed).toBe(true);
      expect(h.requests).toHaveLength(1);
    },
  );
  it("logs safe job-linked diagnostics for an unclassified Google detection 400", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const response = json(
      {
        error: {
          code: 400,
          status: "FAILED_PRECONDITION",
          message: "private-prompt private-key client@example.com",
        },
      },
      400,
    );
    const h = harness([response]);

    await expect(
      h.provider.detect(await png(), claim("DETECT")),
    ).rejects.toThrow("CLEANUP_PROVIDER_HTTP_BAD_REQUEST");

    expect(warn).toHaveBeenCalledWith("cleanup.provider.http_error", {
      jobId: "8",
      operation: "DETECT",
      provider: "GOOGLE",
      httpStatus: 400,
      contentType: "application/json",
      errorCode: "CLEANUP_PROVIDER_HTTP_BAD_REQUEST",
      bodyShape: "GOOGLE_ERROR_UNCLASSIFIED",
      googleCode: 400,
      googleStatus: "FAILED_PRECONDITION",
    });
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(
      /private-prompt|private-key|client@example\.com/,
    );
    warn.mockRestore();
  });

  it("uses only the fixed INVALID_ARGUMENT category for an unknown field", async () => {
    const response = json(
      {
        error: {
          code: 400,
          status: "INVALID_ARGUMENT",
          message: "response_format.mime_type private-key",
          details: [
            {
              "@type": "type.googleapis.com/google.rpc.BadRequest",
              fieldViolations: [
                { field: "private-user-data", description: "private-image" },
              ],
            },
          ],
        },
      },
      400,
    );
    const h = harness([response]);
    await expect(
      h.provider.detect(await png(), claim("DETECT")),
    ).rejects.toThrow("CLEANUP_PROVIDER_HTTP_BAD_REQUEST_INVALID_ARGUMENT");
    expect(h.requests).toHaveLength(1);
  });
  it.each([
    ["response_format.schema is invalid", "OUTPUT_SCHEMA"],
    ["Invalid value at response_format.mime_type", "RESPONSE_FORMAT"],
    ["Invalid generation_config.max_output_tokens", "GENERATION_CONFIG"],
    ["Invalid input[1].data", "REQUEST_CONTENT"],
  ])(
    "classifies a message-only Google 400 as %s without retaining its text",
    async (message, category) => {
      const response = json(
        {
          error: {
            code: 400,
            status: "INVALID_ARGUMENT",
            message: `${message}: private-prompt private-key client@example.com`,
          },
        },
        400,
      );
      const h = harness([response]);
      let caught: unknown;
      try {
        await h.provider.detect(await png(), claim("DETECT"));
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(Error);
      expect((caught as Error).message).toBe(
        `CLEANUP_PROVIDER_HTTP_BAD_REQUEST_${category}`,
      );
      expect(String(caught)).not.toMatch(/private-|client@example\.com/);
    },
  );
  it("uses the generic category when a 400 names both known and unknown fields", async () => {
    const response = json(
      {
        error: {
          code: 400,
          status: "INVALID_ARGUMENT",
          details: [
            {
              "@type": "type.googleapis.com/google.rpc.BadRequest",
              fieldViolations: [
                { field: "response_format.mime_type" },
                { field: "unknown.private-field" },
              ],
            },
          ],
        },
      },
      400,
    );
    const h = harness([response]);
    await expect(
      h.provider.detect(await png(), claim("DETECT")),
    ).rejects.toThrow("CLEANUP_PROVIDER_HTTP_BAD_REQUEST_INVALID_ARGUMENT");
    expect(h.requests).toHaveLength(1);
  });
  it("falls back to status for malformed or oversized Google 400 bodies", async () => {
    for (const response of [
      new Response("{private-prompt", { status: 400 }),
      new Response("x".repeat(8193), { status: 400 }),
    ]) {
      const h = harness([response]);
      await expect(
        h.provider.detect(await png(), claim("DETECT")),
      ).rejects.toThrow("CLEANUP_PROVIDER_HTTP_BAD_REQUEST");
      expect(h.requests).toHaveLength(1);
    }
  });
  it("calls a pending Registry model directly without an evaluation scope", async () => {
    const h = harness([google()], { CLEANUP_EVALUATION_ENABLED: "1" });
    const original = claim("DETECT");
    const input = {
      ...original,
      profile: {
        ...original.profile,
        status: "PENDING_EVALUATION",
        evaluatedAt: null,
      },
    };

    await expect(h.provider.detect(await png(), input)).resolves.toMatchObject({
      candidates: [],
    });
    expect(h.requests).toHaveLength(1);
  });
  it("sends Google inline image with registry model, prompt, schema and limits", async () => {
    const h = harness([google()]),
      source = await png(),
      input = claim("DETECT");
    await expect(h.provider.detect(source, input)).resolves.toEqual({
      candidates: [],
      usage: {
        requests: 1,
        estimatedCostMicros: 30_000,
        inputTokens: 11,
        outputTokens: 7,
        thinkingTokens: 0,
        totalTokens: 18,
      },
    });
    expect(h.requests).toHaveLength(1);
    expect(h.requests[0].url).toBe(input.profile.requestLimits.endpoint);
    expect(h.requests[0].url).not.toContain("test-google-key");
    expect(new Headers(h.requests[0].init?.headers).get("x-goog-api-key")).toBe(
      "test-google-key",
    );
    expect(h.requests[0].init).toMatchObject({
      method: "POST",
      redirect: "error",
      cache: "no-store",
    });
    expect(JSON.parse(String(h.requests[0].init?.body))).toEqual({
      model: input.profile.modelId,
      input: [
        { type: "text", text: "Registry-owned prompt" },
        {
          type: "image",
          mime_type: "image/png",
          data: Buffer.from(source).toString("base64"),
        },
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: input.profile.outputSchema,
      },
      generation_config: { thinking_level: "low", max_output_tokens: 257 },
      store: false,
    });
  });
  it("prices Gemini detection from input, visible output, and thinking tokens", async () => {
    const base = claim("DETECT");
    const input = {
      ...base,
      profile: {
        ...base.profile,
        modelId: "gemini-3.8-flash",
        unitCostMicros: 900_000,
        requestLimits: {
          ...base.profile.requestLimits,
          endpoint:
            "https://generativelanguage.googleapis.com/v1beta/interactions",
          max_cost_micros: 900_000,
          input_price_micros_per_million: 750_000,
          output_price_micros_per_million: 3_750_000,
        },
      },
    };
    const response = interaction('{"candidates":[]}', {
      total_input_tokens: 2_000,
      total_output_tokens: 500,
      total_thought_tokens: 1_000,
      total_tokens: 3_500,
    });
    const h = harness([response]);
    await expect(h.provider.detect(await png(), input)).resolves.toMatchObject({
      usage: {
        estimatedCostMicros: 7_125,
        inputTokens: 2_000,
        outputTokens: 500,
        thinkingTokens: 1_000,
        totalTokens: 3_500,
      },
    });
  });
  it.each(["missing", "malformed"])(
    "reserves full Gemini route cost when usage metadata is %s",
    async (variant) => {
      const base = claim("DETECT");
      const input = {
        ...base,
        profile: {
          ...base.profile,
          modelId: "gemini-3.8-flash",
          unitCostMicros: 900_000,
          requestLimits: {
            ...base.profile.requestLimits,
            endpoint:
              "https://generativelanguage.googleapis.com/v1beta/interactions",
            max_cost_micros: 900_000,
            input_price_micros_per_million: 750_000,
            output_price_micros_per_million: 3_750_000,
          },
        },
      };
      const h = harness([
        interaction(
          '{"candidates":[]}',
          variant === "malformed" ? { total_input_tokens: -1 } : {},
        ),
      ]);
      await expect(
        h.provider.detect(await png(), input),
      ).resolves.toMatchObject({
        usage: { estimatedCostMicros: 900_000 },
      });
    },
  );
  it("adapts Gemini 3.8 detection to its supported JSON schema and sampling fields", async () => {
    const h = harness([google()]);
    const original = claim("DETECT");
    const schema = {
      type: "object",
      required: ["candidates"],
      properties: {
        candidates: {
          type: "array",
          maxItems: 16,
          items: {
            type: "object",
            required: ["id"],
            properties: { id: { type: "string", maxLength: 80 } },
          },
        },
      },
    };
    const input = {
      ...original,
      profile: {
        ...original.profile,
        modelId: "gemini-3.8-flash",
        requestLimits: {
          ...original.profile.requestLimits,
          endpoint:
            "https://generativelanguage.googleapis.com/v1beta/interactions",
        },
        outputSchema: schema,
      },
    };
    await h.provider.detect(await png(), input);
    const body = JSON.parse(String(h.requests[0].init?.body));
    expect(body.generation_config).toEqual({
      thinking_level: "low",
      max_output_tokens: 257,
    });
    expect(body.response_format.schema).toEqual(schema);
    expect(schema.properties.candidates.items.properties.id.maxLength).toBe(80);
  });
  it("uses both real images and a registry-owned goal for automatic repair detection", async () => {
    const source = await png();
    const base = claim("DETECT");
    const input = {
      ...base,
      correctionGoal: "REPAIR_SEAM",
      correctionText: "Remove the red sign, including its shadow",
      profile: {
        ...base.profile,
        promptTemplate:
          "Detect {{correctionGoal}} in first image using second baseline",
      },
    };
    const h = harness([google()]);
    await h.provider.detect(source, input, source);
    const body = JSON.parse(String(h.requests[0].init?.body));
    expect(body.input).toHaveLength(3);
    expect(body.input[0].text).toContain("REPAIR_SEAM");
    expect(body.input[0].text).toContain(
      "Remove the red sign, including its shadow",
    );
  });

  it("sends only the current image to Gemini so the image model identifies and removes the sign", async () => {
    const source = await png();
    const h = harness([googleImage(source)]);
    await expect(h.provider.fill(source, null, claim())).resolves.toEqual({
      bytes: source,
      usage: expect.objectContaining({
        requests: 1,
        estimatedCostMicros: 30_000,
        outputBytes: source.length,
      }),
    });
    expect(h.requests).toHaveLength(1);
    expect(h.requests[0].url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent",
    );
    expect(new Headers(h.requests[0].init?.headers).get("x-goog-api-key")).toBe(
      "test-google-key",
    );
    const body = JSON.parse(String(h.requests[0].init?.body));
    expect(body.contents[0].parts).toEqual([
      { text: "Registry-owned prompt" },
      {
        inlineData: {
          mimeType: "image/png",
          data: Buffer.from(source).toString("base64"),
        },
      },
    ]);
    expect(body.generationConfig.responseModalities).toEqual(["IMAGE"]);
    expect(body.systemInstruction).toBeUndefined();
  });

  it("accepts the model metadata-supported v1beta image edit route", async () => {
    const source = await png();
    const input = claim();
    input.profile = {
      ...input.profile,
      requestLimits: {
        ...input.profile.requestLimits,
        endpoint:
          "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent",
      },
    };
    const h = harness([googleImage(source)]);
    await expect(h.provider.fill(source, source, input)).resolves.toMatchObject(
      {
        bytes: source,
      },
    );
    expect(h.requests).toHaveLength(1);
  });

  it("interpolates only the safe correction enum into the registry refinement prompt", async () => {
    const source = await png();
    const h = harness([googleImage(source)]);
    await h.provider.fill(source, source, claim("REFINE"));
    const body = JSON.parse(String(h.requests[0].init?.body));
    expect(body.contents[0].parts[0].text).toBe(
      "Registry-owned REPAIR_SEAM repair",
    );
  });

  it.each([false, true])(
    "sends the user's refinement text and current image (legacy mask %s)",
    async (masked) => {
      const source = await png();
      const h = harness([googleImage(source)]);
      const input = {
        ...claim("REFINE"),
        correctionText: "Remove the remaining bottom shadow",
      };

      await h.provider.fill(source, masked ? source : null, input);

      const body = JSON.parse(String(h.requests[0].init?.body));
      expect(body.contents[0].parts[0].text).toContain(
        "Registry-owned REPAIR_SEAM repair",
      );
      expect(body.contents[0].parts[0].text).toContain(
        "Remove the remaining bottom shadow",
      );
      expect(body.contents[0].parts[1].inlineData.data).toBe(
        Buffer.from(source).toString("base64"),
      );
      expect(body.contents[0].parts).toHaveLength(masked ? 3 : 2);
      expect(h.requests).toHaveLength(1);
    },
  );

  it("uses the latest image as edit canvas and the original only as color reference in the same request", async () => {
    const current = await png();
    const original = new Uint8Array(
      await sharp({
        create: { width: 2, height: 2, channels: 4, background: "#4a5461" },
      })
        .png()
        .toBuffer(),
    );
    const h = harness([googleImage(current)]);
    await expect(
      h.provider.fill(current, null, claim("REFINE"), original),
    ).resolves.toMatchObject({ bytes: current });
    expect(h.requests).toHaveLength(1);
    const parts = JSON.parse(String(h.requests[0].init?.body)).contents[0]
      .parts;
    expect(parts[1].inlineData.data).toBe(
      Buffer.from(current).toString("base64"),
    );
    expect(parts[2].text).toContain("ORIGINAL_PHOTO reference");
    expect(parts[2].text).toContain("do not restore the removed sign");
    expect(parts[3].inlineData.data).toBe(
      Buffer.from(original).toString("base64"),
    );
  });

  it("counts both reference images toward the input budget before a request", async () => {
    const source = await png();
    const input = claim("REFINE");
    input.profile = {
      ...input.profile,
      requestLimits: {
        ...input.profile.requestLimits,
        max_input_bytes: source.length + 1,
      },
    };
    const h = harness([]);
    await expect(h.provider.fill(source, null, input, source)).rejects.toThrow(
      "CLEANUP_PROVIDER_LIMITS_INVALID",
    );
    expect(h.requests).toHaveLength(0);
  });

  it("does not require price or spend-cap metadata to call Gemini", async () => {
    const source = await png();
    const input = claim();
    input.profile = {
      ...input.profile,
      unitCostMicros: null,
      requestLimits: Object.fromEntries(
        Object.entries(input.profile.requestLimits).filter(
          ([key]) => key !== "max_cost_micros",
        ),
      ),
    };
    const h = harness([googleImage(source)]);

    await expect(h.provider.fill(source, source, input)).resolves.toMatchObject(
      {
        bytes: expect.any(Uint8Array),
      },
    );

    expect(h.requests).toHaveLength(1);
  });

  it.each(["flag", "key", "limits", "purpose", "provider"])(
    "does not submit Gemini fill when %s authorization/configuration is missing",
    async (variant) => {
      const source = await png();
      const input = claim();
      let env: Record<string, string> = {};
      if (variant === "flag") env = { CLEANUP_WORKER_ENABLED: "0" };
      if (variant === "key") env = { GEMINI_API_KEY: "" };
      if (variant === "limits")
        input.profile = { ...input.profile, requestLimits: {} };
      if (variant === "purpose")
        input.profile = { ...input.profile, purpose: "OTHER_TASK" };
      if (variant === "provider")
        input.profile = { ...input.profile, provider: "BLACK_FOREST_LABS" };
      const h = harness([], env);
      const codes: Record<string, string> = {
        flag: "CLEANUP_PROVIDER_EXECUTOR_DISABLED",
        key: "CLEANUP_PROVIDER_CREDENTIAL_MISSING",
        limits: "CLEANUP_PROVIDER_LIMITS_INVALID",
        purpose: "CLEANUP_PROVIDER_ROUTE_INVALID",
        provider: "CLEANUP_PROVIDER_ROUTE_INVALID",
      };
      await expect(h.provider.fill(source, source, input)).rejects.toThrow(
        codes[variant],
      );
      expect(h.requests).toHaveLength(0);
    },
  );

  it.each([
    "https://api.evilgoogle.com/v1beta/models/gemini-nano-banana-2.1:generateContent",
    "http://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent",
    "https://generativelanguage.googleapis.com:444/v1beta/models/gemini-nano-banana-2.1:generateContent",
    "https://user:secret@generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent",
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent?key=bad",
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent#fragment",
    "https://generativelanguage.googleapis.com/v1/models/gemini-nano-banana-2.1:generateContent",
  ])("rejects an unsafe Gemini fill endpoint %s", async (endpoint) => {
    const source = await png();
    const input = claim();
    const h = harness([]);
    input.profile = {
      ...input.profile,
      requestLimits: { ...input.profile.requestLimits, endpoint },
    };
    await expect(h.provider.fill(source, source, input)).rejects.toThrow(
      "CLEANUP_PROVIDER_ENDPOINT_INVALID",
    );
    expect(h.requests).toHaveLength(0);
  });

  it("classifies a Gemini fill HTTP failure without resubmitting", async () => {
    const source = await png();
    const response = json({ error: "private-error" }, 429);
    const h = harness([response]);
    await expect(h.provider.fill(source, source, claim())).rejects.toThrow(
      "CLEANUP_PROVIDER_HTTP_RATE_LIMITED",
    );
    expect(response.bodyUsed).toBe(false);
    expect(h.requests).toHaveLength(1);
    expect(h.requests[0].init?.method).toBe("POST");
  });

  it("logs a safe job-linked status for an unmapped Gemini fill HTTP failure", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const source = await png();
    const response = json(
      { error: "private-prompt private-key client@example.com" },
      422,
    );
    const h = harness([response]);

    await expect(h.provider.fill(source, null, claim())).rejects.toThrow(
      "CLEANUP_PROVIDER_HTTP_FAILED",
    );

    expect(warn).toHaveBeenCalledWith("cleanup.provider.http_error", {
      jobId: "8",
      operation: "GENERATE",
      sourceBytes: source.byteLength,
      requestBytes: expect.any(Number),
      widthPixels: 2,
      heightPixels: 2,
      provider: "GOOGLE",
      httpStatus: 422,
      contentType: "application/json",
      errorCode: "CLEANUP_PROVIDER_HTTP_FAILED",
    });
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(
      /private-prompt|private-key|client@example\.com/,
    );
    warn.mockRestore();
  });

  it("does not retry an uncertain Gemini fill failure or echo private data", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const source = await png();
    const transport = new TypeError("Authorization Bearer private-key");
    Object.defineProperty(transport, "cause", {
      value: { code: "UND_ERR_CONNECT_TIMEOUT" },
    });
    const h = harness([transport]);
    await expect(h.provider.fill(source, source, claim())).rejects.toThrow(
      "CLEANUP_PROVIDER_REQUEST_FAILED",
    );
    expect(h.requests).toHaveLength(1);
    expect(warn).toHaveBeenCalledWith("cleanup.provider.request_error", {
      jobId: "8",
      operation: "GENERATE",
      sourceBytes: source.byteLength,
      requestBytes: expect.any(Number),
      widthPixels: 2,
      heightPixels: 2,
      provider: "GOOGLE",
      transportCode: "UND_ERR_CONNECT_TIMEOUT",
      errorCode: "CLEANUP_PROVIDER_REQUEST_FAILED",
    });
    expect(JSON.stringify(warn.mock.calls)).not.toContain("private-key");
    warn.mockRestore();
  });

  it("rejects a redirected Gemini fill response", async () => {
    const source = await png();
    const response = googleImage(source);
    Object.defineProperty(response, "redirected", { value: true });
    const h = harness([response]);
    await expect(h.provider.fill(source, source, claim())).rejects.toThrow(
      "CLEANUP_PROVIDER_RESPONSE_INVALID",
    );
  });

  it("rejects missing, duplicate, malformed and over-budget inline images", async () => {
    const source = await png();
    const base = Buffer.from(source).toString("base64");
    const imagePart = { inlineData: { mimeType: "image/png", data: base } };
    const variants = [
      [{ text: "no image" }],
      [imagePart, imagePart],
      [{ inlineData: { mimeType: "image/png", data: "not-base64" } }],
      [{ inlineData: { mimeType: "image/gif", data: base } }],
      [
        {
          inlineData: {
            mimeType: "image/png",
            data: Buffer.from("invalid").toString("base64"),
          },
        },
      ],
    ];
    for (const parts of variants) {
      const h = harness([
        json({
          candidates: [
            {
              finishReason: "STOP",
              content: { parts },
            },
          ],
        }),
      ]);
      await expect(h.provider.fill(source, source, claim())).rejects.toThrow(
        "CLEANUP_PROVIDER_OUTPUT_INVALID",
      );
    }
    const input = claim();
    input.profile = {
      ...input.profile,
      requestLimits: {
        ...input.profile.requestLimits,
        max_output_bytes: source.length - 1,
      },
    };
    const h = harness([googleImage(source)]);
    await expect(h.provider.fill(source, source, input)).rejects.toThrow(
      "CLEANUP_PROVIDER_OUTPUT_INVALID",
    );
  });

  it("bounds the Gemini JSON response before parsing an inline image", async () => {
    const source = await png();
    const input = claim();
    input.profile = {
      ...input.profile,
      requestLimits: { ...input.profile.requestLimits, max_output_bytes: 256 },
    };
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(60_000));
        controller.enqueue(new Uint8Array(60_000));
      },
      cancel() {
        cancelled = true;
      },
    });
    const h = harness([new Response(stream)]);
    await expect(h.provider.fill(source, source, input)).rejects.toThrow(
      "CLEANUP_PROVIDER_RESPONSE_TOO_LARGE",
    );
    expect(cancelled).toBe(true);
  });

  it("resizes a same-ratio Gemini frame to the source dimensions before compositing", async () => {
    const source = await png();
    const four = new Uint8Array(
      await sharp({
        create: { width: 4, height: 4, channels: 4, background: "white" },
      })
        .png()
        .toBuffer(),
    );
    const h = harness([googleImage(four)]);
    const result = (await h.provider.fill(source, source, claim())) as {
      bytes: Uint8Array;
    };
    expect(await sharp(result.bytes).metadata()).toMatchObject({
      format: "png",
      width: 2,
      height: 2,
    });
    expect(h.requests).toHaveLength(1);
  });

  it("bounds even an injected fetch that ignores AbortSignal", async () => {
    const source = await png(),
      input = claim("DETECT");
    input.profile = {
      ...input.profile,
      requestLimits: { ...input.profile.requestLimits, timeout_ms: 5 },
    };
    let requests = 0;
    const fetcher: typeof fetch = async () => {
      requests += 1;
      return new Promise<Response>(() => {});
    };
    const provider = createCleanupSessionProvider({ environment, fetcher });
    await expect(provider.detect(source, input)).rejects.toThrow(
      "CLEANUP_PROVIDER_TIMEOUT",
    );
    expect(requests).toBe(1);
  });

  it("allows a Registry-configured 180-second detection request", async () => {
    const input = claim("DETECT");
    input.profile = {
      ...input.profile,
      requestLimits: { ...input.profile.requestLimits, timeout_ms: 180_000 },
    };
    const h = harness([google()]);
    await expect(h.provider.detect(await png(), input)).resolves.toMatchObject({
      candidates: [],
    });
    expect(h.requests).toHaveLength(1);
  });

  it.each([
    ["DETECT", 180_001],
    ["GENERATE", 180_000],
    ["REFINE", 180_000],
  ] as const)(
    "rejects %s timeout %i ms beyond its route ceiling before calling Google",
    async (operation, timeout) => {
      const input = claim(operation);
      input.profile = {
        ...input.profile,
        requestLimits: { ...input.profile.requestLimits, timeout_ms: timeout },
      };
      const h = harness([
        operation === "DETECT" ? google() : googleImage(await png()),
      ]);
      const source = await png();
      await expect(
        operation === "DETECT"
          ? h.provider.detect(source, input)
          : h.provider.fill(source, source, input),
      ).rejects.toThrow("CLEANUP_PROVIDER_LIMITS_INVALID");
      expect(h.requests).toHaveLength(0);
    },
  );

  it.each([
    ["invalid-json", "CLEANUP_PROVIDER_DETECTION_JSON_INVALID"],
    ["blocked", "CLEANUP_PROVIDER_DETECTION_FINISH_INVALID"],
    ["truncated", "CLEANUP_PROVIDER_DETECTION_FINISH_INVALID"],
    ["no-candidates", "CLEANUP_PROVIDER_DETECTION_CANDIDATES_INVALID"],
    ["non-stop", "CLEANUP_PROVIDER_DETECTION_FINISH_INVALID"],
    ["no-parts", "CLEANUP_PROVIDER_DETECTION_PARTS_INVALID"],
    ["wrong-shape", "CLEANUP_PROVIDER_DETECTION_SHAPE_INVALID"],
  ])("rejects invalid Google result %s", async (variant, code) => {
    const source = await png();
    let response = google();
    if (variant === "invalid-json")
      response = google("private malformed response");
    if (variant === "blocked")
      response = json({ status: "failed", error: "private-content" });
    if (variant === "truncated")
      response = json({ status: "incomplete", steps: [] });
    if (variant === "no-candidates")
      response = json({ status: "completed", steps: [] });
    if (variant === "non-stop")
      response = json({ status: "requires_action", steps: [] });
    if (variant === "no-parts")
      response = json({
        status: "completed",
        steps: [{ type: "model_output", content: [] }],
      });
    if (variant === "wrong-shape") response = google('{"signs":[]}');
    const h = harness([response]);
    await expect(h.provider.detect(source, claim("DETECT"))).rejects.toThrow(
      code,
    );
    expect(h.requests).toHaveLength(1);
  });

  it("rejects a list without the schema envelope", async () => {
    const h = harness([google("[]")]);
    await expect(
      h.provider.detect(await png(), claim("DETECT")),
    ).rejects.toThrow("CLEANUP_PROVIDER_DETECTION_SHAPE_INVALID");
  });
  it.each([-1, 1001, 0.5, "500"])(
    "rejects out-of-range or noninteger segmentation coordinates %s",
    async (x) => {
      const h = harness([
        interaction(
          JSON.stringify({
            candidates: [
              {
                id: "one",
                label: "sign",
                confidence: 0.9,
                ambiguous: false,
                removeMask: [
                  [
                    { x, y: 200 },
                    { x: 400, y: 200 },
                    { x: 400, y: 400 },
                  ],
                ],
                keepMask: [],
              },
            ],
          }),
        ),
      ]);
      await expect(
        h.provider.detect(await png(), claim("DETECT")),
      ).rejects.toThrow("CLEANUP_PROVIDER_DETECTION_SHAPE_INVALID");
    },
  );
});
