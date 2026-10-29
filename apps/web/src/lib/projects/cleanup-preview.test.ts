import sharp from "sharp";
import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  createGeminiCleanupPreviewRunner,
  refineGeminiCleanupPreview,
  runGeminiCleanupPreview,
} from "./cleanup-preview";

const sourcePixels = Buffer.from(
  Array.from({ length: 20 * 20 }, (_, index) => {
    const x = index % 20;
    const y = Math.floor(index / 20);
    return x >= 8 && x < 12 && y >= 8 && y < 12
      ? [220, 30, 30, 255]
      : [40, 80, 120, 255];
  }).flat(),
);

async function png(pixels = sourcePixels) {
  return new Uint8Array(
    await sharp(pixels, { raw: { width: 20, height: 20, channels: 4 } })
      .png()
      .toBuffer(),
  );
}

function detectResponse(signs: unknown[]) {
  return new Response(
    JSON.stringify({
      candidates: [
        {
          content: {
            parts: [{ text: JSON.stringify({ signs }) }],
          },
        },
      ],
    }),
    { status: 200 },
  );
}

function sign(confidence = 0.94) {
  return {
    label: "Storefront sign",
    confidence,
    context: "a painted wall above a window",
    polygon: [
      { x: 350, y: 350 },
      { x: 650, y: 350 },
      { x: 650, y: 650 },
      { x: 350, y: 650 },
    ],
  };
}

function signBounds(min: number, max: number, confidence: number) {
  return {
    label: "Outer sign assembly",
    confidence,
    context: "a painted wall above a window",
    polygon: [
      { x: min, y: min },
      { x: max, y: min },
      { x: max, y: max },
      { x: min, y: max },
    ],
  };
}

