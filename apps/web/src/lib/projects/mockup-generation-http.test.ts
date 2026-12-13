import { createHash } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import type { MockupPromptSpec } from "@signflow/vertical-signage";
import {
  handleMockupGenerationRead,
  handleMockupGenerationStart,
  type MockupGenerationHttpDependencies,
} from "./mockup-generation-http";
import {
  submitMockupGeneration,
  refineMockupGenerationJob,
} from "./mockup-generation-client";
import { prepareMockupTextComposition } from "./mockup-text-prepare";

const body = {
  signId: "39",
  photoVersionId: "19",
  cleanupVersionId: "22",
  artworkVersionId: "43",
  spec: {
    signType: "Channel Letters",
    fabrication: "Channel Letters",
    material: "Acrylic",
    mounting: "Flush Mount",
    lighting: "Front-lit",
    face: { enabled: true, color: { source: "CUSTOM", srgb: "#442288" } },
    return: { enabled: true, color: { source: "CUSTOM", srgb: "#111111" } },
    led: { enabled: true, color: { source: "CUSTOM", srgb: "#8855DD" } },
    backer: { enabled: false },
  },
  placement: {
    centerX: 0.5,
    centerY: 0.35,
    widthRatio: 0.3,
    rotationDegrees: 0,
  },
  nightView: true,
};

function deps(): MockupGenerationHttpDependencies {
  return {
    verifiedActorUserId: async () => "user-1",
    startJob: vi.fn(async () => ({
      id: "9",
      status: "QUEUED",
      replayed: false,
    })),
    readJob: vi.fn(async () => ({
      id: "9",
      cleanupVersionId: "22",
      status: "SUCCEEDED" as const,
      dayUrl: "https://example.test/day",
      nightUrl: "https://example.test/night",
      errorCode: null,
    })),
    scheduleJob: vi.fn(),
    traceId: () => "test-trace",
  };
}

function request(value: unknown = body) {
  return new Request(
    "https://signflow.test/api/projects/11/mockup/generation",
    {
      method: "POST",
      headers: { "idempotency-key": "create-mockup-1" },
      body: JSON.stringify(value),
    },
  );
}

