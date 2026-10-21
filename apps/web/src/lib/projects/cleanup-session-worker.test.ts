import { createHash } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { createCleanupSessionProvider } from "./cleanup-session-provider";

import {
  executeCleanupSessionJob,
  type CleanupSessionWorkerDependencies,
  type CleanupWorkerResult,
} from "./cleanup-session-worker";

const firstPixel = [
  [
    { x: 0, y: 0 },
    { x: 0.5, y: 0 },
    { x: 0.5, y: 0.5 },
    { x: 0, y: 0.5 },
  ],
];
const secondPixel = [
  [
    { x: 0.5, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 0.5 },
    { x: 0.5, y: 0.5 },
  ],
];
const sourcePixels = [
  10, 20, 30, 255, 40, 50, 60, 170, 70, 80, 90, 0, 100, 110, 120, 255,
];
const candidatePixels = [
  200, 201, 202, 83, 203, 204, 205, 255, 206, 207, 208, 255, 209, 210, 211, 255,
];

function hash(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}
async function png(
  pixels: readonly number[],
  width = 2,
  height = 2,
): Promise<Uint8Array> {
  return new Uint8Array(
    await sharp(Buffer.from(pixels), { raw: { width, height, channels: 4 } })
      .png()
      .toBuffer(),
  );
}

async function harness() {
  const source = await png(sourcePixels);
  const candidate = await png(candidatePixels);
  const sourceHash = hash(source);
  const sourceAsset = {
    contentHash: sourceHash,
    storageObjectName: `1/project-assets/${sourceHash}`,
    mimeType: "image/png",
    widthPixels: 2,
    heightPixels: 2,
  };
  const claim = {
    jobId: "8",
    sessionId: "7",
    organizationId: "1",
    projectId: "2",
    signId: "3",
    photoVersionId: "4",
    operation: "GENERATE",
    sessionRevision: 2,
    source: sourceAsset,
    baseline: { ...sourceAsset, photoVersionId: "4" },
    removeMask: firstPixel,
    keepMask: [],
    inheritedRemoveMask: [] as Array<Array<{ x: number; y: number }>>,
    inheritedKeepMask: [],
    correctionGoal: null,
    leaseToken: "00000000-0000-4000-8000-000000000008",
    profile: {
      routeKey: "image.cleanup.generate",
      provider: "APPROVED_VENDOR",
      modelId: "evaluated-model",
      purpose: "SIGN_REMOVAL",
      status: "APPROVED",
      evaluatedAt: "2026-10-10T00:00:00.000Z",
      unitCostMicros: 0,
      promptTemplate: "Registry-owned prompt",
      requestLimits: {},
      outputSchema: {},
    },
  };
  const completed: CleanupWorkerResult[] = [];
  const stored: Uint8Array[] = [];
  let fillCalls = 0,
    detectCalls = 0,
    completionCalls = 0;
  let responseStatus: string | null = null;
  let detection: unknown = {
    candidates: [
      {
        id: "target-1",
        label: "Current sign",
        confidence: 0.8,
        ambiguous: true,
        removeMask: firstPixel,
        keepMask: [],
      },
    ],
    usage: { requests: 1 },
  };
  const blobs = new Map([[sourceAsset.storageObjectName, source]]);
  const dependencies: CleanupSessionWorkerDependencies = {
    claim: async () => claim,
    loadBlob: async (name) => {
      const bytes = blobs.get(name);
      if (!bytes) throw new Error("private storage secret");
      return bytes;
    },
    detect: async () => {
      detectCalls += 1;
      return detection;
    },
    fill: async () => {
      fillCalls += 1;
      return { bytes: candidate, usage: { requests: 1 } };
    },
    storeBlob: async (bytes, contentHash, ownedClaim) => {
      stored.push(bytes);
      return {
        storageObjectName: `${ownedClaim.organizationId}/project-assets/${contentHash}`,
      };
    },
    complete: async (jobId, _lease, result) => {
      completionCalls += 1;
      completed.push(result);
      return {
        jobId,
        status: responseStatus ?? result.status,
        cleanupVersionId:
          (responseStatus ?? result.status) === "SUCCEEDED" ? "9" : null,
        replayed: false,
      };
    },
    hash,
  };
  return {
    source,
    candidate,
    claim,
    completed,
    stored,
    blobs,
    dependencies,
    counters: () => ({ fillCalls, detectCalls, completionCalls }),
    setDetection: (value: unknown) => {
      detection = value;
    },
    setResponseStatus: (value: string) => {
      responseStatus = value;
    },
  };
}