describe("Gemini Cleanup preview", () => {
  it("preserves a provider HTTP status as a safe diagnostic after failed detection attempts", async () => {
    const fetcher = vi.fn(
      async () => new Response("quota unavailable", { status: 429 }),
    );

    await expect(
      runGeminiCleanupPreview({
        image: await png(),
        mimeType: "image/png",
        config: {
          apiKey: "test-key",
          detectModel: "gemini-detect-test",
          fillModel: "gemini-image-test",
          fetcher,
        },
      }),
    ).rejects.toMatchObject({
      code: "DETECTION_FAILED",
      providerReason: "DETECT_HTTP_429",
    });
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("classifies an untyped Gemini transport failure without returning its message", async () => {
    const fetcher = vi.fn(async () => {
      throw new TypeError("simulated Gemini transport failure");
    });

    const error = await runGeminiCleanupPreview({
      image: await png(),
      mimeType: "image/png",
      config: {
        apiKey: "test-key",
        detectModel: "gemini-detect-test",
        fillModel: "gemini-image-test",
        fetcher,
      },
    }).catch((reason: unknown) => reason);
    expect(error).toMatchObject({
      code: "DETECTION_FAILED",
      providerReason: "DETECT_NETWORK_ERROR",
    });
    expect((error as Error).message).not.toContain(
      "simulated Gemini transport failure",
    );
  });

  it("keeps a fill transport error distinct from a detection transport error", async () => {
    let requestCount = 0;
    const fetcher = vi.fn(async () => {
      requestCount += 1;
      if (requestCount <= 3) return detectResponse([sign()]);
      throw new TypeError("simulated Gemini fill transport failure");
    });

    const error = await runGeminiCleanupPreview({
      image: await png(),
      mimeType: "image/png",
      config: {
        apiKey: "test-key",
        detectModel: "gemini-detect-test",
        fillModel: "gemini-image-test",
        fetcher,
      },
    }).catch((reason: unknown) => reason);

    expect(error).toMatchObject({
      code: "FILL_FAILED",
      providerReason: "FILL_NETWORK_ERROR",
    });
  });

  it("makes one recovery detection only when all parallel Gemini detections fail in transport", async () => {
    const requests: string[] = [];
    const fillPixels = Buffer.from(
      Array.from({ length: 20 * 20 }, () => [40, 80, 120, 255]).flat(),
    );
    const fetcher = vi.fn(async (url: string | URL | Request) => {
      requests.push(String(url));
      if (requests.length <= 3)
        throw new TypeError("simulated transient transport failure");
      if (requests.length === 4) return detectResponse([sign()]);
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: "image/png",
                      data: Buffer.from(await png(fillPixels)).toString(
                        "base64",
                      ),
                    },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 },
      );
    });

    const result = await runGeminiCleanupPreview({
      image: await png(),
      mimeType: "image/png",
      config: {
        apiKey: "test-key",
        detectModel: "gemini-detect-test",
        fillModel: "gemini-image-test",
        fetcher,
      },
    });

    expect(result.detection.label).toBe("Storefront sign");
    expect(requests.slice(0, 4)).toEqual(
      Array(4).fill(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-detect-test:generateContent",
      ),
    );
    expect(requests[4]).toContain("gemini-image-test");
  });

  it("uses three detections, retries a poor fill once, and changes pixels only inside the expanded sign mask", async () => {
    const fillPixels = Buffer.from(
      Array.from({ length: 20 * 20 }, () => [10, 180, 40, 255]).flat(),
    );
    const requests: RequestInit[] = [];
    const fetcher = vi.fn(
      async (_url: string | URL | Request, init?: RequestInit) => {
        requests.push(init ?? {});
        return requests.length <= 3
          ? detectResponse([sign()])
          : new Response(
              JSON.stringify({
                candidates: [
                  {
                    content: {
                      parts: [
                        {
                          inlineData: {
                            mimeType: "image/png",
                            data: Buffer.from(await png(fillPixels)).toString(
                              "base64",
                            ),
                          },
                        },
                      ],
                    },
                  },
                ],
              }),
              { status: 200 },
            );
      },
    );

    const result = await runGeminiCleanupPreview({
      image: await png(),
      mimeType: "image/png",
      config: {
        apiKey: "test-key",
        detectModel: "gemini-detect-test",
        fillModel: "gemini-image-test",
        fetcher,
      },
    });

    expect(requests).toHaveLength(5);
    const detectionRequest = JSON.parse(String(requests[0].body)) as {
      generationConfig: Record<string, unknown>;
    };
    expect(detectionRequest.generationConfig).not.toHaveProperty(
      "thinkingConfig",
    );
    expect(result.detection.label).toBe("Storefront sign");
    expect(result.qa.outsideChangedPixels).toBe(0);
    expect(result.qa.fillAttempts).toBe(2);
    expect(result.qa.withinLimits).toBe(false);
    expect(result.qa).not.toHaveProperty("accepted");
    const retryPrompt = JSON.parse(String(requests[4].body)) as {
      contents: { parts: { text?: string }[] }[];
    };
    expect(retryPrompt.contents[0].parts[2].text).toContain("earlier attempt");
    const output = await sharp(result.png).ensureAlpha().raw().toBuffer();
    const signOffset = (10 * 20 + 10) * 4;
    expect([...output.subarray(signOffset, signOffset + 4)]).not.toEqual([
      220, 30, 30, 255,
    ]);
    for (let y = 0; y < 20; y += 1) {
      for (let x = 0; x < 20; x += 1) {
        if (x >= 5 && x <= 15 && y >= 5 && y <= 15) continue;
        const offset = (y * 20 + x) * 4;
        expect([...output.subarray(offset, offset + 4)]).toEqual([
          40, 80, 120, 255,
        ]);
      }
    }
    expect(result.models).toEqual({
      detect: "gemini-detect-test",
      fill: "gemini-image-test",
    });
  });

  it("stops on an ambiguous detection without making a fill request", async () => {
    const fetcher = vi.fn(async () => detectResponse([sign(0.92), sign(0.89)]));
    await expect(
      runGeminiCleanupPreview({
        image: await png(),
        mimeType: "image/png",
        config: {
          apiKey: "test-key",
          detectModel: "gemini-detect-test",
          fillModel: "gemini-image-test",
          fetcher,
        },
      }),
    ).rejects.toMatchObject({ code: "DETECTION_AMBIGUOUS" });
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("caps each Gemini phase below the end-to-end preview deadline", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    let markStarted!: () => void;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const fetcher = vi.fn(
      (_url: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            "abort",
            () => reject(new DOMException("Aborted", "AbortError")),
            { once: true },
          );
          markStarted();
        }),
    );
    const runPreview = createGeminiCleanupPreviewRunner(
      {
        NODE_ENV: "development",
        CLEANUP_WORKER_ENABLED: "1",
        GEMINI_API_KEY: "test-key",
      },
      fetcher,
    );
    const operation = runPreview(await png(), "image/png", controller.signal);
    let settled = false;
    void operation.then(
      () => {
        settled = true;
      },
      () => {
        settled = true;
      },
    );

    try {
      await started;
      await vi.advanceTimersByTimeAsync(120_000);
      expect(settled).toBe(true);
      await expect(operation).rejects.toMatchObject({
        code: "DETECTION_TIMEOUT",
      });
    } finally {
      controller.abort();
      vi.useRealTimers();
    }
  });

  it("uses v2's widest valid outline and measured-surface fill prompt", async () => {
    const detections = [
      signBounds(350, 650, 0.96),
      signBounds(300, 700, 0.93),
      signBounds(250, 750, 0.91),
    ];
    const requests: RequestInit[] = [];
    const fetcher = vi.fn(
      async (_url: string | URL | Request, init?: RequestInit) => {
        requests.push(init ?? {});
        if (requests.length <= detections.length)
          return detectResponse([detections[requests.length - 1]]);
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      inlineData: {
                        mimeType: "image/png",
                        data: Buffer.from(await png()).toString("base64"),
                      },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 },
        );
      },
    );

    const result = await runGeminiCleanupPreview({
      image: await png(),
      mimeType: "image/png",
      config: {
        apiKey: "test-key",
        detectModel: "gemini-detect-test",
        fillModel: "gemini-image-test",
        fetcher,
      },
    });

    expect(requests.length).toBeGreaterThanOrEqual(4);
    expect(requests.length).toBeLessThanOrEqual(5);
    expect(result.detection).toMatchObject({
      label: "Outer sign assembly",
      confidence: 0.91,
    });
    const detectionBody = JSON.parse(String(requests[0].body)) as {
      contents: { parts: { text?: string }[] }[];
    };
    expect(detectionBody.contents[0].parts[1].text).toContain(
      "faint outer edge of the sign's cast shadow",
    );
    expect(detectionBody.contents[0].parts[1].text).toContain(
      "below the sign's lower edge",
    );
    const fillBody = JSON.parse(String(requests[3].body)) as {
      contents: { parts: { text?: string }[] }[];
    };
    expect(fillBody.contents[0].parts[2].text).toContain("RGB(");
    expect(fillBody.contents[0].parts[2].text).toContain(
      "faint band directly below the sign's lower edge",
    );
    expect(result.qa).toMatchObject({
      outsideChangedPixels: 0,
      withinLimits: true,
    });
    expect(result.qa).not.toHaveProperty("accepted");
    expect(result.qa.fillAttempts).toBe(requests.length - 3);
  });

  it("refines the same detected sign mask without another detection and grows it for residual shadow", async () => {
    const source = await png();
    const fillPixels = Buffer.from(
      Array.from({ length: 20 * 20 }, () => [40, 80, 120, 255]).flat(),
    );
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetcher = vi.fn(
      async (url: string | URL | Request, init?: RequestInit) => {
        calls.push({ url: String(url), init });
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      inlineData: {
                        mimeType: "image/png",
                        data: Buffer.from(await png(fillPixels)).toString(
                          "base64",
                        ),
                      },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 },
        );
      },
    );
    const polygon = [
      { x: 0.4, y: 0.4 },
      { x: 0.6, y: 0.4 },
      { x: 0.6, y: 0.6 },
      { x: 0.4, y: 0.6 },
    ];
    const continuation = {
      imageHash: createHash("sha256").update(source).digest("hex"),
      polygon,
      marginPx: 1,
      detection: {
        label: "Storefront sign",
        confidence: 0.94,
        context: "a painted wall above a window",
      },
      score: { seamJump: 8, toneStep: -5, texture: 0.2 },
    };

    const result = await refineGeminiCleanupPreview({
      image: source,
      mimeType: "image/png",
      config: {
        apiKey: "test-key",
        detectModel: "gemini-detect-test",
        fillModel: "gemini-image-test",
        fetcher,
      },
      continuation,
      goal: "REMOVE_RESIDUAL",
    });

    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every(({ url }) => url.includes("gemini-image-test"))).toBe(
      true,
    );
    expect(result.continuation.polygon).toEqual(polygon);
    expect(result.continuation.marginPx).toBeGreaterThan(continuation.marginPx);
    const prompt = JSON.parse(String(calls[0].init?.body)) as {
      contents: { parts: { text?: string }[] }[];
    };
    expect(prompt.contents[0].parts[2].text).toContain(
      "faint shadow band directly below the sign's lower edge",
    );
    expect(result.qa.outsideChangedPixels).toBe(0);
    const output = await sharp(result.png).ensureAlpha().raw().toBuffer();
    const signOffset = (10 * 20 + 10) * 4;
    expect([...output.subarray(signOffset, signOffset + 4)]).toEqual([
      40, 80, 120, 255,
    ]);
  });

  it("removes a soft shadow band just below the original mask on same-mask refinement", async () => {
    const pixels = Buffer.from(
      Array.from({ length: 20 * 20 }, (_, index) => {
        const x = index % 20;
        const y = Math.floor(index / 20);
        if (x >= 8 && x < 12 && y >= 8 && y < 12) return [220, 30, 30, 255];
        if (x >= 7 && x < 13 && y === 13)
          return [25 + (x % 3), 50 + (x % 3), 75 + (x % 3), 255];
        return [40, 80, 120, 255];
      }).flat(),
    );
    const source = await png(pixels);
    const cleanWall = Buffer.from(
      Array.from({ length: 20 * 20 }, () => [40, 80, 120, 255]).flat(),
    );
    const fill = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: "image/png",
                      data: Buffer.from(await png(cleanWall)).toString(
                        "base64",
                      ),
                    },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 },
      );
    let detectRequests = 0;
    const detectionFetch = vi.fn(async () => {
      detectRequests += 1;
      return detectRequests <= 3
        ? detectResponse([signBounds(400, 600, 0.94)])
        : fill();
    });
    const config = {
      apiKey: "test-key",
      detectModel: "gemini-detect-test",
      fillModel: "gemini-image-test",
    };
    const detected = await runGeminiCleanupPreview({
      image: source,
      mimeType: "image/png",
      config: { ...config, fetcher: detectionFetch },
    });
    const detectionRaw = await sharp(detected.png)
      .ensureAlpha()
      .raw()
      .toBuffer();
    const shadowOffset = (13 * 20 + 10) * 4;
    expect([...detectionRaw.subarray(shadowOffset, shadowOffset + 4)]).toEqual([
      ...pixels.subarray(shadowOffset, shadowOffset + 4),
    ]);

    const refineRequests: string[] = [];
    const refineFetch = vi.fn(async (url: string | URL | Request) => {
      refineRequests.push(String(url));
      return fill();
    });
    const refined = await refineGeminiCleanupPreview({
      image: source,
      mimeType: "image/png",
      config: { ...config, fetcher: refineFetch },
      continuation: detected.continuation,
      goal: "REMOVE_RESIDUAL",
    });
    const refinedRaw = await sharp(refined.png).ensureAlpha().raw().toBuffer();
    expect([
      ...refinedRaw.subarray(shadowOffset, shadowOffset + 4),
    ]).not.toEqual([...pixels.subarray(shadowOffset, shadowOffset + 4)]);
    expect(refined.qa.outsideChangedPixels).toBe(0);
    expect(refineRequests.length).toBeGreaterThan(0);
    expect(
      refineRequests.every((url) => url.includes("gemini-image-test")),
    ).toBe(true);
  });

  it("enables the local preview with a Gemini key without the worker gate", async () => {
    expect(
      createGeminiCleanupPreviewRunner(
        { NODE_ENV: "development", GEMINI_API_KEY: "test-key" },
        vi.fn(),
      ),
    ).toBeTypeOf("function");
  });
});