describe("mockup generation HTTP", () => {
  it("routes one artwork card from the browser into a frozen start with its expected current job", async () => {
    const d = deps();
    const cardUpdate = {
      kind: "artwork" as const,
      id: body.artworkVersionId,
      expectedCurrentJobId: "8",
    };
    const fetcher = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) =>
      handleMockupGenerationStart(
        new Request(new URL(String(url), "https://signflow.test"), init),
        "11",
        d,
      ),
    );
    await expect(
      submitMockupGeneration(
        {
          ...body,
          projectId: "11",
          idempotencyKey: "card-update-1",
          spec: body.spec as MockupPromptSpec,
          cardUpdate,
        },
        { fetcher },
      ),
    ).resolves.toMatchObject({ jobId: "9", status: "QUEUED" });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(d.startJob).toHaveBeenCalledWith(
      expect.objectContaining({
        command: { ...body, cardUpdate },
        idempotencyKey: "card-update-1",
      }),
    );
    expect(d.scheduleJob).toHaveBeenCalledOnce();
  });

  it.each([
    null,
    { kind: "artwork", id: "43" },
    { kind: "artwork", id: "43", expectedCurrentJobId: 8 },
    { kind: "artwork", id: "43", expectedCurrentJobId: "9223372036854775808" },
    { kind: "artwork", id: "43", expectedCurrentJobId: null, extra: true },
    { kind: "artwork", id: "44", expectedCurrentJobId: null },
    { kind: "text", id: "line-1", expectedCurrentJobId: null },
  ])(
    "rejects an invalid or incompatible card update before enqueueing (%j)",
    async (cardUpdate) => {
      const d = deps();
      const r = await handleMockupGenerationStart(
        request({ ...body, cardUpdate }),
        "11",
        d,
      );
      expect(r.status).toBe(400);
      expect(await r.json()).toMatchObject({
        code: "MOCKUP_CARD_UPDATE_INVALID",
      });
      expect(d.startJob).not.toHaveBeenCalled();
      expect(d.scheduleJob).not.toHaveBeenCalled();
    },
  );

  it("rejects malformed nested text input as a bad spec before accessing its lines", async () => {
    const d = deps();
    const r = await handleMockupGenerationStart(
      request({
        ...body,
        cardUpdate: { kind: "text", id: "line-1", expectedCurrentJobId: "8" },
        placement: { ...body.placement, heightRatio: 0.1 },
        spec: { ...body.spec, composition: {} },
      }),
      "11",
      d,
    );
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ code: "MOCKUP_SPEC_INVALID" });
    expect(d.startJob).not.toHaveBeenCalled();
  });

  it("queues only a matching single frozen text line and rejects mixed card compositions", async () => {
    const d = deps();
    d.verifyTextComposition = vi.fn(async () => {});
    const placement = { ...body.placement, heightRatio: undefined };
    const prepared = await prepareMockupTextComposition({
      photoWidth: 400,
      photoHeight: 300,
      textLines: [
        {
          id: "line-1",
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
          placement,
        },
      ],
      artworkElements: [],
    });
    const command = {
      ...body,
      cardUpdate: { kind: "text", id: "line-1", expectedCurrentJobId: null },
      spec: prepared.spec,
      placement: prepared.placement,
    };
    expect(
      (await handleMockupGenerationStart(request(command), "11", d)).status,
    ).toBe(202);
    expect(d.verifyTextComposition).toHaveBeenCalledOnce();
    expect(d.startJob).toHaveBeenCalledOnce();
    for (const { invalid, code } of [
      {
        invalid: {
          ...command,
          cardUpdate: { ...command.cardUpdate, id: "different" },
        },
        code: "MOCKUP_CARD_UPDATE_INVALID",
      },
      {
        invalid: {
          ...command,
          cardUpdate: {
            ...command.cardUpdate,
            kind: "artwork",
            id: body.artworkVersionId,
          },
        },
        code: "MOCKUP_CARD_UPDATE_INVALID",
      },
      {
        invalid: {
          ...command,
          spec: {
            ...command.spec,
            composition: {
              ...prepared.composition,
              artworkElements: [
                {
                  artworkVersionId: body.artworkVersionId,
                  sourceHash: "a".repeat(64),
                  placement: body.placement,
                  bounds: { x: 0, y: 0, width: 1, height: 1 },
                  spec: body.spec,
                },
              ],
            },
          },
        },
        code: "MOCKUP_CARD_UPDATE_INVALID",
      },
    ]) {
      const r = await handleMockupGenerationStart(request(invalid), "11", d);
      expect(r.status).toBe(400);
      expect(await r.json()).toMatchObject({ code });
    }
    expect(d.verifyTextComposition).toHaveBeenCalledOnce();
    expect(d.startJob).toHaveBeenCalledOnce();
  });

  it("returns a current-job conflict without scheduling another generation", async () => {
    const d = deps();
    d.startJob = vi.fn(async () => {
      throw new Error("MOCKUP_GENERATION_CURRENT_CONFLICT");
    });
    const r = await handleMockupGenerationStart(
      request({
        ...body,
        cardUpdate: {
          kind: "artwork",
          id: body.artworkVersionId,
          expectedCurrentJobId: "8",
        },
      }),
      "11",
      d,
    );
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({
      code: "MOCKUP_GENERATION_CURRENT_CONFLICT",
    });
    expect(d.scheduleJob).not.toHaveBeenCalled();
  });

  it("starts one job for an original photo without a Cleanup version", async () => {
    const d = deps();
    const originalPhoto = { ...body, cleanupVersionId: null };
    const r = await handleMockupGenerationStart(
      request(originalPhoto),
      "11",
      d,
    );
    expect(r.status).toBe(202);
    expect(d.startJob).toHaveBeenCalledWith(
      expect.objectContaining({
        command: originalPhoto,
        dayPrompt: expect.any(String),
      }),
    );
    expect(d.scheduleJob).toHaveBeenCalledOnce();
  });

  it("rejects an omitted Cleanup version instead of silently switching image source", async () => {
    const d = deps();
    const { cleanupVersionId: _ignored, ...withoutSourceChoice } = body;
    const r = await handleMockupGenerationStart(
      request(withoutSourceChoice),
      "11",
      d,
    );
    expect(r.status).toBe(400);
    expect(d.startJob).not.toHaveBeenCalled();
  });

  it("freezes selected spec and queues one background job", async () => {
    const d = deps();
    const r = await handleMockupGenerationStart(request(), "11", d);
    expect(r.status).toBe(202);
    expect(await r.json()).toEqual({
      jobId: "9",
      status: "QUEUED",
      traceId: "test-trace",
    });
    expect(d.startJob).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: "user-1",
        projectId: "11",
        command: body,
        dayPrompt: expect.stringContaining("#442288"),
        nightPrompt: expect.stringContaining("#8855DD"),
        commandHash: expect.stringMatching(/^[0-9a-f]{64}$/),
      }),
    );
    expect(d.scheduleJob).toHaveBeenCalledOnce();
  });

  it("sends changed selected colors as a distinct frozen job input", async () => {
    type StartInput = Parameters<
      MockupGenerationHttpDependencies["startJob"]
    >[0];
    const first = deps();
    const changed = deps();
    const firstInputs: StartInput[] = [];
    const changedInputs: StartInput[] = [];
    const firstStartJob = first.startJob;
    const changedStartJob = changed.startJob;
    first.startJob = async (input) => {
      firstInputs.push(input);
      return firstStartJob(input);
    };
    changed.startJob = async (input) => {
      changedInputs.push(input);
      return changedStartJob(input);
    };
    const changedBody = {
      ...body,
      spec: {
        ...body.spec,
        face: {
          ...body.spec.face,
          color: { source: "CUSTOM" as const, srgb: "#654321" },
        },
      },
    };

    expect(
      (await handleMockupGenerationStart(request(), "11", first)).status,
    ).toBe(202);
    expect(
      (await handleMockupGenerationStart(request(changedBody), "11", changed))
        .status,
    ).toBe(202);

    expect(firstInputs[0]?.command.spec.face.color).toEqual(
      body.spec.face.color,
    );
    expect(changedInputs[0]?.command.spec.face.color).toEqual({
      source: "CUSTOM",
      srgb: "#654321",
    });
    expect(changedInputs[0]?.dayPrompt).toContain("#654321");
    expect(changedInputs[0]?.commandHash).not.toBe(firstInputs[0]?.commandHash);
    expect(first.scheduleJob).toHaveBeenCalledOnce();
    expect(changed.scheduleJob).toHaveBeenCalledOnce();
  });

  it("does not schedule a paid call on idempotent replay", async () => {
    const d = deps();
    d.startJob = vi.fn(async () => ({
      id: "9",
      status: "RUNNING",
      replayed: true,
    }));
    expect((await handleMockupGenerationStart(request(), "11", d)).status).toBe(
      202,
    );
    expect(d.scheduleJob).not.toHaveBeenCalled();
  });

  it("rejects missing auth and malformed spec before persistence", async () => {
    const d = deps();
    d.verifiedActorUserId = async () => null;
    expect((await handleMockupGenerationStart(request(), "11", d)).status).toBe(
      401,
    );
    expect(d.startJob).not.toHaveBeenCalled();
    const e = deps();
    expect(
      (
        await handleMockupGenerationStart(
          request({ ...body, placement: { ...body.placement, widthRatio: 2 } }),
          "11",
          e,
        )
      ).status,
    ).toBe(400);
    expect(e.startJob).not.toHaveBeenCalled();
  });

  it("scopes read to verified actor and project", async () => {
    const d = deps();
    d.readJob = vi.fn(async () => ({
      id: "9",
      cleanupVersionId: "22",
      status: "SUCCEEDED" as const,
      dayUrl: "https://example.test/day",
      nightUrl: "https://example.test/night",
      spec: body.spec as MockupPromptSpec,
      nightView: false,
      artworkVersionId: "43",
      errorCode: null,
    }));
    const r = await handleMockupGenerationRead(
      new Request(
        "https://signflow.test/api/projects/11/mockup/generation?jobId=9",
      ),
      "11",
      d,
    );
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({
      job: {
        spec: body.spec,
        nightView: false,
        artworkVersionId: "43",
      },
    });
    expect(d.readJob).toHaveBeenCalledWith({
      traceId: "test-trace",
      actorUserId: "user-1",
      projectId: "11",
      jobId: "9",
      signId: null,
      photoVersionId: null,
    });
  });

  it("returns null current version without treating a new photo as an error", async () => {
    const d = deps();
    d.readJob = vi.fn(async () => null);
    const r = await handleMockupGenerationRead(
      new Request(
        "https://signflow.test/api/projects/11/mockup/generation?signId=39&photoVersionId=19",
      ),
      "11",
      d,
    );
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ job: null, traceId: "test-trace" });
    expect(d.readJob).toHaveBeenCalledWith({
      traceId: "test-trace",
      actorUserId: "user-1",
      projectId: "11",
      jobId: null,
      signId: "39",
      photoVersionId: "19",
    });
  });

  it("reports an undeployed database RPC without leaking the database response", async () => {
    const d = deps();
    d.startJob = vi.fn(async () => {
      throw new Error("MOCKUP_SCHEMA_NOT_DEPLOYED");
    });
    const started = await handleMockupGenerationStart(request(), "11", d);
    expect(started.status).toBe(503);
    expect(await started.json()).toEqual({
      code: "MOCKUP_SCHEMA_NOT_DEPLOYED",
      traceId: "test-trace",
    });
    expect(d.scheduleJob).not.toHaveBeenCalled();

    d.readJob = vi.fn(async () => {
      throw new Error("MOCKUP_SCHEMA_NOT_DEPLOYED");
    });
    const read = await handleMockupGenerationRead(
      new Request(
        "https://signflow.test/api/projects/11/mockup/generation?jobId=9",
      ),
      "11",
      d,
    );
    expect(read.status).toBe(503);
    expect(await read.json()).toEqual({
      code: "MOCKUP_SCHEMA_NOT_DEPLOYED",
      traceId: "test-trace",
    });
  });

  it.each([
    ["MOCKUP_MODEL_NOT_APPROVED", 503],
    ["MOCKUP_JOB_ALREADY_RUNNING", 409],
    ["MOCKUP_PREVIOUS_RESULT_UNCONFIRMED", 409],
  ])("returns the safe start failure %s", async (code, status) => {
    const d = deps();
    d.startJob = vi.fn(async () => {
      throw new Error(code);
    });
    const started = await handleMockupGenerationStart(request(), "11", d);
    expect(started.status).toBe(status);
    expect(await started.json()).toEqual({ code, traceId: "test-trace" });
    expect(d.scheduleJob).not.toHaveBeenCalled();
  });

  it("logs the failed start stage without actor, prompt, artwork or raw error", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const d = deps();
      d.startJob = vi.fn(async () => {
        throw new Error("MOCKUP_MODEL_NOT_APPROVED");
      });
      await handleMockupGenerationStart(request(), "11", d);
      expect(warning).toHaveBeenCalledWith("mockup.generation.stage", {
        traceId: "test-trace",
        jobId: null,
        stage: "start_rpc",
        status: "failed",
        durationMs: expect.any(Number),
        code: "MOCKUP_MODEL_NOT_APPROVED",
      });
      const logged = JSON.stringify(warning.mock.calls);
      expect(logged).not.toContain("user-1");
      expect(logged).not.toContain("#442288");
      expect(logged).not.toContain("ARTWORK");
    } finally {
      warning.mockRestore();
    }
  });
});

