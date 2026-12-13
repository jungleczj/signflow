import { createHash } from "node:crypto";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createCleanupSessionProvider } from "./cleanup-session-provider";

import {
  executeCleanupSessionJob,
  type CleanupSessionWorkerDependencies,
  type CleanupWorkerResult,
} from "./cleanup-session-worker";

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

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
    keepMask: [] as Array<Array<{ x: number; y: number }>>,
    inheritedRemoveMask: [] as Array<Array<{ x: number; y: number }>>,
    inheritedKeepMask: [] as Array<Array<{ x: number; y: number }>>,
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
  const fillMasks: Array<Uint8Array | null> = [];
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
    fill: async (_source, mask) => {
      fillCalls += 1;
      fillMasks.push(mask);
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
    fillMasks,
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
  it.each(["GENERATE", "REFINE"])("stores complete %s output without a difference rectangle or local reconstruction", async (operation) => {
    const h = await harness();
    Object.assign(h.claim, {operation,correctionGoal:operation === "REFINE" ? "REPAIR_TEXTURE" : null});
    h.claim.profile.routeKey = `image.cleanup.${operation.toLowerCase()}`;
    h.claim.profile.purpose = operation === "REFINE" ? "SIGN_REMOVAL_REFINEMENT" : "SIGN_REMOVAL";
    h.claim.removeMask = [];
    h.claim.keepMask = [];

    await executeCleanupSessionJob("8", h.dependencies);

    expect(h.fillMasks).toEqual([null]);
    expect(h.stored).toEqual([h.candidate]);
    expect(h.completed[0]).toMatchObject({
      status: "SUCCEEDED", contentHash: hash(h.candidate),
      qaReport: { mode: "FULL_FRAME_MODEL_EDIT", outsideChangedPixels: null },
    });
    expect(console.warn).not.toHaveBeenCalledWith("cleanup.localize.rejected", expect.anything());
    expect(h.counters().detectCalls).toBe(0);
  });

  it("provides a hash-verified original photo for a direct refinement without changing the returned pixels", async () => {
    const h = await harness();
    Object.assign(h.claim, { operation: "REFINE", removeMask: [], keepMask: [], correctionGoal: "REPAIR_TEXTURE" });
    Object.assign(h.claim.profile, { routeKey: "image.cleanup.refine", purpose: "SIGN_REMOVAL_REFINEMENT" });
    h.claim.source = { ...h.claim.source, contentHash: hash(h.candidate), storageObjectName: `1/project-assets/${hash(h.candidate)}` };
    h.blobs.set(h.claim.source.storageObjectName, h.candidate);
    const fill = vi.fn(async () => ({ bytes: h.candidate, usage: { requests: 1 } }));
    h.dependencies.fill = fill;
    await executeCleanupSessionJob("8", h.dependencies);
    expect(fill).toHaveBeenCalledExactlyOnceWith(h.candidate, null, expect.objectContaining({ operation: "REFINE" }), h.source);
    expect(h.stored).toEqual([h.candidate]);
    expect(h.completed[0]).toMatchObject({ status: "SUCCEEDED", qaReport: { pixelPostprocessing: false } });
  });

  it("keeps a valid unchanged direct result available for the user's next adjustment", async () => {
    const h = await harness();
    h.claim.removeMask = [];
    h.dependencies.fill = async () => ({bytes:h.source,usage:{requests:1}});
    await executeCleanupSessionJob("8", h.dependencies);
    expect(h.stored).toEqual([h.source]);
    expect(h.completed[0]).toMatchObject({status:"SUCCEEDED",contentHash:hash(h.source)});
  });

  it.each([0, 36])("does not recolor or composite the returned frame (model tone shift %i)", async (shift) => {
    const h = await harness();
    const width = 240, height = 120;
    const source: number[] = [], proposed: number[] = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const panel = x >= 12 && x < 175 && y >= 15 && y < 54;
        const glyph = panel && x >= 28 && x < 160 && (x - 28) % 33 < 10 && y >= 21 && y < 44;
        const shadow = panel && x >= 34 && x < 166 && (x - 34) % 33 < 10 && y >= 25 && y < 48;
        const texture = (x + y) % 5 - 2;
        const background = panel ? [74 + texture, 84 + texture, 97 + texture]
          : [140 + texture, 130 + texture, 110 + texture];
        source.push(...(glyph ? [240, 241, 242] : shadow ? [31, 37, 44] : background), 255);
        const delta = panel ? shift : x >= 194 && y >= 80 ? 70 : 2;
        proposed.push(...background.map(n => n + delta), 255);
      }
    }
    const photo = await png(source, width, height);
    const contentHash = hash(photo);
    const asset = {
      ...h.claim.source, contentHash, storageObjectName: "1/project-assets/" + contentHash,
      widthPixels: width, heightPixels: height,
    };
    h.claim.source = asset;
    Object.assign(h.claim.baseline, asset);
    h.blobs.set(asset.storageObjectName, photo);
    h.claim.removeMask = [];
    const fill = vi.fn(async () => ({ bytes: await png(proposed, width, height), usage: { requests: 1 } }));
    await executeCleanupSessionJob("8", { ...h.dependencies, fill });
    expect(fill).toHaveBeenCalledOnce();
    expect(h.counters().detectCalls).toBe(0);
    expect(h.stored).toHaveLength(1);
    const output = await sharp(h.stored[0]).ensureAlpha().raw().toBuffer();
    expect(output.equals(Buffer.from(proposed))).toBe(true);
    expect(hash(h.stored[0])).toBe(h.completed[0].status === "SUCCEEDED" && h.completed[0].contentHash);
    expect(h.completed[0]).toMatchObject({
      status: "SUCCEEDED",
      qaReport: {
        accepted: true,
        mode: "FULL_FRAME_MODEL_EDIT",
        outsideChangedPixels: null,
        maskCoverage: 0,
        pixelPostprocessing: false,
        validation: "IMAGE_INTEGRITY",
      },
      cumulativeRemoveMask: [],
      cumulativeKeepMask: [],
    });
    expect(h.completed[0].status === "SUCCEEDED" && h.completed[0].qaReport)
      .not.toHaveProperty("localized");
  });
  it("logs start and terminal success with only safe lifecycle fields", async () => {
    const h = await harness();
    h.dependencies.traceId = "cleanup-test-trace";

    await executeCleanupSessionJob("8", h.dependencies);

    expect(console.info).toHaveBeenCalledWith("cleanup.job.started", {
      traceId: "cleanup-test-trace",
      jobId: "8",
      operation: "GENERATE",
    });
    expect(console.info).toHaveBeenCalledWith(
      "cleanup.job.terminal_success",
      expect.objectContaining({
        traceId: "cleanup-test-trace",
        jobId: "8",
        operation: "GENERATE",
        status: "SUCCEEDED",
        cleanupVersionId: "9",
        elapsedMs: expect.any(Number),
      }),
    );
    expect(console.warn).not.toHaveBeenCalled();
    expect(JSON.stringify(vi.mocked(console.info).mock.calls)).not.toContain(
      "Registry-owned prompt",
    );
    expect(JSON.stringify(vi.mocked(console.info).mock.calls)).not.toContain(
      "project-assets",
    );
  });

  it("logs a sanitized terminal failure code without provider response text", async () => {
    const h = await harness();
    h.dependencies.traceId = "cleanup-test-trace";
    h.dependencies.fill = async () => {
      throw new Error("private provider response and secret");
    };

    await executeCleanupSessionJob("8", h.dependencies);

    expect(console.warn).toHaveBeenCalledWith(
      "cleanup.job.terminal_failure",
      expect.objectContaining({
        traceId: "cleanup-test-trace",
        jobId: "8",
        operation: "GENERATE",
        status: "FAILED",
        errorCode: "CLEANUP_PROVIDER_FAILED",
        elapsedMs: expect.any(Number),
      }),
    );
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(
      "private provider response",
    );
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(
      "secret",
    );
  });

  it.each([
    "CLEANUP_PROVIDER_HTTP_BAD_REQUEST",
    "CLEANUP_PROVIDER_HTTP_BAD_REQUEST_INVALID_ARGUMENT",
    "CLEANUP_PROVIDER_HTTP_BAD_REQUEST_RESPONSE_FORMAT",
    "CLEANUP_PROVIDER_HTTP_BAD_REQUEST_OUTPUT_SCHEMA",
    "CLEANUP_PROVIDER_HTTP_BAD_REQUEST_GENERATION_CONFIG",
    "CLEANUP_PROVIDER_HTTP_BAD_REQUEST_REQUEST_CONTENT",
    "CLEANUP_PROVIDER_HTTP_UNAUTHORIZED",
    "CLEANUP_PROVIDER_HTTP_PAYMENT_REQUIRED",
    "CLEANUP_PROVIDER_HTTP_FORBIDDEN",
    "CLEANUP_PROVIDER_HTTP_NOT_FOUND",
    "CLEANUP_PROVIDER_HTTP_TIMEOUT",
    "CLEANUP_PROVIDER_HTTP_PAYLOAD_TOO_LARGE",
    "CLEANUP_PROVIDER_HTTP_MEDIA_TYPE_UNSUPPORTED",
    "CLEANUP_PROVIDER_HTTP_RANGE_INVALID",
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
  it("executes a pending profile without an evaluation scope or price review", async () => {
    const h = await harness();
    h.dependencies.claim = async () => ({
      ...h.claim,
      profile: {
        ...h.claim.profile,
        status: "PENDING_EVALUATION",
        evaluatedAt: null,
        unitCostMicros: null,
      },
    });
    const result = await executeCleanupSessionJob("8", h.dependencies);
    expect(result?.status).toBe("SUCCEEDED");
    expect(h.completed[0]).toMatchObject({
      modelSnapshot: { evaluatedAt: null },
    });
    expect(h.stored).toHaveLength(1);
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
      200, 201, 202, 255, 40, 50, 60, 170, 70, 80, 90, 0, 100, 110, 120, 255,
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

  it("removes the detected sign's adjacent shadow and records the bounded mask margin", async () => {
    const h = await harness();
    const width = 100;
    const height = 100;
    const sourcePixels = Array.from({ length: width * height }, (_, pixel) => {
      const x = pixel % width;
      const y = Math.floor(pixel / width);
      const onSign =
        y >= 30 && y < 70 && ((x >= 30 && x < 70) || (x >= 75 && x < 85));
      const shadow = y >= 70 && y < 73 && x >= 30 && x < 70;
      return onSign
        ? [20, 30, 40, 255]
        : shadow
          ? [50, 60, 70, 255]
          : [130, 140, 150, 255];
    }).flat();
    const fillPixels = Array.from({ length: width * height }, () => [
      200, 210, 220, 255,
    ]).flat();
    const source = await png(sourcePixels, width, height);
    const candidate = await png(fillPixels, width, height);
    const assetHash = hash(source);
    const asset = {
      contentHash: assetHash,
      storageObjectName: `1/project-assets/${assetHash}`,
      mimeType: "image/png",
      widthPixels: width,
      heightPixels: height,
    };
    h.claim.source = asset;
    h.claim.baseline = { ...asset, photoVersionId: "4" };
    h.claim.removeMask = [
      [
        { x: 0.3, y: 0.3 },
        { x: 0.7, y: 0.3 },
        { x: 0.7, y: 0.7 },
        { x: 0.3, y: 0.7 },
      ],
      [
        { x: 0.75, y: 0.3 },
        { x: 0.85, y: 0.3 },
        { x: 0.85, y: 0.7 },
        { x: 0.75, y: 0.7 },
      ],
    ];
    h.claim.keepMask = [
      [
        { x: 0.32, y: 0.45 },
        { x: 0.38, y: 0.45 },
        { x: 0.38, y: 0.55 },
        { x: 0.32, y: 0.55 },
      ],
    ];
    h.blobs.clear();
    h.blobs.set(asset.storageObjectName, source);
    h.dependencies.fill = async (_bytes, mask) => {
      if (!mask) throw new Error("expected legacy mask");
      const pixels = await sharp(mask).greyscale().raw().toBuffer();
      expect(pixels[70 * width + 50]).toBe(255);
      expect(pixels[73 * width + 50]).toBe(0);
      return { bytes: candidate, usage: { requests: 1 } };
    };

    await executeCleanupSessionJob("8", h.dependencies);

    const result = h.completed[0];
    expect(result).toMatchObject({
      status: "SUCCEEDED",
      qaReport: { accepted: true, outsideChangedPixels: 0, maskMarginPx: 2 },
    });
    const output = await sharp(h.stored[0]).ensureAlpha().raw().toBuffer();
    expect([
      ...output.subarray((50 * width + 50) * 4, (50 * width + 50) * 4 + 4),
    ]).toEqual([130, 140, 150, 255]);
    expect([
      ...output.subarray((50 * width + 80) * 4, (50 * width + 80) * 4 + 4),
    ]).toEqual([130, 140, 150, 255]);
    expect([
      ...output.subarray((50 * width + 35) * 4, (50 * width + 35) * 4 + 4),
    ]).toEqual([20, 30, 40, 255]);
    expect([
      ...output.subarray((70 * width + 50) * 4, (70 * width + 50) * 4 + 4),
    ]).toEqual([130, 140, 150, 255]);
    expect([
      ...output.subarray((73 * width + 50) * 4, (73 * width + 50) * 4 + 4),
    ]).toEqual([130, 140, 150, 255]);

    const firstCleanup = h.stored[0];
    const firstCleanupHash = hash(firstCleanup);
    const firstCleanupAsset = {
      ...asset,
      contentHash: firstCleanupHash,
      storageObjectName: `1/project-assets/${firstCleanupHash}`,
    };
    h.claim.source = firstCleanupAsset;
    h.claim.operation = "REFINE";
    Object.assign(h.claim.profile, {
      routeKey: "image.cleanup.refine",
      purpose: "SIGN_REMOVAL_REFINEMENT",
    });
    h.claim.inheritedRemoveMask = h.claim.removeMask;
    h.claim.removeMask = [
      [
        { x: 0.3, y: 0.75 },
        { x: 0.7, y: 0.75 },
        { x: 0.7, y: 0.85 },
        { x: 0.3, y: 0.85 },
      ],
    ];
    Object.assign(h.claim, { correctionGoal: "REPAIR_SEAM" });
    h.blobs.set(firstCleanupAsset.storageObjectName, firstCleanup);
    h.dependencies.fill = async (_bytes, mask) => {
      if (!mask) throw new Error("expected legacy mask");
      const pixels = await sharp(mask).greyscale().raw().toBuffer();
      expect(pixels[75 * width + 50]).toBe(255);
      expect(pixels[90 * width + 50]).toBe(0);
      return { bytes: candidate, usage: { requests: 1 } };
    };

    await executeCleanupSessionJob("8", h.dependencies);

    expect(h.completed[1]).toMatchObject({
      status: "SUCCEEDED",
      inputHash: firstCleanupHash,
      qaReport: { accepted: true, outsideChangedPixels: 0, maskMarginPx: 2 },
      cumulativeRemoveMask: [
        ...h.claim.inheritedRemoveMask,
        ...h.claim.removeMask,
      ],
    });
  });

  it("stores a valid Gemini result even when internal aesthetic heuristics dislike it", async () => {
    const h = await harness();
    const width = 100;
    const height = 100;
    const sourcePixels = Array.from({ length: width * height }, (_, pixel) => {
      const x = pixel % width;
      const y = Math.floor(pixel / width);
      return x >= 30 && x < 70 && y >= 30 && y < 70
        ? [20, 30, 40, 255]
        : [130, 140, 150, 255];
    }).flat();
    const source = await png(sourcePixels, width, height);
    const poorFill = await png(
      Array.from({ length: width * height }, () => [0, 0, 0, 255]).flat(),
      width,
      height,
    );
    const contentHash = hash(source);
    const asset = {
      contentHash,
      storageObjectName: `1/project-assets/${contentHash}`,
      mimeType: "image/png",
      widthPixels: width,
      heightPixels: height,
    };
    h.claim.source = asset;
    h.claim.baseline = { ...asset, photoVersionId: "4" };
    h.claim.removeMask = [
      [
        { x: 0.3, y: 0.3 },
        { x: 0.7, y: 0.3 },
        { x: 0.7, y: 0.7 },
        { x: 0.3, y: 0.7 },
      ],
    ];
    h.blobs.clear();
    h.blobs.set(asset.storageObjectName, source);
    h.dependencies.fill = async () => ({ bytes: poorFill, usage: {} });

    await executeCleanupSessionJob("8", h.dependencies);

    expect(h.completed[0]).toMatchObject({
      status: "SUCCEEDED",
      qaReport: { accepted: true, outsideChangedPixels: 0 },
    });
    expect(h.stored).toHaveLength(1);
  });

  it("rejects a disabled Registry route before a provider call", async () => {
    const h = await harness();
    h.claim.profile.status = "DISABLED";
    await executeCleanupSessionJob("8", h.dependencies);
    expect(h.completed).toEqual([
      { status: "REJECTED", errorCode: "CLEANUP_MODEL_NOT_APPROVED" },
    ]);
    expect(h.counters().fillCalls).toBe(0);
    expect(h.stored).toHaveLength(0);
  });

  it("rejects wrong route and wrong purpose", async () => {
    for (const change of [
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

  it("requires manual confirmation for a low-confidence detection even when the provider says it is unambiguous", async () => {
    const h = await harness();
    h.claim.operation = "DETECT";
    Object.assign(h.claim.profile, {
      routeKey: "image.cleanup.detect",
      purpose: "SIGN_COMPONENT_DETECTION",
    });
    h.setDetection({
      candidates: [
        {
          id: "target-1",
          label: "Current sign",
          confidence: 0.54,
          ambiguous: false,
          removeMask: firstPixel,
          keepMask: [],
        },
      ],
      usage: {},
    });

    await executeCleanupSessionJob("8", h.dependencies);

    expect(h.completed[0]).toMatchObject({
      status: "DETECTED",
      candidates: [{ id: "target-1", ambiguous: true }],
    });
  });

  it("requires manual confirmation when the two strongest safe candidates are too close", async () => {
    const h = await harness();
    h.claim.operation = "DETECT";
    Object.assign(h.claim.profile, {
      routeKey: "image.cleanup.detect",
      purpose: "SIGN_COMPONENT_DETECTION",
    });
    h.setDetection({
      candidates: ["target-1", "target-2"].map((id, index) => ({
        id,
        label: "Current sign",
        confidence: index === 0 ? 0.9 : 0.85,
        ambiguous: false,
        removeMask: firstPixel,
        keepMask: [],
      })),
      usage: {},
    });

    await executeCleanupSessionJob("8", h.dependencies);

    expect(h.completed[0]).toMatchObject({
      status: "DETECTED",
      candidates: [
        { id: "target-1", ambiguous: true },
        { id: "target-2", ambiguous: true },
      ],
    });
  });

  it("rejects a dilated cleanup mask above 45 percent before a fill request", async () => {
    const h = await harness();
    const width = 100;
    const height = 100;
    const flat = Array.from({ length: width * height }, () => [
      90, 100, 110, 255,
    ]).flat();
    const source = await png(flat, width, height);
    const hashValue = hash(source);
    const asset = {
      contentHash: hashValue,
      storageObjectName: `1/project-assets/${hashValue}`,
      mimeType: "image/png",
      widthPixels: width,
      heightPixels: height,
    };
    h.claim.source = asset;
    h.claim.baseline = { ...asset, photoVersionId: "4" };
    h.claim.removeMask = [
      [
        { x: 0.1, y: 0.1 },
        { x: 0.9, y: 0.1 },
        { x: 0.9, y: 0.9 },
        { x: 0.1, y: 0.9 },
      ],
    ];
    h.blobs.clear();
    h.blobs.set(asset.storageObjectName, source);

    await executeCleanupSessionJob("8", h.dependencies);

    expect(h.completed[0]).toMatchObject({
      status: "REJECTED",
      errorCode: "CLEANUP_MASK_COVERAGE_EXCEEDED",
    });
    expect(h.counters().fillCalls).toBe(0);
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
      removeMask: firstPixel,
    });
    h.blobs.set(h.claim.source.storageObjectName, previous);
    await executeCleanupSessionJob("8", h.dependencies);
    expect(h.completed[0]).toMatchObject({
      status: "SUCCEEDED",
      inputHash: previousHash,
      cumulativeRemoveMask: [...firstPixel, ...firstPixel],
    });
    expect(
      Array.from(await sharp(h.stored[0]).ensureAlpha().raw().toBuffer()),
    ).toEqual([200, 201, 202, 255, ...sourcePixels.slice(4)]);
  });

  it("allows a repair patch to cover drift just outside the previous cleanup mask", async () => {
    const h = await harness();
    const baselinePixels = [
      ...sourcePixels,
      130,
      140,
      150,
      255,
      160,
      170,
      180,
      255,
      190,
      200,
      210,
      255,
      220,
      230,
      240,
      255,
    ];
    const baseline = await png(baselinePixels, 4, 2);
    const previous = await png(
      [200, 201, 202, 83, 203, 204, 205, 255, ...baselinePixels.slice(8)],
      4,
      2,
    );
    const fill = await png(candidatePixels.concat(candidatePixels), 4, 2);
    const inherited = [
      [
        { x: 0, y: 0 },
        { x: 0.25, y: 0 },
        { x: 0.25, y: 0.5 },
        { x: 0, y: 0.5 },
      ],
    ];
    const repair = [
      [
        { x: 0.25, y: 0 },
        { x: 0.5, y: 0 },
        { x: 0.5, y: 0.5 },
        { x: 0.25, y: 0.5 },
      ],
    ];
    const baselineHash = hash(baseline);
    const previousHash = hash(previous);
    h.claim.operation = "REFINE";
    Object.assign(h.claim.profile, {
      routeKey: "image.cleanup.refine",
      purpose: "SIGN_REMOVAL_REFINEMENT",
    });
    Object.assign(h.claim.baseline, {
      contentHash: baselineHash,
      storageObjectName: `1/project-assets/${baselineHash}`,
      widthPixels: 4,
      heightPixels: 2,
    });
    Object.assign(h.claim.source, {
      contentHash: previousHash,
      storageObjectName: `1/project-assets/${previousHash}`,
      widthPixels: 4,
      heightPixels: 2,
    });
    Object.assign(h.claim, {
      correctionGoal: "REPAIR_SEAM",
      inheritedRemoveMask: inherited,
      removeMask: repair,
    });
    h.blobs.set(h.claim.baseline.storageObjectName, baseline);
    h.blobs.set(h.claim.source.storageObjectName, previous);
    h.dependencies.fill = async () => ({
      bytes: fill,
      usage: { requests: 1 },
    });

    await executeCleanupSessionJob("8", h.dependencies);

    expect(h.completed[0]).toMatchObject({
      status: "SUCCEEDED",
      inputHash: previousHash,
      cumulativeRemoveMask: [...inherited, ...repair],
    });
    expect(h.stored).toHaveLength(1);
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
      removeMask: firstPixel,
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
