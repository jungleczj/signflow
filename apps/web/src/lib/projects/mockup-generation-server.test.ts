import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  handleMockupGenerationRead,
  handleMockupGenerationStart,
  type MockupGenerationHttpDependencies,
} from "./mockup-generation-http";
import { loadMockupGenerationJob } from "./mockup-generation-client";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  upload: vi.fn(),
  download: vi.fn(),
  from: vi.fn(),
  userRpc: vi.fn(),
  sign: vi.fn(),
  checkAccess: vi.fn(),
  chargeEnvironment: "sandbox" as "sandbox" | "live",
}));
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("../supabase/server", () => ({
  createServerSupabaseClient: async () => ({
    rpc: mocks.userRpc,
    storage: { from: () => ({ createSignedUrl: mocks.sign }) },
  }),
}));
vi.mock("../supabase/server-secret", () => ({
  createServerSecretSupabaseClient: () => ({
    rpc: mocks.rpc,
    storage: { from: mocks.from },
  }),
}));
vi.mock("./mockup-generation-worker", () => ({
  executeMockupGenerationJob: vi.fn(),
}));
vi.mock("./photo-scene-classification", () => ({
  ensurePhotoSceneClassification: vi.fn(),
}));
vi.mock("../billing/access-control-server", () => ({
  createAccessControlDeps: () => ({ mode: "enforce_subscribers" }),
}));
vi.mock("../billing/access-control", () => ({
  checkAccess: mocks.checkAccess,
}));
vi.mock("../billing/paddle-runtime", () => ({
  getPaddleEnvironment: async () => mocks.chargeEnvironment,
}));

import {
  createMockupGenerationServerDependencies,
  createMockupGenerationWorkerDependencies,
} from "./mockup-generation-server";
import { prepareMockupTextComposition } from "./mockup-text-prepare";

type StartInput = Parameters<MockupGenerationHttpDependencies["startJob"]>[0];
const bytes = new Uint8Array([1, 2, 3]);
const reference = {
  hash: createHash("sha256").update(bytes).digest("hex"),
  mimeType: "image/png" as const,
  widthPixels: 24,
  heightPixels: 18,
  sourceHash: "b".repeat(64),
};
function input(): StartInput {
  return {
    actorUserId: "actor-1",
    projectId: "11",
    command: {
      signId: "24",
      photoVersionId: "10",
      cleanupVersionId: "20",
      artworkVersionId: "33",
      spec: {
        signType: "Channel Letters",
        fabrication: "Channel Letters",
        material: "Acrylic",
        mounting: "Flush Mount",
        lighting: "Front-lit",
        face: { enabled: true, color: { source: "ARTWORK" } },
        return: { enabled: true, color: { source: "ARTWORK" } },
        led: { enabled: true, color: { source: "ARTWORK" } },
        backer: { enabled: false },
      },
      placement: {
        centerX: 0.5,
        centerY: 0.4,
        widthRatio: 0.3,
        rotationDegrees: 0,
      },
      nightView: true,
      approvedDayScene: reference,
    },
    approvedDaySceneBytes: bytes,
    idempotencyKey: "approved-day-1",
    commandHash: "c".repeat(64),
    promptVersion: "mockup-sign-v1",
    dayPrompt: "Day prompt",
    nightPrompt: "Night prompt",
    traceId: "trace-test",
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.checkAccess.mockResolvedValue({ allowed: true });
  mocks.userRpc
    .mockReset()
    .mockResolvedValue({
      data: { project: { organization_id: "7" } },
      error: null,
    });
  mocks.rpc.mockReset().mockImplementation(async (name: string) => {
    if (name === "mark_mockup_generation_ready")
      return { data: true, error: null };
    return {
      data: {
        id: "51",
        organizationId: "7",
        status: "QUEUED",
        replayed: false,
      },
      error: null,
    };
  });
  mocks.upload.mockResolvedValue({ error: null });
  mocks.download.mockResolvedValue({
    data: null,
    error: { message: "missing" },
  });
  mocks.from.mockReturnValue({
    upload: mocks.upload,
    download: mocks.download,
  });
});

it("checks image quota for the authorized project organization rather than the actor's first membership", async () => {
  mocks.userRpc.mockResolvedValue({
    data: { project: { organization_id: "42" } },
    error: null,
  });
  mocks.checkAccess.mockResolvedValue({
    allowed: false,
    reason: "QUOTA_EXCEEDED",
  });
  const d = await createMockupGenerationServerDependencies();
  await expect(d.startJob(input())).rejects.toThrow(
    "MOCKUP_CREDIT_QUOTA_EXCEEDED",
  );
  expect(mocks.userRpc).toHaveBeenCalledWith("project_workspace", {
    p_project_id: "11",
    p_actor_user_id: "actor-1",
  });
  expect(mocks.checkAccess).toHaveBeenCalledWith(
    expect.anything(),
    { organizationId: 42 },
    { metric: "ai_image_credits_per_month", requested: 1 },
  );
  expect(mocks.rpc).not.toHaveBeenCalled();
});

it("confirms durable final-prompt storage without accepting caller-supplied tenant identity", async () => {
  const request = {
    requestId: "00000000-0000-4000-8000-000000000075",
    routeKey: "image.mockup.generate",
    provider: "GOOGLE" as const,
    modelId: "registered-image-model",
    requestHash: "a".repeat(64),
    promptText: "Final assembled instruction",
    textParts: [
      { index: 0, role: "user", text: "Final assembled instruction" },
    ],
    imageInputs: [],
    requestOptions: {},
  };
  mocks.rpc.mockResolvedValue({ data: request.requestId, error: null });
  const dependencies = createMockupGenerationWorkerDependencies();
  const input = {
    jobKind: "MOCKUP" as const,
    jobId: "51",
    leaseToken: "00000000-0000-4000-8000-000000000051",
    attemptNo: 1,
    stage: "REFINE" as const,
    mode: "NIGHT" as const,
    request,
  };
  await dependencies.recordProviderRequest!(input);
  expect(mocks.rpc).toHaveBeenCalledWith("record_ai_image_request_prompt", {
    p_job_kind: "MOCKUP",
    p_job_id: "51",
    p_lease_token: input.leaseToken,
    p_attempt_no: 1,
    p_stage: "REFINE",
    p_mode: "NIGHT",
    p_request: request,
  });
  mocks.rpc.mockResolvedValue({ data: "wrong-receipt", error: null });
  await expect(dependencies.recordProviderRequest!(input)).rejects.toThrow(
    "AI_PROMPT_WRITE_UNCONFIRMED",
  );
});