describe("approved daylight background attachment", () => {
  const sourceHash = "b".repeat(64);
  async function png() {
    return sharp({
      create: { width: 24, height: 18, channels: 3, background: "#eeeeee" },
    })
      .png()
      .toBuffer();
  }
  function multipart(
    bytes: Uint8Array,
    command: unknown = { ...body, approvedDayScene: { sourceHash } },
    mimeType = "image/png",
  ) {
    const form = new FormData();
    form.set("command", JSON.stringify(command));
    form.set(
      "approvedDayScene",
      new File([new Uint8Array(bytes).buffer], "approved.png", {
        type: mimeType,
      }),
    );
    return new Request(
      "https://signflow.test/api/projects/11/mockup/generation",
      {
        method: "POST",
        headers: { "idempotency-key": "approved-day-1" },
        body: form,
      },
    );
  }

  it("rejects attaching an approved DAY scene to a card update", async () => {
    const d = deps();
    const r = await handleMockupGenerationStart(
      multipart(new Uint8Array([1]), {
        ...body,
        approvedDayScene: { sourceHash },
        cardUpdate: {
          kind: "artwork",
          id: body.artworkVersionId,
          expectedCurrentJobId: "8",
        },
      }),
      "11",
      d,
    );
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({
      code: "MOCKUP_CARD_UPDATE_INVALID",
    });
    expect(d.startJob).not.toHaveBeenCalled();
  });

  it("authenticates before parsing or decoding an attached image", async () => {
    const d = deps();
    d.verifiedActorUserId = async () => null;
    const r = multipart(new Uint8Array([1, 2]));
    const parse = vi.spyOn(r, "formData");
    expect((await handleMockupGenerationStart(r, "11", d)).status).toBe(401);
    expect(parse).not.toHaveBeenCalled();
    expect(d.startJob).not.toHaveBeenCalled();
  });

  it("derives immutable metadata from validated PNG bytes and binds it to the selected source hash", async () => {
    const d = deps();
    const bytes = await png();
    const r = await handleMockupGenerationStart(multipart(bytes), "11", d);
    expect(r.status).toBe(202);
    expect(d.startJob).toHaveBeenCalledWith(
      expect.objectContaining({
        command: {
          ...body,
          approvedDayScene: {
            hash: createHash("sha256").update(bytes).digest("hex"),
            mimeType: "image/png",
            widthPixels: 24,
            heightPixels: 18,
            sourceHash,
          },
        },
        approvedDaySceneBytes: new Uint8Array(bytes),
      }),
    );
    expect(d.scheduleJob).toHaveBeenCalledOnce();
  });

  it("includes the approved image and source hashes in command identity", async () => {
    const original = deps();
    const attached = deps();
    const otherSource = deps();
    await handleMockupGenerationStart(request(), "11", original);
    await handleMockupGenerationStart(multipart(await png()), "11", attached);
    await handleMockupGenerationStart(
      multipart(await png(), {
        ...body,
        approvedDayScene: { sourceHash: "c".repeat(64) },
      }),
      "11",
      otherSource,
    );
    const hash = (d: MockupGenerationHttpDependencies) =>
      vi.mocked(d.startJob).mock.calls[0]?.[0].commandHash;
    expect(hash(attached)).not.toBe(hash(original));
    expect(hash(otherSource)).not.toBe(hash(attached));
  });

  it.each([
    ["invalid PNG", new Uint8Array([1, 2, 3]), "image/png"],
    ["wrong MIME", new Uint8Array([1, 2, 3]), "image/jpeg"],
    ["empty PNG", new Uint8Array(), "image/png"],
    ["oversized PNG", new Uint8Array(12 * 1024 * 1024 + 1), "image/png"],
  ])("rejects %s before starting a job", async (_label, bytes, mimeType) => {
    const d = deps();
    const r = await handleMockupGenerationStart(
      multipart(bytes, undefined, mimeType),
      "11",
      d,
    );
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(r.status).toBeLessThan(500);
    expect(d.startJob).not.toHaveBeenCalled();
    expect(d.scheduleJob).not.toHaveBeenCalled();
  });

  it("rejects a JPEG disguised as PNG and a truncated PNG with a valid header", async () => {
    const validPng = await png();
    const jpeg = await sharp(validPng).jpeg().toBuffer();
    for (const bytes of [jpeg, validPng.subarray(0, 33)]) {
      const d = deps();
      const r = await handleMockupGenerationStart(multipart(bytes), "11", d);
      expect(r.status).toBe(400);
      expect(d.startJob).not.toHaveBeenCalled();
    }
  });

  it("rejects metadata-only JSON references and missing source binding", async () => {
    for (const req of [
      request({
        ...body,
        approvedDayScene: { hash: "a".repeat(64), sourceHash },
      }),
      multipart(await png(), body),
    ]) {
      const d = deps();
      expect((await handleMockupGenerationStart(req, "11", d)).status).toBe(
        400,
      );
      expect(d.startJob).not.toHaveBeenCalled();
    }
  });

  it("does not schedule when approved-background storage fails", async () => {
    const d = deps();
    d.startJob = vi.fn(async () => {
      throw new Error("MOCKUP_APPROVED_DAY_SCENE_STORE_FAILED");
    });
    const r = await handleMockupGenerationStart(
      multipart(await png()),
      "11",
      d,
    );
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({
      code: "MOCKUP_APPROVED_DAY_SCENE_STORE_FAILED",
    });
    expect(d.scheduleJob).not.toHaveBeenCalled();
  });

  it("resumes a queued replay only after the server has recovered its attachment", async () => {
    const d = deps();
    d.startJob = vi.fn(async () => ({
      id: "9",
      status: "QUEUED",
      replayed: true,
      scheduleRequired: true,
    }));
    expect(
      (await handleMockupGenerationStart(multipart(await png()), "11", d))
        .status,
    ).toBe(202);
    expect(d.scheduleJob).toHaveBeenCalledOnce();
  });
});

