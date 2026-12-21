import { afterEach, describe, expect, it, vi } from "vitest";
import {
  loadMockupWorkspace,
  uploadProjectAsset,
  uploadProjectAssetWithResult,
} from "./mockup-client";

describe("loadMockupWorkspace", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("fails visibly when the read request never returns", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn<typeof fetch>(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            "abort",
            () => reject(new DOMException("Aborted", "AbortError")),
            { once: true },
          );
        }),
    );
    vi.stubGlobal("fetch", fetcher);

    const operation = loadMockupWorkspace("11");
    let errorMessage: string | null = null;
    void operation.catch((error: unknown) => {
      errorMessage = error instanceof Error ? error.message : String(error);
    });
    await vi.advanceTimersByTimeAsync(30_000);

    expect(errorMessage).toBe("MOCKUP_WORKSPACE_TIMEOUT");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
  });

  it("requests all thumbnails but only the selected photo's display URLs", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({ workspace: {
      projectId: "41", organizationId: "7", signs: [],
    } }));
    vi.stubGlobal("fetch", fetcher);
    await loadMockupWorkspace("41", { selectedDisplay: { signId: "12", photoId: "72" } });
    expect(fetcher.mock.calls[0]?.[1]?.headers).toEqual({
      "x-mockup-display-scope": "selected", "x-mockup-sign-id": "12", "x-mockup-photo-id": "72",
    });
  });

  it("sends artwork upload with its selected photo version", async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json({ assetVersionId: "93" }, { status: 201 }),
    );
    vi.stubGlobal("fetch", fetcher);

    await expect(
      uploadProjectAsset({
        projectId: "41",
        signId: "12",
        photoVersionId: "72",
        kind: "ARTWORK",
        file: new File(["<svg></svg>"], "logo.svg", {
          type: "image/svg+xml",
        }),
      }),
    ).resolves.toBe("93");

    const body = fetcher.mock.calls[0]?.[1]?.body;
    expect(body).toBeInstanceOf(FormData);
    expect((body as FormData).get("photoVersionId")).toBe("72");
    expect((body as FormData).get("mode")).toBe("replace");
  });

  it("sends Add Another as append for only the selected photo", async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json({ assetVersionId: "94" }, { status: 201 }),
    );
    vi.stubGlobal("fetch", fetcher);
    await uploadProjectAsset({
      projectId: "41",
      signId: "12",
      photoVersionId: "73",
      kind: "ARTWORK",
      mode: "append",
      file: new File(["<svg></svg>"], "logo.svg", {
        type: "image/svg+xml",
      }),
    });
    const body = fetcher.mock.calls[0]?.[1]?.body as FormData;
    expect(body.get("photoVersionId")).toBe("73");
    expect(body.get("mode")).toBe("append");
  });

  it("sends the expected generation and target artwork for assignment-only crop replacement", async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json(
        { assetVersionId: "95", assignmentId: "7:41:12:73:95" },
        { status: 201 },
      ),
    );
    vi.stubGlobal("fetch", fetcher);

    await uploadProjectAsset({
      projectId: "41",
      signId: "12",
      photoVersionId: "73",
      kind: "ARTWORK",
      mode: "replace-assignment",
      replaceArtworkVersionId: "94",
      expectedCurrentGenerationId: "805",
      file: new File(["<svg></svg>"], "cropped.svg", {
        type: "image/svg+xml",
      }),
    });

    const body = fetcher.mock.calls[0]?.[1]?.body as FormData;
    expect(body.get("mode")).toBe("replace-assignment");
    expect(body.get("replaceArtworkVersionId")).toBe("94");
    expect(body.get("expectedCurrentGenerationId")).toBe("805");
  });

  it("returns server asset metadata and reuses a crop-save idempotency key", async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json(
        {
          assetVersionId: "96",
          assetHash: "c".repeat(64),
          widthPixels: 240,
          heightPixels: 120,
          kind: "ARTWORK",
          replayed: true,
          assignmentId: "7:41:12:73:96",
        },
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetcher);
    const input = {
      projectId: "41",
      signId: "12",
      photoVersionId: "73",
      kind: "ARTWORK" as const,
      mode: "replace-assignment" as const,
      expectedCurrentGenerationId: "805",
      replaceArtworkVersionId: "94",
      idempotencyKey: `crop:41:12:73:94:805:${"c".repeat(64)}`,
      file: new File(["edited"], "cropped.png", { type: "image/png" }),
    };

    await expect(
      uploadProjectAssetWithResult(
        input as Parameters<typeof uploadProjectAssetWithResult>[0],
      ),
    ).resolves.toEqual({
      assetVersionId: "96",
      assetHash: "c".repeat(64),
      contentType: "image/png",
      widthPixels: 240,
      heightPixels: 120,
      replayed: true,
      assignmentId: "7:41:12:73:96",
    });
    expect(fetcher.mock.calls[0]?.[1]?.headers).toMatchObject({
      "idempotency-key": input.idempotencyKey,
    });
  });

  it("sends an explicit null generation expectation when no current 3D exists", async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json({ assetVersionId: "95" }, { status: 201 }),
    );
    vi.stubGlobal("fetch", fetcher);

    await uploadProjectAsset({
      projectId: "41",
      signId: "12",
      photoVersionId: "73",
      kind: "ARTWORK",
      expectedCurrentGenerationId: null,
      file: new File(["<svg></svg>"], "logo.svg", {
        type: "image/svg+xml",
      }),
    });

    const body = fetcher.mock.calls[0]?.[1]?.body as FormData;
    expect(body.get("expectedCurrentGenerationId")).toBe("");
  });

  it("preserves the safe database rejection code for assignment conflicts", async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json(
        {
          code: "PROJECT_ASSET_RECORD_FAILED",
          databaseCode: "MOCKUP_GENERATION_CURRENT_CONFLICT",
          traceId: "trace-crop-conflict",
        },
        { status: 500 },
      ),
    );
    vi.stubGlobal("fetch", fetcher);

    await expect(
      uploadProjectAssetWithResult({
        projectId: "41",
        signId: "12",
        photoVersionId: "73",
        kind: "ARTWORK",
        mode: "replace-assignment",
        expectedCurrentGenerationId: "805",
        replaceArtworkVersionId: "94",
        idempotencyKey: "crop-save-same-content",
        file: new File(["edited"], "cropped.png", { type: "image/png" }),
      }),
    ).rejects.toThrow(
      "PROJECT_ASSET_RECORD_FAILED (MOCKUP_GENERATION_CURRENT_CONFLICT) · Trace trace-crop-conflict",
    );
  });

  it("replays an uncertain crop upload with the same idempotency key", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(
        Response.json(
          { assetVersionId: "96", replayed: true },
          { status: 200 },
        ),
      );
    vi.stubGlobal("fetch", fetcher);
    const input = {
      projectId: "41",
      signId: "12",
      photoVersionId: "73",
      kind: "ARTWORK" as const,
      mode: "replace-assignment" as const,
      expectedCurrentGenerationId: "805",
      replaceArtworkVersionId: "94",
      idempotencyKey: "crop-save-stable-replay-key",
      file: new File(["edited"], "cropped.png", { type: "image/png" }),
    };

    await expect(uploadProjectAssetWithResult(input)).rejects.toThrow(
      "Failed to fetch",
    );
    await expect(uploadProjectAssetWithResult(input)).resolves.toMatchObject({
      assetVersionId: "96",
      replayed: true,
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(
      fetcher.mock.calls.map(
        ([, init]) =>
          (init?.headers as Record<string, string>)["idempotency-key"],
      ),
    ).toEqual(["crop-save-stable-replay-key", "crop-save-stable-replay-key"]);
  });
});

it("does not apply a different project's generation permission or workspace", async () => {
  const fetcher: typeof fetch = async () => Response.json({
    workspace: { projectId: "11", organizationId: "7", signs: [] },
    capabilities: { generateMockups: true },
  });
  await expect(loadMockupWorkspace("11", { fetcher })).resolves.toMatchObject({
    canGenerateMockups: true,
  });
  await expect(loadMockupWorkspace("12", { fetcher })).rejects.toThrow("MOCKUP_PROJECT_MISMATCH");
});