describe("generated image storage recovery", () => {
  const path = `7/project-assets/${reference.hash}`;

  beforeEach(() => {
    mocks.upload.mockReset();
    mocks.download.mockReset();
    mocks.from.mockReturnValue({
      upload: mocks.upload,
      download: mocks.download,
    });
  });

  it.each([
    { status: 503 },
    { statusCode: "502" },
    { originalError: { cause: { code: "ECONNRESET" } } },
  ])(
    "recovers one interrupted download of the same saved object (%j)",
    async (error) => {
      mocks.download
        .mockResolvedValueOnce({ error })
        .mockResolvedValueOnce({ data: new Blob([bytes]), error: null });
      const d = createMockupGenerationWorkerDependencies();
      await expect(d.loadBlob(path)).resolves.toEqual(new Uint8Array(bytes));
      expect(mocks.download.mock.calls).toEqual([[path], [path]]);
    },
  );

  it.each([403, 404, 429, 503])(
    "fails closed on a persistent storage read %s",
    async (status) => {
      mocks.download.mockResolvedValue({ error: { status } });
      const d = createMockupGenerationWorkerDependencies();
      await expect(d.loadBlob(path)).rejects.toThrow(
        "MOCKUP_ASSET_READ_FAILED",
      );
      expect(mocks.download).toHaveBeenCalledTimes(status === 503 ? 2 : 1);
    },
  );

  it("retries one transient upload only after a 404 confirms the hash is absent", async () => {
    mocks.upload
      .mockResolvedValueOnce({ error: { status: 503 } })
      .mockResolvedValueOnce({ error: null });
    mocks.download.mockResolvedValueOnce({
      data: null,
      error: { status: 404 },
    });
    const d = createMockupGenerationWorkerDependencies();
    await expect(d.storeBlob(path, bytes)).resolves.toBeUndefined();
    expect(mocks.upload).toHaveBeenCalledTimes(2);
    expect(mocks.download).toHaveBeenCalledWith(path);
  });

  it("does not retry when the readback is uncertain or upload is a permanent 4xx", async () => {
    mocks.upload.mockResolvedValue({ error: { status: 503 } });
    mocks.download.mockResolvedValue({ data: null, error: { status: 503 } });
    const d = createMockupGenerationWorkerDependencies();
    await expect(d.storeBlob(path, bytes)).rejects.toThrow(
      "MOCKUP_ASSET_WRITE_FAILED",
    );
    expect(mocks.upload).toHaveBeenCalledOnce();

    mocks.upload.mockReset();
    mocks.download.mockReset();
    mocks.upload.mockResolvedValue({ error: { status: 403 } });
    mocks.download.mockResolvedValue({ data: null, error: { status: 404 } });
    await expect(d.storeBlob(path, bytes)).rejects.toThrow(
      "MOCKUP_ASSET_WRITE_FAILED",
    );
    expect(mocks.upload).toHaveBeenCalledOnce();
  });

  it("accepts an immutable object after a lost upload response without another upload", async () => {
    mocks.upload.mockResolvedValue({ error: { status: 503 } });
    mocks.download.mockResolvedValue({ data: new Blob([bytes]), error: null });
    const d = createMockupGenerationWorkerDependencies();
    await expect(d.storeBlob(path, bytes)).resolves.toBeUndefined();
    expect(mocks.upload).toHaveBeenCalledOnce();
  });

  it("accepts the exact object if the bounded retry races an earlier upload", async () => {
    mocks.upload
      .mockResolvedValueOnce({ error: { status: 503 } })
      .mockResolvedValueOnce({ error: { status: 409 } });
    mocks.download
      .mockResolvedValueOnce({ data: null, error: { status: 404 } })
      .mockResolvedValueOnce({ data: new Blob([bytes]), error: null });
    const d = createMockupGenerationWorkerDependencies();
    await expect(d.storeBlob(path, bytes)).resolves.toBeUndefined();
    expect(mocks.upload).toHaveBeenCalledTimes(2);
  });

  it("does not repeat an upload after an ambiguous timeout", async () => {
    mocks.upload.mockRejectedValue(
      Object.assign(new Error("timeout"), { code: "ETIMEDOUT" }),
    );
    mocks.download.mockResolvedValue({ data: null, error: { status: 404 } });
    const d = createMockupGenerationWorkerDependencies();
    await expect(d.storeBlob(path, bytes)).rejects.toThrow(
      "MOCKUP_ASSET_WRITE_FAILED",
    );
    expect(mocks.upload).toHaveBeenCalledOnce();
  });
});

describe("reviewed attempt feedback contract", () => {
  const checks = {
    artworkIdentity: "PASS",
    frontFaceShape: "PASS",
    oldSignRemoved: "PASS",
    dayLightsOff: "PASS",
    nightSignPresent: "FAIL",
    sceneConsistency: "UNCERTAIN",
    returnAppearance: "PASS",
  } as const;
  const ready = {
    state: "READY",
    attemptNo: 2,
    phase: "PRIMARY",
    profile: { modelId: "gemini-3.1-flash-image" },
    remainingBudgetMicros: 7000000,
    reservedCostMicros: 500000,
  };

  it("accepts only bounded seven-check feedback for a later attempt", async () => {
    mocks.rpc.mockResolvedValue({
      data: {
        ...ready,
        previousReview: { confidence: 0.83, checks },
      },
      error: null,
    });
    const d = createMockupGenerationWorkerDependencies();
    await expect(
      d.prepareAttempt!("9", "lease", "trace"),
    ).resolves.toMatchObject({
      state: "READY",
      previousReview: { confidence: 0.83, checks },
    });
  });

  it("preserves bounded generator feedback for a user-triggered refinement", async () => {
    const generatorFeedback = {
      DAY: {
        verdict: "REJECT",
        confidence: 0.91,
        checks: { ...checks, frontFaceShape: "FAIL" },
        failedChecks: ["frontFaceShape"],
        failures: [
          {
            check: "frontFaceShape",
            reason: "The rounded corners were squared off.",
            fix: "Restore the confirmed corner radius and footprint.",
          },
        ],
        optimizationNotes: "Keep the rounded corners and original footprint.",
      },
    };
    mocks.rpc.mockResolvedValue({
      data: {
        ...ready,
        previousReview: { confidence: 0.83, checks, generatorFeedback },
      },
      error: null,
    });
    const d = createMockupGenerationWorkerDependencies();
    await expect(
      d.prepareAttempt!("9", "lease", "trace"),
    ).resolves.toMatchObject({
      state: "READY",
      previousReview: { generatorFeedback },
    });
  });

  it("preserves the previous verdict and immutable review identity for retry feedback", async () => {
    const previousReview = {
      verdict: "REJECT",
      confidence: 0.83,
      checks,
      inputHash: "a".repeat(64),
      outputHash: "b".repeat(64),
      modelId: "gemini-3.1-flash",
      attemptNo: 1,
    };
    mocks.rpc.mockResolvedValue({
      data: { ...ready, previousReview },
      error: null,
    });
    const d = createMockupGenerationWorkerDependencies();
    await expect(
      d.prepareAttempt!("9", "lease", "trace"),
    ).resolves.toMatchObject({
      state: "READY",
      previousReview,
    });
  });

  it("rejects malformed or non-adjacent prior review metadata", async () => {
    const d = createMockupGenerationWorkerDependencies();
    for (const previousReview of [
      { confidence: 0.83, checks, verdict: "FAIL" },
      { confidence: 0.83, checks, inputHash: "not-a-hash" },
      { confidence: 0.83, checks, attemptNo: 3 },
    ]) {
      mocks.rpc.mockResolvedValueOnce({
        data: { ...ready, previousReview },
        error: null,
      });
      await expect(d.prepareAttempt!("9", "lease", "trace")).rejects.toThrow(
        "MOCKUP_ATTEMPT_PREPARE_INVALID",
      );
    }
  });

  it("rejects extra or malformed feedback before generation", async () => {
    mocks.rpc.mockResolvedValue({
      data: {
        ...ready,
        previousReview: {
          confidence: 0.99,
          checks: { ...checks, injected: "PASS" },
        },
      },
      error: null,
    });
    const d = createMockupGenerationWorkerDependencies();
    await expect(d.prepareAttempt!("9", "lease", "trace")).rejects.toThrow(
      "MOCKUP_ATTEMPT_PREPARE_INVALID",
    );
  });

  it("accepts only a known prior QA failure for the immediately preceding attempt", async () => {
    mocks.rpc.mockResolvedValueOnce({
      data: {
        ...ready,
        previousReview: null,
        previousQaFailure: "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT",
      },
      error: null,
    });
    const d = createMockupGenerationWorkerDependencies();
    await expect(
      d.prepareAttempt!("9", "lease", "trace"),
    ).resolves.toMatchObject({
      previousQaFailure: "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT",
    });
    mocks.rpc.mockResolvedValueOnce({
      data: {
        ...ready,
        previousReview: null,
        previousQaFailure: "MOCKUP_DATABASE_FAILED",
      },
      error: null,
    });
    await expect(d.prepareAttempt!("9", "lease", "trace")).rejects.toThrow(
      "MOCKUP_ATTEMPT_PREPARE_INVALID",
    );
  });
});