describe("wake only a previously authorized queued job", () => {
  const wake = () =>
    new Request(
      "https://signflow.test/api/projects/11/mockup/generation?resume=9",
      {
        method: "POST",
        headers: { "idempotency-key": "resume:9" },
      },
    );
  it.each([
    ["QUEUED", true, 1],
    ["QUEUED", false, 0],
    ["RUNNING", true, 0],
    ["MANUAL_REVIEW", true, 0],
    ["SUCCEEDED", true, 0],
    ["FAILED", true, 0],
  ] as const)(
    "only schedules when %s and the owner can resume (%s)",
    async (status, canResume, times) => {
      const d = deps();
      d.readJob = vi.fn(async () => ({
        id: "9",
        status,
        canResume,
        cleanupVersionId: null,
        dayUrl: null,
        nightUrl: null,
        errorCode: null,
      }));
      const r = await handleMockupGenerationStart(wake(), "11", d);
      expect(r.status).toBe(times ? 202 : 204);
      expect(d.readJob).toHaveBeenCalledWith(
        expect.objectContaining({
          projectId: "11",
          jobId: "9",
          actorUserId: "user-1",
          statusOnly: true,
        }),
      );
      expect(d.scheduleJob).toHaveBeenCalledTimes(times);
      expect(d.startJob).not.toHaveBeenCalled();
    },
  );
  it("does not accept a missing or mismatched job, invalid key or anonymous sender", async () => {
    const d = deps();
    const req = wake();
    req.headers.set("idempotency-key", "wrong");
    expect((await handleMockupGenerationStart(req, "11", d)).status).toBe(400);
    d.readJob = async () => null;
    expect((await handleMockupGenerationStart(wake(), "11", d)).status).toBe(
      404,
    );
    d.readJob = async () => ({
      id: "10",
      canResume: true,
      status: "QUEUED",
      cleanupVersionId: null,
      dayUrl: null,
      nightUrl: null,
      errorCode: null,
    });
    expect((await handleMockupGenerationStart(wake(), "11", d)).status).toBe(
      404,
    );
    d.verifiedActorUserId = async () => null;
    expect((await handleMockupGenerationStart(wake(), "11", d)).status).toBe(
      401,
    );
    expect(d.scheduleJob).not.toHaveBeenCalled();
    expect(d.startJob).not.toHaveBeenCalled();
  });
});

