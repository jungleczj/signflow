import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  handleMockupGenerationRead,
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

import { createMockupGenerationServerDependencies } from "./mockup-generation-server";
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
  mocks.rpc.mockResolvedValue({
    data: { id: "51", organizationId: "7", status: "QUEUED", replayed: false },
    error: null,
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
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith(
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
    expect(mocks.userRpc).not.toHaveBeenCalled();
    expect(mocks.upload).not.toHaveBeenCalled();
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
    mocks.download.mockResolvedValue({
      data: new Blob([new Uint8Array([4])]),
      error: null,
    });
    await expect(d.startJob(input())).rejects.toThrow(
      "MOCKUP_APPROVED_DAY_SCENE_STORE_FAILED",
    );
  });

  it("reports a safe storage failure without a successful start result", async () => {
    mocks.upload.mockRejectedValue(new Error("private storage error"));
    const d = await createMockupGenerationServerDependencies();
    await expect(d.startJob(input())).rejects.toThrow(
      "MOCKUP_APPROVED_DAY_SCENE_STORE_FAILED",
    );
  });

  it("allows a queued replay to resume after recovering the attachment", async () => {
    mocks.rpc.mockResolvedValue({
      data: { id: "51", organizationId: "7", status: "QUEUED", replayed: true },
      error: null,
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
    expect(
      (await loadMockupGenerationJob("11", "51", { fetcher })).job
        .cardTextLines,
    ).toEqual([line]);
    expect(
      (await loadMockupGenerationJob("11", "51", { fetcher })).job
        .cardTextGeometry,
    ).toEqual(responseJob.cardTextGeometry);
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
      },
      error: null,
    });
    const { job } = await loadMockupGenerationJob("11", "51", { fetcher });
    expect(job.dayUrl).toBe("https://storage.example/day.png");
    expect(job.cardTextLines).toBeUndefined();
    expect(job.cardTextArtworkVersionIds).toBeUndefined();
    expect(job.cardTextGeometry).toBeUndefined();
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