describe("Cleanup session worker", () => {
  it.each([
    "CLEANUP_PROVIDER_HTTP_BAD_REQUEST",
    "CLEANUP_PROVIDER_HTTP_BAD_REQUEST_INVALID_ARGUMENT",
    "CLEANUP_PROVIDER_HTTP_BAD_REQUEST_RESPONSE_FORMAT",
    "CLEANUP_PROVIDER_HTTP_BAD_REQUEST_OUTPUT_SCHEMA",
    "CLEANUP_PROVIDER_HTTP_BAD_REQUEST_GENERATION_CONFIG",
    "CLEANUP_PROVIDER_HTTP_BAD_REQUEST_REQUEST_CONTENT",
    "CLEANUP_PROVIDER_HTTP_UNAUTHORIZED",
    "CLEANUP_PROVIDER_HTTP_FORBIDDEN",
    "CLEANUP_PROVIDER_HTTP_NOT_FOUND",
    "CLEANUP_PROVIDER_HTTP_TIMEOUT",
    "CLEANUP_PROVIDER_HTTP_RATE_LIMITED",
    "CLEANUP_PROVIDER_HTTP_SERVER_ERROR",
    "CLEANUP_PROVIDER_HTTP_FAILED",
    "CLEANUP_PROVIDER_TIMEOUT",
    "CLEANUP_PROVIDER_REQUEST_FAILED",
    "CLEANUP_PROVIDER_RESPONSE_INVALID",
    "CLEANUP_PROVIDER_DETECTION_INVALID",
    "CLEANUP_PROVIDER_DETECTION_JSON_INVALID",
    "CLEANUP_PROVIDER_DETECTION_PROMPT_BLOCKED",
    "CLEANUP_PROVIDER_DETECTION_MAX_TOKENS",
    "CLEANUP_PROVIDER_RESPONSE_TOO_LARGE",
    "CLEANUP_PROVIDER_GENERATION_REJECTED",
    "CLEANUP_PROVIDER_POLL_EXHAUSTED",
  ])(
    "retains the known provider failure %s without retrying or storing output",
    async (code) => {
      const h = await harness();
      let submissions = 0;
      h.dependencies.fill = async () => {
        submissions += 1;
        throw new Error(code);
      };
      await executeCleanupSessionJob("8", h.dependencies);
      expect(h.completed).toEqual([{ status: "FAILED", errorCode: code }]);
      expect(submissions).toBe(1);
      expect(h.stored).toHaveLength(0);
    },
  );
  it.each([
    new Error("CLEANUP_PROVIDER_SECRET"),
    new Error("CLEANUP_PROVIDER_HTTP_BAD_REQUEST_PRIVATE_PROMPT"),
    new Error("CLEANUP_PROVIDER_TIMEOUT Authorization private-secret"),
    "CLEANUP_PROVIDER_TIMEOUT",
    { message: "CLEANUP_PROVIDER_TIMEOUT" },
  ])(
    "rejects prefix-matching or untrusted provider errors %#",
    async (error) => {
      const h = await harness();
      h.dependencies.fill = async () => {
        throw error;
      };
      await executeCleanupSessionJob("8", h.dependencies);
      expect(h.completed).toEqual([
        { status: "FAILED", errorCode: "CLEANUP_PROVIDER_FAILED" },
      ]);
      expect(h.stored).toHaveLength(0);
    },
  );
  it("does not misclassify a storage error that mimics an allowlisted provider code", async () => {
    const h = await harness();
    h.dependencies.loadBlob = async () => {
      throw new Error("CLEANUP_PROVIDER_TIMEOUT");
    };
    await executeCleanupSessionJob("8", h.dependencies);
    expect(h.completed).toEqual([
      { status: "FAILED", errorCode: "CLEANUP_ASSET_LOAD_FAILED" },
    ]);
  });
  it.each([
    ["DETECT", "http", "CLEANUP_PROVIDER_HTTP_BAD_REQUEST"],
    ["GENERATE", "http", "CLEANUP_PROVIDER_HTTP_FORBIDDEN"],
    ["DETECT", "timeout", "CLEANUP_PROVIDER_TIMEOUT"],
    ["DETECT", "detection", "CLEANUP_PROVIDER_DETECTION_FINISH_INVALID"],
  ] as const)(
    "persists real provider %s/%s diagnostics through worker completion",
    async (operation, scenario, code) => {
      const h = await harness();
      h.claim.operation = operation;
      Object.assign(h.claim.profile, {
        routeKey: `image.cleanup.${operation.toLowerCase()}`,
        provider: "GOOGLE",
        modelId: "registry-model",
        purpose:
          operation === "DETECT" ? "SIGN_COMPONENT_DETECTION" : "SIGN_REMOVAL",
        requestLimits: {
          endpoint:
            operation === "DETECT"
              ? "https://generativelanguage.googleapis.com/v1beta/interactions"
              : "https://generativelanguage.googleapis.com/v1beta/models/registry-model:generateContent",
          max_cost_micros: 50_000,
          max_input_bytes: 12 * 1024 * 1024,
          max_output_bytes: 12 * 1024 * 1024,
          max_pixels: 40_000_000,
          timeout_ms: scenario === "timeout" ? 5 : 1000,
          max_output_tokens: 257,
          temperature: 0.1,
        },
      });
      let requests = 0;
      const provider = createCleanupSessionProvider({
        environment: {
          CLEANUP_WORKER_ENABLED: "1",
          GEMINI_API_KEY: "fixture-key",
        },
        fetcher: async () => {
          requests += 1;
          if (scenario === "timeout") return new Promise<Response>(() => {});
          if (scenario === "detection")
            return Response.json({
              status: "incomplete",
              steps: [
                {
                  type: "model_output",
                  content: [{ type: "text", text: "private-model-response" }],
                },
              ],
            });
          return Response.json(
            {
              error: {
                message: "Authorization private-secret",
                prompt: "private-prompt",
              },
            },
            { status: operation === "DETECT" ? 400 : 403 },
          );
        },
      });
      await executeCleanupSessionJob("8", { ...h.dependencies, ...provider });
      expect(h.completed).toEqual([{ status: "FAILED", errorCode: code }]);
      expect(requests).toBe(1);
      expect(h.stored).toHaveLength(0);
      expect(JSON.stringify(h.completed)).not.toMatch(/private|fixture-key/);
    },
  );
  it("executes a pending no-expiry profile after 24 hours with a future Registry price review", async () => {
    const h = await harness();
    const scope = {
      organizationId: "1",
      actorUserId: "00000000-0000-4000-8000-000000000001",
      startsAt: new Date(Date.now() - 72 * 3600000).toISOString(),
      expiresAt: null,
    };
    h.dependencies.claim = async () => ({
      ...h.claim,
      actorUserId: scope.actorUserId,
      createdAt: new Date().toISOString(),
      profile: {
        ...h.claim.profile,
        status: "PENDING_EVALUATION",
        evaluatedAt: null,
        requestLimits: {
          evaluation: {
            ...scope,
            mode: "BUDGET_BOUNDED",
            priceReviewAt: new Date(
              Date.now() + 30 * 24 * 3600000,
            ).toISOString(),
            maxRequests: 5,
          },
        },
      },
    });
    const result = await executeCleanupSessionJob("8", {
      ...h.dependencies,
      evaluationScope: scope,
    });
    expect(result?.status).toBe("SUCCEEDED");
    expect(h.completed[0]).toMatchObject({
      modelSnapshot: { evaluatedAt: null },
    });
    expect(h.counters().fillCalls).toBe(1);
  });
  it("executes pending only in a matching evaluator scope and retains null evaluatedAt", async () => {
    const h = await harness();
    const scope = {
      organizationId: "1",
      actorUserId: "00000000-0000-4000-8000-000000000001",
      startsAt: new Date(Date.now() - 1000).toISOString(),
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    };
    h.claim.profile.status = "PENDING_EVALUATION";
    h.dependencies.claim = async () => ({
      ...h.claim,
      actorUserId: scope.actorUserId,
      createdAt: new Date().toISOString(),
      profile: {
        ...h.claim.profile,
        evaluatedAt: null,
        requestLimits: { evaluation: scope },
      },
    });
    const result = await executeCleanupSessionJob("8", {
      ...h.dependencies,
      evaluationScope: scope,
    });
    expect(result?.status).toBe("SUCCEEDED");
    expect(h.completed[0]).toMatchObject({
      modelSnapshot: { evaluatedAt: null },
    });
    expect(h.counters().fillCalls).toBe(1);
  });
  it("blocks historical and foreign actor pending claims before any provider call", async () => {
    for (const historical of [false, true]) {
      const h = await harness();
      const scope = {
        organizationId: "1",
        actorUserId: "00000000-0000-4000-8000-000000000001",
        startsAt: new Date(Date.now() - 1000).toISOString(),
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      };
      h.dependencies.claim = async () => ({
        ...h.claim,
        actorUserId: historical
          ? scope.actorUserId
          : "00000000-0000-4000-8000-000000000002",
        createdAt: new Date(
          Date.now() - (historical ? 100000 : 0),
        ).toISOString(),
        profile: {
          ...h.claim.profile,
          status: "PENDING_EVALUATION",
          evaluatedAt: null,
          requestLimits: { evaluation: scope },
        },
      });
      const result = await executeCleanupSessionJob("8", {
        ...h.dependencies,
        evaluationScope: scope,
      });
      expect(result?.status).toBe("REJECTED");
      expect(h.counters().fillCalls).toBe(0);
    }
  });
  it("an evaluation worker also refuses approved jobs belonging to other actors", async () => {
    const h = await harness();
    const scope = {
      organizationId: "1",
      actorUserId: "00000000-0000-4000-8000-000000000001",
      startsAt: new Date(Date.now() - 1000).toISOString(),
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    };
    h.dependencies.claim = async () => ({
      ...h.claim,
      actorUserId: "00000000-0000-4000-8000-000000000002",
      createdAt: new Date().toISOString(),
    });
    const result = await executeCleanupSessionJob("8", {
      ...h.dependencies,
      evaluationScope: scope,
    });
    expect(result?.status).toBe("REJECTED");
    expect(h.counters().fillCalls).toBe(0);
  });
  it("automatically detects repair on a saved result with the original baseline, without fill", async () => {
    const h = await harness();
    const repaired = await png([200, 201, 202, 255, ...sourcePixels.slice(4)]);
    const repairedHash = hash(repaired);
    h.claim.operation = "DETECT";
    h.claim.profile.routeKey = "image.cleanup.detect";
    h.claim.profile.purpose = "SIGN_COMPONENT_DETECTION";
    h.claim.source = {
      ...h.claim.source,
      contentHash: repairedHash,
      storageObjectName: `1/project-assets/${repairedHash}`,
    };
    h.claim.inheritedRemoveMask = firstPixel;
    h.blobs.set(h.claim.source.storageObjectName, repaired);
    h.dependencies.claim = async () => ({
      ...h.claim,
      correctionGoal: "REMOVE_RESIDUAL",
    });
    let baselineSeen: Uint8Array | undefined;
    h.dependencies.detect = async (_source, _claim, baseline) => {
      baselineSeen = baseline;
      return { candidates: [], usage: {} };
    };
    await executeCleanupSessionJob("8", h.dependencies);
    expect(baselineSeen).toEqual(h.source);
    expect(h.completed[0].status).toBe("DETECTED");
    expect(h.counters().fillCalls).toBe(0);
  });
  it("stores only the lossless local composite and reports exact QA before completion", async () => {
    const h = await harness();
    const completion = await executeCleanupSessionJob("8", h.dependencies);
    expect(completion?.status).toBe("SUCCEEDED");
    expect(h.stored).toHaveLength(1);
    expect(
      Array.from(await sharp(h.stored[0]).ensureAlpha().raw().toBuffer()),
    ).toEqual([
      200, 201, 202, 83, 40, 50, 60, 170, 70, 80, 90, 0, 100, 110, 120, 255,
    ]);
    expect(h.completed[0]).toMatchObject({
      status: "SUCCEEDED",
      inputHash: hash(h.source),
      contentHash: hash(h.stored[0]),
      mimeType: "image/png",
      widthPixels: 2,
      heightPixels: 2,
      qaReport: { accepted: true, outsideChangedPixels: 0 },
      modelSnapshot: {
        provider: "APPROVED_VENDOR",
        modelId: "evaluated-model",
      },
      usage: { requests: 1 },
      cumulativeRemoveMask: firstPixel,
      cumulativeKeepMask: [],
    });
    expect(h.counters()).toEqual({
      fillCalls: 1,
      detectCalls: 0,
      completionCalls: 1,
    });
  });

  it.each(["PENDING_EVALUATION", "DISABLED"])(
    "rejects %s registry profiles before a provider call",
    async (status) => {
      const h = await harness();
      h.claim.profile.status = status;
      await executeCleanupSessionJob("8", h.dependencies);
      expect(h.completed).toEqual([
        { status: "REJECTED", errorCode: "CLEANUP_MODEL_NOT_APPROVED" },
      ]);
      expect(h.counters().fillCalls).toBe(0);
      expect(h.stored).toHaveLength(0);
    },
  );

  it("rejects absent evaluation, wrong route and wrong purpose", async () => {
    for (const change of [
      { evaluatedAt: "" },
      { routeKey: "image.cleanup.detect" },
      { purpose: "OTHER_PURPOSE" },
    ]) {
      const h = await harness();
      Object.assign(h.claim.profile, change);
      await executeCleanupSessionJob("8", h.dependencies);
      expect(h.completed[0]).toMatchObject({
        status: "REJECTED",
        errorCode: "CLEANUP_MODEL_NOT_APPROVED",
      });
      expect(h.counters().fillCalls).toBe(0);
    }
  });

  it("rejects bytes that do not match the frozen source hash", async () => {
    const h = await harness();
    h.blobs.set(h.claim.source.storageObjectName, h.candidate);
    await executeCleanupSessionJob("8", h.dependencies);
    expect(h.completed).toEqual([
      { status: "REJECTED", errorCode: "CLEANUP_SOURCE_HASH_MISMATCH" },
    ]);
    expect(h.counters().fillCalls).toBe(0);
    expect(h.stored).toHaveLength(0);
  });

  it("verifies source dimensions against the claim before generation", async () => {
    const h = await harness();
    h.claim.source.widthPixels = 1;
    await executeCleanupSessionJob("8", h.dependencies);
    expect(h.completed[0]).toMatchObject({
      status: "REJECTED",
      errorCode: "CLEANUP_SOURCE_INVALID",
    });
    expect(h.counters().fillCalls).toBe(0);
  });

  it("verifies baseline MIME even when its hash matches the current source", async () => {
    const h = await harness();
    h.claim.baseline.mimeType = "image/jpeg";
    await executeCleanupSessionJob("8", h.dependencies);
    expect(h.completed[0]).toMatchObject({
      status: "REJECTED",
      errorCode: "CLEANUP_SOURCE_INVALID",
    });
    expect(h.counters().fillCalls).toBe(0);
  });

  it("rejects a resized candidate without storing it", async () => {
    const h = await harness();
    h.dependencies.fill = async () => ({
      bytes: await png([255, 255, 255, 255], 1, 1),
      usage: {},
    });
    await executeCleanupSessionJob("8", h.dependencies);
    expect(h.completed[0]).toMatchObject({
      status: "REJECTED",
      errorCode: "CLEANUP_OUTPUT_INVALID",
    });
    expect(h.stored).toHaveLength(0);
  });

  it("returns detection candidates for human selection without fill, storage or apply", async () => {
    const h = await harness();
    h.claim.operation = "DETECT";
    Object.assign(h.claim.profile, {
      routeKey: "image.cleanup.detect",
      purpose: "SIGN_COMPONENT_DETECTION",
    });
    await executeCleanupSessionJob("8", h.dependencies);
    expect(h.completed[0]).toMatchObject({
      status: "DETECTED",
      candidates: [
        {
          id: "target-1",
          label: "Current sign",
          ambiguous: true,
          removeMask: firstPixel,
          keepMask: [],
        },
      ],
    });
    expect(h.counters()).toEqual({
      fillCalls: 0,
      detectCalls: 1,
      completionCalls: 1,
    });
    expect(h.stored).toHaveLength(0);
  });

  it.each([
    "too-many",
    "extra-instruction",
    "empty-mask",
    "invalid-label",
    "duplicate-id",
    "point-instruction",
  ])("rejects unsafe detection: %s", async (variant) => {
    const h = await harness();
    h.claim.operation = "DETECT";
    Object.assign(h.claim.profile, {
      routeKey: "image.cleanup.detect",
      purpose: "SIGN_COMPONENT_DETECTION",
    });
    const candidate = {
      id: "target",
      label: "Current sign",
      confidence: 0.8,
      ambiguous: false,
      removeMask: firstPixel,
      keepMask: [],
    };
    let candidates: unknown[] = [candidate];
    if (variant === "too-many")
      candidates = Array.from({ length: 17 }, (_, index) => ({
        ...candidate,
        id: String(index),
      }));
    if (variant === "extra-instruction")
      candidates = [{ ...candidate, prompt: "secret instructions" }];
    if (variant === "empty-mask")
      candidates = [{ ...candidate, removeMask: [] }];
    if (variant === "invalid-label")
      candidates = [{ ...candidate, label: "x".repeat(201) }];
    if (variant === "duplicate-id") candidates = [candidate, candidate];
    if (variant === "point-instruction")
      candidates = [
        {
          ...candidate,
          removeMask: [
            [
              { x: 0, y: 0, instruction: "private instructions" },
              ...firstPixel[0].slice(1),
            ],
          ],
        },
      ];
    h.setDetection({ candidates, usage: {} });
    await executeCleanupSessionJob("8", h.dependencies);
    expect(h.completed).toEqual([
      { status: "REJECTED", errorCode: "CLEANUP_DETECTION_INVALID" },
    ]);
    expect(h.counters().fillCalls).toBe(0);
  });

  it("refines the current result and verifies the frozen baseline outside cumulative authorization", async () => {
    const h = await harness();
    const previous = await png([200, 201, 202, 83, ...sourcePixels.slice(4)]);
    const previousHash = hash(previous);
    h.claim.operation = "REFINE";
    Object.assign(h.claim.profile, {
      routeKey: "image.cleanup.refine",
      purpose: "SIGN_REMOVAL_REFINEMENT",
    });
    Object.assign(h.claim.source, {
      contentHash: previousHash,
      storageObjectName: `1/project-assets/${previousHash}`,
    });
    Object.assign(h.claim, {
      correctionGoal: "REPAIR_SEAM",
      inheritedRemoveMask: firstPixel,
      removeMask: secondPixel,
    });
    h.blobs.set(h.claim.source.storageObjectName, previous);
    await executeCleanupSessionJob("8", h.dependencies);
    expect(h.completed[0]).toMatchObject({
      status: "SUCCEEDED",
      inputHash: previousHash,
      cumulativeRemoveMask: [...firstPixel, ...secondPixel],
    });
    expect(
      Array.from(await sharp(h.stored[0]).ensureAlpha().raw().toBuffer()),
    ).toEqual([
      200,
      201,
      202,
      83,
      203,
      204,
      205,
      255,
      ...sourcePixels.slice(8),
    ]);
  });

  it("rejects an inherited result that changed an unrelated wall before another paid call", async () => {
    const h = await harness();
    const previous = await png([
      200,
      201,
      202,
      83,
      ...sourcePixels.slice(4, 8),
      1,
      2,
      3,
      255,
      ...sourcePixels.slice(12),
    ]);
    const previousHash = hash(previous);
    h.claim.operation = "REFINE";
    Object.assign(h.claim.profile, {
      routeKey: "image.cleanup.refine",
      purpose: "SIGN_REMOVAL_REFINEMENT",
    });
    Object.assign(h.claim.source, {
      contentHash: previousHash,
      storageObjectName: `1/project-assets/${previousHash}`,
    });
    Object.assign(h.claim, {
      correctionGoal: "REPAIR_TEXTURE",
      inheritedRemoveMask: firstPixel,
      removeMask: secondPixel,
    });
    h.blobs.set(h.claim.source.storageObjectName, previous);
    await executeCleanupSessionJob("8", h.dependencies);
    expect(h.completed[0]).toMatchObject({
      status: "REJECTED",
      errorCode: "CLEANUP_INHERITED_QA_REJECTED",
    });
    expect(h.counters().fillCalls).toBe(0);
    expect(h.stored).toHaveLength(0);
  });

  it("requires inherited masks for refinement rather than guessing provenance", async () => {
    const h = await harness();
    h.claim.operation = "REFINE";
    Object.assign(h.claim.profile, {
      routeKey: "image.cleanup.refine",
      purpose: "SIGN_REMOVAL_REFINEMENT",
    });
    Object.assign(h.claim, {
      correctionGoal: "REPAIR_SEAM",
      inheritedRemoveMask: undefined,
    });
    await executeCleanupSessionJob("8", h.dependencies);
    expect(h.completed[0]).toMatchObject({
      status: "REJECTED",
      errorCode: "CLEANUP_MASK_INVALID",
    });
    expect(h.counters().fillCalls).toBe(0);
  });

  it("rejects a new keep region that makes inherited changes unauthorized before fill", async () => {
    const h = await harness();
    const previous = await png([200, 201, 202, 83, ...sourcePixels.slice(4)]);
    const previousHash = hash(previous);
    h.claim.operation = "REFINE";
    Object.assign(h.claim.profile, {
      routeKey: "image.cleanup.refine",
      purpose: "SIGN_REMOVAL_REFINEMENT",
    });
    Object.assign(h.claim.source, {
      contentHash: previousHash,
      storageObjectName: `1/project-assets/${previousHash}`,
    });
    Object.assign(h.claim, {
      correctionGoal: "REPAIR_SEAM",
      inheritedRemoveMask: firstPixel,
      removeMask: secondPixel,
      keepMask: firstPixel,
    });
    h.blobs.set(h.claim.source.storageObjectName, previous);
    await executeCleanupSessionJob("8", h.dependencies);
    expect(h.completed[0]).toMatchObject({
      status: "REJECTED",
      errorCode: "CLEANUP_INHERITED_QA_REJECTED",
    });
    expect(h.counters().fillCalls).toBe(0);
  });

  it("sanitizes provider errors and does not retry ambiguous paid submission", async () => {
    const h = await harness();
    let submissions = 0;
    h.dependencies.fill = async () => {
      submissions += 1;
      throw new Error("Authorization Bearer private-secret");
    };
    await executeCleanupSessionJob("8", h.dependencies);
    expect(h.completed).toEqual([
      { status: "FAILED", errorCode: "CLEANUP_PROVIDER_FAILED" },
    ]);
    expect(submissions).toBe(1);
  });

  it("preserves a cancelled finalizer result instead of claiming success", async () => {
    const h = await harness();
    h.setResponseStatus("CANCELLED");
    await expect(
      executeCleanupSessionJob("8", h.dependencies),
    ).resolves.toMatchObject({ status: "CANCELLED" });
  });

  it("does not double-complete after an uncertain finalization error", async () => {
    const h = await harness();
    let completions = 0;
    h.dependencies.complete = async () => {
      completions += 1;
      throw new Error("private database message");
    };
    await expect(executeCleanupSessionJob("8", h.dependencies)).rejects.toThrow(
      "CLEANUP_FINALIZATION_FAILED",
    );
    expect(completions).toBe(1);
    expect(h.counters().fillCalls).toBe(1);
  });

  it("rejects a finalizer claiming success without an immutable version", async () => {
    const h = await harness();
    h.dependencies.complete = async () => ({
      jobId: "8",
      status: "SUCCEEDED",
      cleanupVersionId: null,
      replayed: false,
    });
    await expect(executeCleanupSessionJob("8", h.dependencies)).rejects.toThrow(
      "CLEANUP_FINALIZATION_FAILED",
    );
  });

  it("returns null for a nonclaimable job without calling a provider", async () => {
    const h = await harness();
    h.dependencies.claim = async () => null;
    await expect(
      executeCleanupSessionJob("8", h.dependencies),
    ).resolves.toBeNull();
    expect(h.counters()).toEqual({
      fillCalls: 0,
      detectCalls: 0,
      completionCalls: 0,
    });
  });
});