describe("cancel remaining mockup attempts", () => {
  const candidateId = "b".repeat(32);
  const cancel = (
    query = "cancel=9",
    raw = JSON.stringify({ candidateId }),
    key = "cancel:9",
  ) =>
    new Request(
      `https://app.example/api/projects/11/mockup/generation?${query}`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": key },
        body: raw,
      },
    );

  it.each(["RUNNING", "MANUAL_REVIEW", "SUCCEEDED", "FAILED"])(
    "returns the actual review/terminal status %s without scheduling",
    async (status) => {
      const d = deps();
      d.cancelJob = vi.fn(async () => ({
        id: "9",
        status,
        replayed: status !== "MANUAL_REVIEW",
      }));
      const result = await handleMockupGenerationStart(cancel(), "11", d);
      expect(result.status).toBe(200);
      expect(result.headers.get("cache-control")).toBe("private, no-store");
      expect(await result.json()).toEqual({
        jobId: "9",
        status,
        traceId: "test-trace",
      });
      expect(d.cancelJob).toHaveBeenCalledExactlyOnceWith({
        actorUserId: "user-1",
        projectId: "11",
        jobId: "9",
        candidateId,
        idempotencyKey: "cancel:9",
        traceId: "test-trace",
      });
      expect(d.startJob).not.toHaveBeenCalled();
      expect(d.scheduleJob).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["cancel=9&refine=1"],
    ["cancel=9&resume=9"],
    ["cancel=9&cancel=9"],
    ["cancel=0"],
    ["cancel=9", "{"],
    ["cancel=9", "{}"],
    ["cancel=9", JSON.stringify({ candidateId, actorUserId: "spoofed" })],
    ["cancel=9", JSON.stringify({ candidateId: "not-an-id" })],
    ["cancel=9", undefined, ""],
    ["cancel=9", undefined, "bad key"],
  ])(
    "rejects ambiguous or malformed cancellation %j",
    async (query, raw?: string, key?: string) => {
      const d = deps();
      d.cancelJob = vi.fn();
      d.startRefinement = vi.fn();
      const result = await handleMockupGenerationStart(
        cancel(query, raw, key),
        "11",
        d,
      );
      expect(result.status).toBe(400);
      expect(d.cancelJob).not.toHaveBeenCalled();
      expect(d.startRefinement).not.toHaveBeenCalled();
      expect(d.scheduleJob).not.toHaveBeenCalled();
      expect(d.startJob).not.toHaveBeenCalled();
    },
  );

  it("requires an authenticated actor and never accepts an active or unrelated job receipt", async () => {
    const d = deps();
    d.verifiedActorUserId = async () => null;
    d.cancelJob = vi.fn();
    expect((await handleMockupGenerationStart(cancel(), "11", d)).status).toBe(
      401,
    );
    expect(d.cancelJob).not.toHaveBeenCalled();
    d.verifiedActorUserId = async () => "user-1";
    for (const row of [
      { id: "9", status: "QUEUED" },
      { id: "10", status: "MANUAL_REVIEW" },
    ]) {
      d.cancelJob = async () => ({ ...row, replayed: false });
      expect(
        (await handleMockupGenerationStart(cancel(), "11", d)).status,
      ).toBe(500);
    }
    expect(d.scheduleJob).not.toHaveBeenCalled();
  });

  it.each([
    ["MOCKUP_PROJECT_ACCESS_DENIED", 403],
    ["MOCKUP_PREVIEW_INVALID", 409],
    ["MOCKUP_IDEMPOTENCY_CONFLICT", 409],
    ["MOCKUP_SOURCE_STALE", 409],
    ["private RPC response details", 409],
  ] as const)(
    "exposes only safe cancellation failures (%s)",
    async (message, status) => {
      const d = deps();
      d.cancelJob = async () => {
        throw new Error(message);
      };
      const result = await handleMockupGenerationStart(cancel(), "11", d);
      expect(result.status).toBe(status);
      expect(await result.json()).toEqual({
        code: message.startsWith("MOCKUP_") ? message : "MOCKUP_START_FAILED",
        traceId: "test-trace",
      });
      expect(d.scheduleJob).not.toHaveBeenCalled();
    },
  );
});