describe("single-card generation start", () => {
  const cardUpdate = {
    kind: "artwork" as const,
    id: "33",
    expectedCurrentJobId: "40",
  };
  function cardInput(): StartInput {
    const { approvedDaySceneBytes: _bytes, ...base } = input();
    const { approvedDayScene: _scene, ...command } = base.command;
    return { ...base, command: { ...command, cardUpdate } };
  }

  it("uses the dedicated server RPC with the photo scope and frozen card identity", async () => {
    const d = await createMockupGenerationServerDependencies();
    await expect(d.startJob(cardInput())).resolves.toMatchObject({ id: "51" });
    expect(mocks.rpc).toHaveBeenCalledWith(
      "start_mockup_card_generation",
      expect.objectContaining({
        p_actor_user_id: "actor-1",
        p_project_id: "11",
        p_sign_id: "24",
        p_photo_version_id: "10",
        p_cleanup_version_id: "20",
        p_artwork_version_id: "33",
        p_manifest: expect.objectContaining({ cardUpdate }),
        p_command_hash: "c".repeat(64),
      }),
    );
    expect(mocks.userRpc.mock.calls.map(([name]) => name)).toEqual([
      "project_workspace",
    ]);
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.rpc).toHaveBeenCalledWith(
      "mark_mockup_generation_ready",
      expect.objectContaining({
        p_job_id: "51",
        p_organization_id: "7",
        p_actor_user_id: "actor-1",
        p_idempotency_key: "approved-day-1",
      }),
    );
  });

  it("fails closed if the dedicated RPC has not been deployed", async () => {
    mocks.rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "PGRST202" },
    });
    const d = await createMockupGenerationServerDependencies();
    await expect(d.startJob(cardInput())).rejects.toThrow(
      "MOCKUP_SCHEMA_NOT_DEPLOYED",
    );
    expect(mocks.rpc).toHaveBeenCalledOnce();
    expect(mocks.rpc.mock.calls[0]?.[0]).toBe("start_mockup_card_generation");
    expect(mocks.upload).not.toHaveBeenCalled();
  });
});

describe("approved daylight background storage", () => {
  it("authorizes and binds metadata before storing bytes under the returned organization's immutable path", async () => {
    const d = await createMockupGenerationServerDependencies();
    expect(await d.startJob(input())).toEqual({
      id: "51",
      status: "QUEUED",
      replayed: false,
    });
    expect(mocks.rpc).toHaveBeenCalledWith(
      "start_mockup_generation",
      expect.objectContaining({
        p_actor_user_id: "actor-1",
        p_project_id: "11",
        p_manifest: expect.objectContaining({ approvedDayScene: reference }),
      }),
    );
    expect(mocks.from).toHaveBeenCalledWith("project-assets");
    expect(mocks.upload).toHaveBeenCalledWith(
      `7/project-assets/${reference.hash}`,
      bytes,
      expect.objectContaining({ contentType: "image/png", upsert: false }),
    );
    expect(mocks.rpc.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.upload.mock.invocationCallOrder[0]!,
    );
    const readyCall = mocks.rpc.mock.calls.findIndex(
      (call) => call[0] === "mark_mockup_generation_ready",
    );
    expect(readyCall).toBeGreaterThanOrEqual(0);
    expect(mocks.upload.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.rpc.mock.invocationCallOrder[readyCall]!,
    );
  });

  it("does not write storage when authorization or source binding fails", async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { message: "MOCKUP_APPROVED_DAY_SCENE_SOURCE_MISMATCH" },
    });
    const d = await createMockupGenerationServerDependencies();
    await expect(d.startJob(input())).rejects.toThrow(
      "MOCKUP_APPROVED_DAY_SCENE_SOURCE_MISMATCH",
    );
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("rejects mismatched or missing bytes before the start RPC", async () => {
    const d = await createMockupGenerationServerDependencies();
    await expect(
      d.startJob({ ...input(), approvedDaySceneBytes: new Uint8Array([4]) }),
    ).rejects.toThrow("MOCKUP_APPROVED_DAY_SCENE_INVALID");
    await expect(
      d.startJob({ ...input(), approvedDaySceneBytes: undefined }),
    ).rejects.toThrow("MOCKUP_APPROVED_DAY_SCENE_INVALID");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("accepts an existing hash path only after verifying the stored bytes", async () => {
    mocks.upload.mockResolvedValue({ error: { message: "already exists" } });
    mocks.download.mockResolvedValue({ data: new Blob([bytes]), error: null });
    const d = await createMockupGenerationServerDependencies();
    expect(await d.startJob(input())).toMatchObject({ id: "51" });
    mocks.rpc.mockClear();
    mocks.download.mockResolvedValue({
      data: new Blob([new Uint8Array([4])]),
      error: null,
    });
    await expect(d.startJob(input())).rejects.toThrow(
      "MOCKUP_APPROVED_DAY_SCENE_STORE_FAILED",
    );
    expect(mocks.rpc.mock.calls.map((call) => call[0])).not.toContain(
      "mark_mockup_generation_ready",
    );
  });

  it("reports a safe storage failure without a successful start result", async () => {
    mocks.upload.mockRejectedValue(new Error("private storage error"));
    const d = await createMockupGenerationServerDependencies();
    await expect(d.startJob(input())).rejects.toThrow(
      "MOCKUP_APPROVED_DAY_SCENE_STORE_FAILED",
    );
    expect(mocks.rpc.mock.calls.map((call) => call[0])).not.toContain(
      "mark_mockup_generation_ready",
    );
  });

  it("does not schedule when durable readiness cannot be saved", async () => {
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name === "mark_mockup_generation_ready")
        return { data: null, error: { message: "MOCKUP_JOB_NOT_READY" } };
      return {
        data: {
          id: "51",
          organizationId: "7",
          status: "QUEUED",
          replayed: false,
        },
        error: null,
      };
    });
    const d = await createMockupGenerationServerDependencies();
    await expect(d.startJob(input())).rejects.toThrow("MOCKUP_JOB_NOT_READY");
    expect(mocks.upload).toHaveBeenCalledOnce();
  });

  it("allows a queued replay to resume after recovering the attachment", async () => {
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name === "mark_mockup_generation_ready")
        return { data: true, error: null };
      return {
        data: {
          id: "51",
          organizationId: "7",
          status: "QUEUED",
          replayed: true,
        },
        error: null,
      };
    });
    const d = await createMockupGenerationServerDependencies();
    expect(await d.startJob(input())).toEqual({
      id: "51",
      status: "QUEUED",
      replayed: true,
      scheduleRequired: true,
    });
    expect(mocks.upload).toHaveBeenCalledOnce();
  });

  it("does not upload or reschedule a running replay", async () => {
    mocks.rpc.mockResolvedValue({
      data: {
        id: "51",
        organizationId: "7",
        status: "RUNNING",
        replayed: true,
      },
      error: null,
    });
    const d = await createMockupGenerationServerDependencies();
    expect(await d.startJob(input())).toEqual({
      id: "51",
      status: "RUNNING",
      replayed: true,
    });
    expect(mocks.upload).not.toHaveBeenCalled();
  });
});

