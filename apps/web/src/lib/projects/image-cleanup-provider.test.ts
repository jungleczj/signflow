import { describe, expect, it, vi } from "vitest";

import {
  imageCleanupCapability,
  pollFluxFill,
  runFluxFillCleanup,
  submitFluxFill,
} from "./image-cleanup-provider";

describe("image cleanup provider policy", () => {
  it("never presents cleanup as available without both credentials and evaluation approval", () => {
    expect(imageCleanupCapability({})).toEqual({
      available: false,
      code: "AI_CREDENTIAL_MISSING",
      primary: "FLUX Fill",
      fallback: "Gemini Image",
    });
    expect(imageCleanupCapability({ BFL_API_KEY: "secret" })).toMatchObject({
      available: false,
      code: "AI_MODEL_EVALUATION_REQUIRED",
    });
    expect(
      imageCleanupCapability({
        BFL_API_KEY: "secret",
        BFL_FILL_EVALUATED: "1",
      }),
    ).toMatchObject({ available: false, code: "AI_EXECUTOR_DISABLED" });
    expect(
      imageCleanupCapability({
        BFL_API_KEY: "secret",
        BFL_FILL_EVALUATED: "1",
        BFL_CLEANUP_EXECUTOR_ENABLED: "1",
      }),
    ).toMatchObject({ available: false, code: "AI_QA_REQUIRED" });
    expect(
      imageCleanupCapability({
        BFL_API_KEY: "secret",
        BFL_FILL_EVALUATED: "1",
        BFL_CLEANUP_EXECUTOR_ENABLED: "1",
        BFL_CLEANUP_QA_APPROVED: "1",
      }),
    ).toMatchObject({ available: true, code: "READY" });
  });

  it("submits the official FLUX Fill request without leaking the key into the body", async () => {
    const fetcher = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response(
          JSON.stringify({
            id: "job-1",
            polling_url: "https://api.bfl.ai/v1/get_result?id=job-1",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
    );
    const result = await submitFluxFill({
      apiKey: "secret",
      imageBase64: "image",
      maskBase64: "mask",
      prompt: "remove only selected sign",
      fetcher,
    });
    expect(result.id).toBe("job-1");
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.bfl.ai/v1/flux-pro-1.0-fill",
      expect.objectContaining({
        headers: expect.objectContaining({ "x-key": "secret" }),
      }),
    );
    expect(String(fetcher.mock.calls[0]?.[1]?.body)).not.toContain("secret");
  });

  it("uses a finite poll budget and returns the short-lived result for immediate ingestion", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "Pending" }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: "Ready",
            result: { sample: "https://delivery.bfl.ai/result.png" },
          }),
          { status: 200 },
        ),
      );
    const result = await pollFluxFill({
      apiKey: "secret",
      pollingUrl: "https://api.bfl.ai/v1/get_result?id=job-1",
      fetcher,
      wait: async () => undefined,
      maxAttempts: 2,
    });
    expect(result).toBe("https://delivery.bfl.ai/result.png");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("ingests only the allow-listed PNG result and never returns the provider URL", async () => {
    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: "job-1",
            polling_url: "https://api.bfl.ai/v1/get_result?id=job-1",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: "Ready",
            result: { sample: "https://delivery.bfl.ai/result.png" },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(png, {
          status: 200,
          headers: { "content-type": "image/png" },
        }),
      );

    await expect(
      runFluxFillCleanup({
        apiKey: "secret",
        imageBytes: png,
        maskBytes: png,
        fetcher,
        wait: async () => undefined,
      }),
    ).resolves.toEqual(png);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("rejects a provider download that is not a PNG", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: "job-1",
            polling_url: "https://api.bfl.ai/v1/get_result?id=job-1",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: "Ready",
            result: { sample: "https://delivery.bfl.ai/result.png" },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response("not an image", {
          status: 200,
          headers: { "content-type": "text/plain" },
        }),
      );

    await expect(
      runFluxFillCleanup({
        apiKey: "secret",
        imageBytes: new Uint8Array([1]),
        maskBytes: new Uint8Array([2]),
        fetcher,
        wait: async () => undefined,
      }),
    ).rejects.toThrow("FLUX_FILL_DOWNLOAD_INVALID");
  });
});