describe("one paid Refine click", () => {
  const request = (key = "refine-click-1") =>
    new Request(
      "https://app.example/api/projects/11/mockup/generation?refine=9",
      {
        method: "POST",
        headers: { "idempotency-key": key },
      },
    );
  it("uses the authenticated actor and one command without starting a normal three-round job", async () => {
    const d = deps();
    d.startRefinement = vi.fn(async () => ({
      id: "10",
      status: "QUEUED",
      replayed: false,
    }));
    const r = await handleMockupGenerationStart(request(), "11", d);
    expect(r.status).toBe(202);
    expect(await r.json()).toMatchObject({ jobId: "10", status: "QUEUED" });
    expect(d.startRefinement).toHaveBeenCalledExactlyOnceWith({
      actorUserId: "user-1",
      projectId: "11",
      currentJobId: "9",
      idempotencyKey: "refine-click-1",
      traceId: "test-trace",
    });
    expect(d.startJob).not.toHaveBeenCalled();
    expect(d.scheduleJob).toHaveBeenCalledExactlyOnceWith("10", "test-trace");
  });
  it.each(["MOCKUP_ALREADY_QUALIFIED", "MOCKUP_CREDIT_QUOTA_EXCEEDED"])(
    "never schedules an already-qualified or unfunded click (%s)",
    async (code) => {
      const d = deps();
      d.startRefinement = vi.fn(async () => {
        throw new Error(code);
      });
      const r = await handleMockupGenerationStart(request(), "11", d);
      expect(r.status).toBe(code === "MOCKUP_ALREADY_QUALIFIED" ? 409 : 403);
      expect(await r.json()).toMatchObject({ code });
      expect(d.startJob).not.toHaveBeenCalled();
      expect(d.scheduleJob).not.toHaveBeenCalled();
    },
  );
  it("preserves a click key and issues a single POST from the client", async () => {
    const fetcher = vi.fn(async () =>
      Response.json(
        { jobId: "10", status: "QUEUED", traceId: "refine-test" },
        { status: 202 },
      ),
    );
    expect(
      await refineMockupGenerationJob("11", "9", "refine-click-1", { fetcher }),
    ).toMatchObject({ jobId: "10" });
    expect(fetcher).toHaveBeenCalledExactlyOnceWith(
      "/api/projects/11/mockup/generation?refine=9",
      expect.objectContaining({
        method: "POST",
        credentials: "same-origin",
        headers: { "idempotency-key": "refine-click-1" },
      }),
    );
    await expect(
      refineMockupGenerationJob("11", "../../9", "refine-click-1", { fetcher }),
    ).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledOnce();
  });
});

it("routes browser-loaded automatic refinement separately from a paid manual click", async () => {
  const d = deps();
  d.startRefinement = vi.fn(async () => ({
    id: "99",
    status: "QUEUED",
    replayed: false,
  }));
  const response = await handleMockupGenerationStart(
    new Request(
      "https://signflow.test/api/projects/11/mockup/generation?refine=9&automatic=1",
      {
        method: "POST",
        headers: { "idempotency-key": "mockup-auto-refine-9" },
      },
    ),
    "11",
    d,
  );
  expect(response.status).toBe(202);
  expect(d.startRefinement).toHaveBeenCalledWith(
    expect.objectContaining({
      currentJobId: "9",
      automatic: true,
      idempotencyKey: "mockup-auto-refine-9",
    }),
  );
  expect(d.startJob).not.toHaveBeenCalled();
});