describe("saved text placement readback", () => {
  const readInput = {
    actorUserId: "actor-1",
    projectId: "11",
    jobId: "51",
    signId: null,
    photoVersionId: null,
    traceId: "thin-text-readback",
  };
  const savedRow = (placement: unknown) => ({
    id: "51",
    organizationId: "7",
    cleanupVersionId: null,
    status: "SUCCEEDED",
    dayHash: "d".repeat(64),
    nightHash: null,
    placement,
    errorCode: null,
  });

  it("reads a succeeded job when its DAY signed URL cannot be issued", async () => {
    const dayHash = "d".repeat(64);
    const nightHash = "a".repeat(64);
    mocks.userRpc.mockResolvedValue({
      data: { ...savedRow(null), nightHash },
      error: null,
    });
    mocks.sign.mockImplementation(async (path: string) =>
      path.endsWith(dayHash)
        ? { data: null, error: new Error("storage unavailable") }
        : {
            data: { signedUrl: "https://storage.example/night.png" },
            error: null,
          },
    );
    const dependencies = await createMockupGenerationServerDependencies();
    const fetcher = async (url: RequestInfo | URL, init?: RequestInit) =>
      handleMockupGenerationRead(
        new Request(new URL(String(url), "https://signflow.test"), init),
        "11",
        { ...dependencies, verifiedActorUserId: async () => "actor-1" },
      );

    await expect(
      loadMockupGenerationJob("11", "51", { fetcher }),
    ).resolves.toMatchObject({
      job: {
        id: "51",
        status: "SUCCEEDED",
        dayUrl: `/api/projects/11/assets/${dayHash}?download=1`,
        nightUrl: "https://storage.example/night.png",
      },
    });
  });

  it.each([
    "MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED",
    "MOCKUP_REFINEMENT_UNCHANGED",
  ])(
    "keeps the saved %s pair readable on a signing outage",
    async (errorCode) => {
      const nightHash = "a".repeat(64);
      const row = {
        ...savedRow(null),
        status: "MANUAL_REVIEW",
        nightHash,
        errorCode,
      };
      mocks.userRpc.mockResolvedValue({ data: row, error: null });
      mocks.sign.mockRejectedValue(new Error("storage unavailable"));
      const dependencies = await createMockupGenerationServerDependencies();
      const fetcher = async (url: RequestInfo | URL, init?: RequestInit) =>
        handleMockupGenerationRead(
          new Request(new URL(String(url), "https://signflow.test"), init),
          "11",
          { ...dependencies, verifiedActorUserId: async () => "actor-1" },
        );
      await expect(
        loadMockupGenerationJob("11", "51", { fetcher }),
      ).resolves.toMatchObject({
        job: {
          id: "51",
          status: "MANUAL_REVIEW",
          errorCode,
          dayUrl: `/api/projects/11/assets/${row.dayHash}?download=1`,
          nightUrl: `/api/projects/11/assets/${nightHash}?download=1`,
        },
      });
    },
  );

  it.each([
    ["MOCKUP_DAY_FAILED_DAY_SCENE_NOT_TRANSFORMED", null],
    ["MOCKUP_SIGN_PRESENCE_REVIEW_REQUIRED", "d".repeat(64)],
    ["MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED", null],
  ])(
    "does not invent a download path for incomplete or diagnostic %s",
    async (errorCode, dayHash) => {
      mocks.userRpc.mockResolvedValue({
        data: {
          ...savedRow(null),
          dayHash,
          status: "MANUAL_REVIEW",
          nightHash: "a".repeat(64),
          errorCode,
        },
        error: null,
      });
      mocks.sign.mockResolvedValue({
        data: null,
        error: new Error("signing unavailable"),
      });
      const dependencies = await createMockupGenerationServerDependencies();
      await expect(dependencies.readJob(readInput)).resolves.toMatchObject({
        status: "MANUAL_REVIEW",
        dayUrl: null,
        nightUrl: null,
      });
    },
  );

  it("keeps both images readable when only NIGHT signing fails", async () => {
    mocks.userRpc.mockResolvedValue({
      data: { ...savedRow(null), nightHash: "a".repeat(64) },
      error: null,
    });
    mocks.sign.mockImplementation(async (path: string) =>
      path.endsWith("a".repeat(64))
        ? { data: null, error: new Error("storage unavailable") }
        : {
            data: { signedUrl: "https://storage.example/day.png" },
            error: null,
          },
    );
    const dependencies = await createMockupGenerationServerDependencies();

    await expect(dependencies.readJob(readInput)).resolves.toMatchObject({
      id: "51",
      status: "SUCCEEDED",
      dayUrl: "https://storage.example/day.png",
      nightUrl: `/api/projects/11/assets/${"a".repeat(64)}?download=1`,
    });
  });

  it("returns a diagnostic NIGHT candidate when a specific DAY failure is retained", async () => {
    mocks.userRpc.mockResolvedValue({
      data: {
        ...savedRow(null),
        status: "MANUAL_REVIEW",
        dayHash: null,
        nightHash: "a".repeat(64),
        errorCode: "MOCKUP_DAY_FAILED_DAY_SCENE_NOT_TRANSFORMED",
      },
      error: null,
    });
    mocks.sign.mockResolvedValue({
      data: { signedUrl: "https://storage.example/night.png" },
      error: null,
    });
    const dependencies = await createMockupGenerationServerDependencies();
    await expect(dependencies.readJob(readInput)).resolves.toMatchObject({
      status: "MANUAL_REVIEW",
      dayUrl: null,
      nightUrl: "https://storage.example/night.png",
      errorCode: "MOCKUP_DAY_FAILED_DAY_SCENE_NOT_TRANSFORMED",
    });
    expect(mocks.sign).toHaveBeenCalledOnce();
  });

  it("reads the positive height of a long sign produced by actual font-path preparation", async () => {
    const prepared = await prepareMockupTextComposition({
      photoWidth: 2400,
      photoHeight: 1600,
      artworkElements: [],
      textLines: [
        {
          id: "long-sign",
          text: "W".repeat(100),
          signType: "Channel Letters",
          fontFamily: "Inter",
          fontWeight: 400,
          outline: 0,
          spacing: 0,
          lighting: "Halo",
          mount: "Flush Mount",
          material: "Acrylic",
          faceColor: "#112233",
          returnColor: "#000000",
          ledColor: "#FFFFFF",
          placement: {
            centerX: 0.5,
            centerY: 0.4,
            widthRatio: 0.3,
            rotationDegrees: 0,
          },
        },
      ],
    });
    expect(prepared.placement.heightRatio).toBeGreaterThan(0);
    expect(prepared.placement.heightRatio).toBeLessThan(0.01);
    mocks.userRpc.mockResolvedValue({
      data: savedRow(prepared.placement),
      error: null,
    });
    mocks.sign.mockResolvedValue({
      data: { signedUrl: "https://storage.example/day.png" },
      error: null,
    });
    const dependencies = await createMockupGenerationServerDependencies();
    await expect(dependencies.readJob(readInput)).resolves.toMatchObject({
      placement: prepared.placement,
      dayUrl: "https://storage.example/day.png",
    });
  });

  it("round-trips only public saved card text fields, leaving the image usable with invalid optional metadata", async () => {
    const line = {
      id: "saved-line",
      text: "OAK",
      signType: "Channel Letters",
      fontFamily: "Inter",
      fontWeight: 400,
      outline: 0,
      spacing: 0,
      lighting: "Halo",
      mount: "Flush Mount",
      material: "Acrylic",
      faceColor: "#112233",
      returnColor: "#000000",
      ledColor: "#FFFFFF",
      placement: {
        centerX: 0.5,
        centerY: 0.4,
        widthRatio: 0.3,
        rotationDegrees: 0,
      },
    };
    const dependencies = await createMockupGenerationServerDependencies();
    const fetcher = async (url: RequestInfo | URL, init?: RequestInit) =>
      handleMockupGenerationRead(
        new Request(new URL(String(url), "https://signflow.test"), init),
        "11",
        { ...dependencies, verifiedActorUserId: async () => "actor-1" },
      );
    const row = {
      ...savedRow(line.placement),
      cardTextLines: [
        {
          ...line,
          bounds: {
            x: 0.1,
            y: 0.2,
            width: 0.6,
            height: 0.4,
            token: "private-token",
          },
          underlayPath: "private-object-path",
          token: "private-token",
        },
      ],
      cardTextArtworkVersionIds: ["41", "41", "42"],
      renderedArtworkVersionIds: ["41", "42"],
      renderedTextLineIds: ["saved-line"],
    };
    mocks.userRpc.mockResolvedValue({ data: row, error: null });
    mocks.sign.mockResolvedValue({
      data: { signedUrl: "https://storage.example/day.png" },
      error: null,
    });
    const response = await fetcher(
      "/api/projects/11/mockup/generation?jobId=51",
    );
    const responseJob = (await response.json()).job;
    expect(responseJob.cardTextLines).toEqual([line]);
    expect(responseJob.cardTextGeometry).toEqual([
      { id: line.id, bounds: { x: 0.1, y: 0.2, width: 0.6, height: 0.4 } },
    ]);
    expect(responseJob.cardTextArtworkVersionIds).toEqual(["41", "42"]);
    expect(responseJob.renderedArtworkVersionIds).toEqual(["41", "42"]);
    expect(responseJob.renderedTextLineIds).toEqual(["saved-line"]);
    expect(
      (await loadMockupGenerationJob("11", "51", { fetcher })).job
        .cardTextLines,
    ).toEqual([line]);
    expect(
      (await loadMockupGenerationJob("11", "51", { fetcher })).job
        .cardTextGeometry,
    ).toEqual(responseJob.cardTextGeometry);
    expect(
      (await loadMockupGenerationJob("11", "51", { fetcher })).job
        .renderedArtworkVersionIds,
    ).toEqual(["41", "42"]);
    expect(JSON.stringify(responseJob)).not.toContain("private-object-path");
    expect(JSON.stringify(responseJob)).not.toContain("private-token");

    mocks.userRpc.mockResolvedValue({
      data: {
        ...row,
        cardTextLines: [
          {
            ...line,
            placement: null,
            bounds: { x: 0.9, y: 0, width: 0.5, height: 0.1 },
          },
        ],
        cardTextArtworkVersionIds: ["9223372036854775808"],
        renderedArtworkVersionIds: ["9223372036854775808"],
        renderedTextLineIds: ["../private"],
      },
      error: null,
    });
    const { job } = await loadMockupGenerationJob("11", "51", { fetcher });
    expect(job.dayUrl).toBe("https://storage.example/day.png");
    expect(job.cardTextLines).toBeUndefined();
    expect(job.cardTextArtworkVersionIds).toBeUndefined();
    expect(job.cardTextGeometry).toBeUndefined();
    expect(job.renderedArtworkVersionIds).toBeUndefined();
    expect(job.renderedTextLineIds).toBeUndefined();
  });

  it.each([0, -0.001, Number.NaN, Number.POSITIVE_INFINITY, 1.001])(
    "rejects invalid height %s",
    async (heightRatio) => {
      mocks.userRpc.mockResolvedValue({
        data: savedRow({
          centerX: 0.5,
          centerY: 0.4,
          widthRatio: 0.3,
          heightRatio,
          rotationDegrees: 0,
        }),
        error: null,
      });
      mocks.sign.mockResolvedValue({
        data: { signedUrl: "https://storage.example/day.png" },
        error: null,
      });
      const dependencies = await createMockupGenerationServerDependencies();
      await expect(dependencies.readJob(readInput)).rejects.toThrow(
        "MOCKUP_JOB_INVALID",
      );
    },
  );
});

describe("temporary mockup candidate readback", () => {
  const readInput = {
    actorUserId: "actor-1",
    projectId: "11",
    jobId: "51",
    signId: null,
    photoVersionId: null,
    traceId: "preview-readback",
  };
  const running = {
    id: "51",
    organizationId: "7",
    cleanupVersionId: null,
    status: "RUNNING",
    dayHash: null,
    nightHash: null,
    errorCode: null,
  };

  it.each(["RUNNING", "QUEUED"])(
    "signs a same-job candidate while %s without publishing it as the saved image",
    async (status) => {
      const dayHash = "d".repeat(64);
      const nightHash = "a".repeat(64);
      mocks.userRpc.mockImplementation(async (name: string) => ({
        data:
          name === "read_mockup_generation_preview"
            ? {
                candidateId: "b".repeat(32),
                organizationId: "7",
                dayHash,
                nightHash,
              }
            : { ...running, status },
        error: null,
      }));
      mocks.sign.mockImplementation(async (path: string) => ({
        data: {
          signedUrl: `https://storage.example/${path.split("/").at(-1)}.png`,
        },
        error: null,
      }));
      const dependencies = await createMockupGenerationServerDependencies();
      const job = await dependencies.readJob(readInput);
      expect(job).toMatchObject({
        id: "51",
        status,
        dayUrl: null,
        nightUrl: null,
        preview: {
          candidateId: "b".repeat(32),
          dayUrl: `https://storage.example/${dayHash}.png`,
          nightUrl: `https://storage.example/${nightHash}.png`,
        },
      });
      expect(mocks.sign).toHaveBeenCalledTimes(2);
    },
  );

  it("signs a NIGHT-first stored candidate with no DAY requirement", async () => {
    mocks.userRpc.mockImplementation(async (name: string) => ({
      data:
        name === "read_mockup_generation_preview"
          ? {
              candidateId: "b".repeat(32),
              organizationId: "7",
              dayHash: null,
              nightHash: "a".repeat(64),
            }
          : running,
      error: null,
    }));
    mocks.sign.mockResolvedValue({
      data: { signedUrl: "https://storage.example/night.png" },
      error: null,
    });
    const d = await createMockupGenerationServerDependencies();
    expect(await d.readJob(readInput)).toMatchObject({
      preview: {
        candidateId: "b".repeat(32),
        dayUrl: null,
        nightUrl: "https://storage.example/night.png",
      },
      dayUrl: null,
      nightUrl: null,
    });
    expect(mocks.sign).toHaveBeenCalledOnce();
  });

  it("keeps status readable when no candidate exists or the additive RPC is pending", async () => {
    mocks.userRpc.mockImplementation(async (name: string) =>
      name === "read_mockup_generation_preview"
        ? { data: null, error: { code: "PGRST202" } }
        : { data: running, error: null },
    );
    const dependencies = await createMockupGenerationServerDependencies();
    await expect(dependencies.readJob(readInput)).resolves.toMatchObject({
      status: "RUNNING",
      preview: null,
    });
    expect(mocks.sign).not.toHaveBeenCalled();
  });

  it("keeps authenticated status polling readable when the preview selector is not deployed", async () => {
    mocks.userRpc.mockImplementation(async (name: string) =>
      name === "read_mockup_generation_preview"
        ? {
            data: null,
            error: {
              code: "42883",
              message:
                "function private.select_mockup_generation_attempt(bigint) does not exist",
            },
          }
        : { data: running, error: null },
    );
    const dependencies = await createMockupGenerationServerDependencies();
    const fetcher = async (url: RequestInfo | URL, init?: RequestInit) =>
      handleMockupGenerationRead(
        new Request(new URL(String(url), "https://signflow.test"), init),
        "11",
        { ...dependencies, verifiedActorUserId: async () => "actor-1" },
      );
    await expect(
      loadMockupGenerationJob("11", "51", { fetcher }),
    ).resolves.toMatchObject({
      job: { id: "51", status: "RUNNING", preview: null },
    });
    expect(mocks.sign).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("does not suppress permission failures in the optional preview RPC", async () => {
    mocks.userRpc.mockImplementation(async (name: string) =>
      name === "read_mockup_generation_preview"
        ? { data: null, error: { code: "42501", message: "permission denied" } }
        : { data: running, error: null },
    );
    const dependencies = await createMockupGenerationServerDependencies();
    await expect(dependencies.readJob(readInput)).rejects.toThrow(
      "MOCKUP_DATABASE_FAILED",
    );
    expect(mocks.sign).not.toHaveBeenCalled();
  });

  it("does not block an idle queue when temporary signing is unavailable", async () => {
    mocks.userRpc.mockImplementation(async (name: string) => ({
      data:
        name === "read_mockup_generation_preview"
          ? {
              organizationId: "7",
              candidateId: "b".repeat(32),
              dayHash: reference.hash,
              nightHash: null,
            }
          : { ...running, status: "QUEUED", canResume: true },
      error: null,
    }));
    mocks.sign.mockRejectedValueOnce(new Error("temporary signing outage"));
    const d = await createMockupGenerationServerDependencies();
    await expect(d.readJob(readInput)).resolves.toMatchObject({
      status: "QUEUED",
      canResume: true,
      preview: null,
    });
    mocks.userRpc.mockClear();
    await expect(
      d.readJob({ ...readInput, statusOnly: true }),
    ).resolves.toMatchObject({
      status: "QUEUED",
      canResume: true,
    });
    expect(mocks.userRpc).toHaveBeenCalledOnce();
    expect(mocks.sign).toHaveBeenCalledOnce();
  });

  it("rejects a candidate from a different organization", async () => {
    mocks.userRpc.mockImplementation(async (name: string) => ({
      data:
        name === "read_mockup_generation_preview"
          ? {
              candidateId: "b".repeat(32),
              organizationId: "8",
              dayHash: "d".repeat(64),
              nightHash: null,
            }
          : running,
      error: null,
    }));
    const dependencies = await createMockupGenerationServerDependencies();
    await expect(dependencies.readJob(readInput)).rejects.toThrow(
      "MOCKUP_PREVIEW_INVALID",
    );
    expect(mocks.sign).not.toHaveBeenCalled();
  });
});

describe("bounded generation callback and DAY readback", () => {
  const lastFailure = {
    jobId: "51",
    leaseToken: "00000000-0000-4000-8000-000000000001",
    attemptNo: 3,
    traceId: "trace",
    errorCode: "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT",
    generationCostMicros: 10000,
  };
  const lease = {
    jobId: "51",
    organizationId: "7",
    leaseToken: lastFailure.leaseToken,
  };
  const nextLease = {
    ...lease,
    leaseToken: "00000000-0000-4000-8000-000000000002",
  };
  const legacy = {
    jobId: "51",
    status: "QUEUED",
    selection: "TRY_EVALUATED_FALLBACK",
    selectedAttemptNo: null,
    replayed: false,
  };
  it("closes an exhausted legacy queue without reserving or billing a fourth attempt", async () => {
    for (const data of [lease, legacy, nextLease, null])
      mocks.rpc.mockResolvedValueOnce({ data, error: null });
    const d = createMockupGenerationWorkerDependencies();
    await d.claimJob("51");
    expect(await d.failAttempt!(lastFailure)).toBe("MANUAL_REVIEW");
    expect(mocks.rpc.mock.calls.map(([name]) => name)).toEqual([
      "claim_mockup_generation",
      "fail_mockup_generation_attempt",
      "claim_mockup_generation",
      "complete_mockup_generation",
    ]);
    expect(mocks.rpc).toHaveBeenLastCalledWith("complete_mockup_generation", {
      p_job_id: "51",
      p_lease_token: nextLease.leaseToken,
      p_status: "MANUAL_REVIEW",
      p_day: null,
      p_night: null,
      p_error_code: "MOCKUP_AI_REVIEW_NO_ELIGIBLE_CANDIDATE",
      p_trace_id: "trace",
    });
  });
  it.each([
    { replayed: true },
    { jobId: "52" },
    { selectedAttemptNo: 2 },
    { selection: "RETRY_PRIMARY" },
    { status: "SUCCEEDED" },
    { status: "MANUAL_REVIEW" },
  ])(
    "never replaces an existing selection or resumes an ambiguous reply %j",
    async (change) => {
      for (const data of [lease, { ...legacy, ...change }])
        mocks.rpc.mockResolvedValueOnce({ data, error: null });
      const d = createMockupGenerationWorkerDependencies();
      await d.claimJob("51");
      expect(await d.failAttempt!(lastFailure)).toBe(
        "status" in change ? change.status : "SKIPPED",
      );
      expect(mocks.rpc).toHaveBeenCalledTimes(2);
    },
  );
  it.each([
    null,
    lease,
    { ...nextLease, organizationId: "8" },
    { ...nextLease, jobId: "52" },
  ])("will not settle a lost or mismatched lease %j", async (replacement) => {
    for (const data of [lease, legacy, replacement])
      mocks.rpc.mockResolvedValueOnce({ data, error: null });
    const d = createMockupGenerationWorkerDependencies();
    await d.claimJob("51");
    expect(await d.failAttempt!(lastFailure)).toBe("SKIPPED");
    expect(mocks.rpc).toHaveBeenCalledTimes(3);
  });
  it("closes a third AI rejection on a legacy DB, preserving the first two retries", async () => {
    const d = createMockupGenerationWorkerDependencies();
    const second = {
      ...lease,
      leaseToken: "00000000-0000-4000-8000-000000000003",
    };
    for (const data of [
      second,
      { ...legacy, selection: "RETRY_PRIMARY" },
      lease,
      legacy,
      nextLease,
      null,
    ])
      mocks.rpc.mockResolvedValueOnce({ data, error: null });
    await d.claimJob("51");
    expect(
      await d.failAttempt!({
        ...lastFailure,
        leaseToken: second.leaseToken,
        attemptNo: 2,
      }),
    ).toBe("QUEUED");
    await d.claimJob("51");
    expect(
      await d.completeAttempt!({
        ...lastFailure,
        day: {
          ...reference,
          path: "7/project-assets/" + reference.hash,
          usage: {},
          elapsedMs: 10,
        },
        night: null,
        review: {
          verdict: "REJECT",
          confidence: 0.98,
          checks: {
            artworkIdentity: "FAIL",
            frontFaceShape: "PASS",
            oldSignRemoved: "PASS",
            dayLightsOff: "PASS",
            nightSignPresent: "PASS",
            sceneConsistency: "PASS",
            returnAppearance: "PASS",
          },
          modelId: "test",
          routeKey: "image.mockup.visual_review",
          inputHash: "c".repeat(64),
          outputHash: "d".repeat(64),
          usage: {},
          estimatedCostMicros: 1,
          elapsedMs: 10,
        },
      }),
    ).toBe("MANUAL_REVIEW");
    expect(mocks.rpc.mock.calls.map(([name]) => name)).toEqual([
      "claim_mockup_generation",
      "fail_mockup_generation_attempt",
      "claim_mockup_generation",
      "complete_mockup_generation_attempt",
      "claim_mockup_generation",
      "complete_mockup_generation",
    ]);
  });
  it("resumes a rejected attempt inside the original after callback", async () => {
    const { after } = await import("next/server");
    const { executeMockupGenerationJob } = await import(
      "./mockup-generation-worker"
    );
    const execute = vi.mocked(executeMockupGenerationJob);
    execute
      .mockResolvedValueOnce("QUEUED")
      .mockResolvedValueOnce("QUEUED")
      .mockResolvedValueOnce("SUCCEEDED");
    const d = await createMockupGenerationServerDependencies();
    d.scheduleJob("51", "trace");
    const task = vi.mocked(after).mock.lastCall![0];
    expect(typeof task).toBe("function");
    await (task as () => Promise<void>)();
    expect(execute.mock.calls.map(([id, trace]) => [id, trace])).toEqual(
      Array(3).fill(["51", "trace"]),
    );
    expect(new Set(execute.mock.calls.map((args) => args[3])).size).toBe(1);
    expect(execute.mock.calls[0][4]).toBeDefined();
    expect(new Set(execute.mock.calls.map((args) => args[4])).size).toBe(1);
  });

  it("only records a temporary hash under the active job lease with a deadline", async () => {
    const abortSignal = vi.fn(async () => ({ data: true, error: null }));
    mocks.rpc.mockReturnValueOnce({ abortSignal });
    await createMockupGenerationWorkerDependencies().recordDayPreview!({
      jobId: "51",
      leaseToken: "lease",
      dayHash: reference.hash,
      attemptNo: 1,
    });
    expect(mocks.rpc).toHaveBeenCalledWith("record_mockup_day_preview", {
      p_job_id: "51",
      p_lease_token: "lease",
      p_day_hash: reference.hash,
      p_attempt_no: 1,
    });
    expect(abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal));
  });

  it("fails closed on an outdated fourth paid reservation", async () => {
    mocks.rpc.mockResolvedValueOnce({
      data: {
        state: "READY",
        attemptNo: 4,
        phase: "FALLBACK",
        profile: { modelId: "image-test" },
        remainingBudgetMicros: 100000,
        reservedCostMicros: 100000,
      },
      error: null,
    });
    await expect(
      createMockupGenerationWorkerDependencies().prepareAttempt!(
        "51",
        "lease",
        "trace",
      ),
    ).rejects.toThrow("MOCKUP_ATTEMPT_PREPARE_INVALID");
  });

  it("keeps DAY visible through queued recovery without exposing a final asset or a missing NIGHT", async () => {
    mocks.userRpc.mockImplementation(async (name: string) => ({
      data:
        name === "read_mockup_generation_preview"
          ? {
              organizationId: "7",
              candidateId: "b".repeat(32),
              dayHash: reference.hash,
              nightHash: null,
            }
          : {
              organizationId: "7",
              id: "51",
              status: "QUEUED",
              canResume: true,
              cleanupVersionId: null,
            },
      error: null,
    }));
    mocks.sign.mockResolvedValueOnce({
      data: { signedUrl: "https://storage.example/first-day.png" },
      error: null,
    });
    const d = await createMockupGenerationServerDependencies();
    await expect(
      d.readJob({
        actorUserId: "actor-1",
        projectId: "11",
        jobId: "51",
        signId: null,
        photoVersionId: null,
        traceId: "queued",
      }),
    ).resolves.toMatchObject({
      canResume: true,
      dayUrl: null,
      nightUrl: null,
      preview: {
        dayUrl: "https://storage.example/first-day.png",
        nightUrl: null,
      },
    });
    expect(mocks.sign).toHaveBeenCalledOnce();
  });
});

describe("paid Refine service boundaries", () => {
  it("charges in the active billing environment, not a hard-coded sandbox", async () => {
    mocks.chargeEnvironment = "live";
    const d = await createMockupGenerationServerDependencies();
    await d.startRefinement!({
      projectId: "11",
      actorUserId: "actor-1",
      currentJobId: "50",
      idempotencyKey: "click-env-live",
      traceId: "refine-trace-live",
    });
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith(
      "start_mockup_refinement_with_prompt_log",
      expect.objectContaining({ p_environment: "live" }),
    );
    mocks.chargeEnvironment = "sandbox";
  });

  it("delegates the click to one transactional RPC using project and actor, without a second ledger write", async () => {
    const d = await createMockupGenerationServerDependencies();
    await expect(
      d.startRefinement!({
        projectId: "11",
        actorUserId: "actor-1",
        currentJobId: "50",
        idempotencyKey: "click-1",
        traceId: "refine-trace",
      }),
    ).resolves.toEqual({ id: "51", status: "QUEUED", replayed: false });
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith(
      "start_mockup_refinement_with_prompt_log",
      {
        p_automatic: false,
        p_project_id: "11",
        p_actor_user_id: "actor-1",
        p_current_job_id: "50",
        p_idempotency_key: "click-1",
        p_trace_id: "refine-trace",
        p_environment: "sandbox",
        p_gate_mode: "enforce_subscribers",
      },
    );
  });
  it.each([false, true])(
    "does not fall back to a pre-archive RPC or schedule work on a stale database (automatic=%s)",
    async (automatic) => {
      mocks.rpc.mockResolvedValueOnce({
        data: null,
        error: { code: "PGRST202" },
      });
      const d = await createMockupGenerationServerDependencies();
      const scheduleJob = vi.fn();
      const response = await handleMockupGenerationStart(
        new Request(
          "https://signflow.test/api/projects/11/mockup/generation?refine=50" +
            (automatic ? "&automatic=1" : ""),
          {
            method: "POST",
            headers: {
              "idempotency-key": automatic
                ? "mockup-auto-refine-50"
                : "click-1",
            },
          },
        ),
        "11",
        { ...d, verifiedActorUserId: async () => "actor-1", scheduleJob },
      );
      expect(response.status).toBe(503);
      expect(await response.json()).toMatchObject({
        code: "MOCKUP_SCHEMA_NOT_DEPLOYED",
      });
      expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith(
        "start_mockup_refinement_with_prompt_log",
        expect.objectContaining({
          p_automatic: automatic,
          p_current_job_id: "50",
        }),
      );
      expect(scheduleJob).not.toHaveBeenCalled();
    },
  );
  it.each(["PROJECT_ACCESS_DENIED", "MOCKUP_ALREADY_QUALIFIED"])(
    "rejects the click when the DB denies it (%s)",
    async (code) => {
      mocks.rpc.mockResolvedValueOnce({ data: null, error: { message: code } });
      const d = await createMockupGenerationServerDependencies();
      await expect(
        d.startRefinement!({
          projectId: "11",
          actorUserId: "actor-1",
          currentJobId: "50",
          idempotencyKey: "click-1",
          traceId: "refine-trace",
        }),
      ).rejects.toThrow(
        code === "PROJECT_ACCESS_DENIED"
          ? "MOCKUP_PROJECT_ACCESS_DENIED"
          : code,
      );
      expect(mocks.rpc).toHaveBeenCalledOnce();
    },
  );
  it("never reports an unrecorded candidate as persisted", async () => {
    const d = createMockupGenerationWorkerDependencies();
    const candidate = {
      jobId: "51",
      leaseToken: "lease",
      attemptNo: 1,
      mode: "DAY" as const,
      result: {
        ...reference,
        path: "7/project-assets/" + reference.hash,
        usage: {},
        elapsedMs: 1,
      },
      qaPassed: true,
    };
    mocks.rpc.mockResolvedValueOnce({ data: true, error: null });
    await d.recordCandidate!(candidate);
    expect(mocks.rpc).toHaveBeenCalledWith(
      "record_mockup_generation_candidate",
      {
        p_job_id: "51",
        p_lease_token: "lease",
        p_attempt_no: 1,
        p_mode: "DAY",
        p_result: candidate.result,
        p_qa_passed: true,
      },
    );
    mocks.rpc.mockResolvedValueOnce({ data: false, error: null });
    await expect(d.recordCandidate!(candidate)).rejects.toThrow(
      "MOCKUP_CANDIDATE_NOT_RECORDED",
    );
  });
});

describe("cancel generation command persistence", () => {
  it.each(["RUNNING", "MANUAL_REVIEW", "SUCCEEDED"])(
    "only calls the authorized cancellation RPC (%s)",
    async (status) => {
      mocks.rpc.mockResolvedValue({
        data: { id: "9", status, replayed: false },
        error: null,
      });
      const d = await createMockupGenerationServerDependencies();
      expect(
        await d.cancelJob!({
          projectId: "11",
          jobId: "9",
          actorUserId: "actor-1",
          candidateId: "b".repeat(32),
          idempotencyKey: "cancel:9",
          traceId: "trace",
        }),
      ).toMatchObject({ id: "9", status });
      expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith(
        "cancel_mockup_generation",
        {
          p_project_id: "11",
          p_job_id: "9",
          p_actor_user_id: "actor-1",
          p_candidate_id: "b".repeat(32),
          p_idempotency_key: "cancel:9",
          p_trace_id: "trace",
        },
      );
      expect(mocks.upload).not.toHaveBeenCalled();
    },
  );
});
