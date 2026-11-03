import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  generateMockupImage,
  type MockupModelProfile,
  type MockupProviderImage,
} from "./mockup-generation-provider";

const profile: MockupModelProfile = {
  routeKey: "image.mockup.generate",
  provider: "GOOGLE",
  modelId: "gemini-3.1-flash-image",
  status: "APPROVED",
  evaluatedAt: "2026-10-30T00:00:00Z",
  endpoint:
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-image:generateContent",
  timeoutMs: 1_000,
  maxInputBytes: 1_000_000,
  maxOutputBytes: 1_000_000,
  unitCostMicros: 500_000,
};

async function image(): Promise<MockupProviderImage> {
  return {
    bytes: new Uint8Array(
      await sharp({
        create: { width: 32, height: 24, channels: 3, background: "#ffffff" },
      })
        .png()
        .toBuffer(),
    ),
    mimeType: "image/png",
  };
}

async function input(fetcher: typeof fetch) {
  const source = await image();
  return {
    profile,
    apiKey: "test-key",
    prompt: "Create the selected sign",
    cleanPlate: source,
    artwork: source,
    placementReference: source,
    fetcher,
  } as const;
}

describe("Gemini mockup image provider", () => {
  it("submits the frozen prompt and three images to the approved route", async () => {
    const source = await image();
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: "image/png",
                      data: Buffer.from(source.bytes).toString("base64"),
                    },
                  },
                ],
              },
            },
          ],
          usageMetadata: { promptTokenCount: 10, totalTokenCount: 12 },
        }),
    );
    const result = await generateMockupImage(
      await input(fetcher as typeof fetch),
    );
    expect(result.bytes).toEqual(source.bytes);
    expect(result.usage).toEqual({ promptTokenCount: 10, totalTokenCount: 12 });
    const [url, request] = fetcher.mock.calls[0];
    expect(String(url)).toBe(profile.endpoint);
    expect(request?.headers).toEqual(
      expect.objectContaining({ "x-goog-api-key": "test-key" }),
    );
    const payload = JSON.parse(String(request?.body));
    expect(payload.contents[0].parts).toEqual([
      { text: "Create the selected sign" },
      { text: "CLEAN_PLATE image:" },
      { inlineData: { mimeType: "image/png", data: expect.any(String) } },
      { text: "ARTWORK image:" },
      { inlineData: { mimeType: "image/png", data: expect.any(String) } },
      { text: "PLACEMENT_REFERENCE image:" },
      { inlineData: { mimeType: "image/png", data: expect.any(String) } },
    ]);
  });

  it("submits prompts longer than 12,000 characters without modifying them", async () => {
    const source = await image();
    const fetcher = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: Buffer.from(source.bytes).toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      }),
    );
    const prompt = "x".repeat(12_001);

    await generateMockupImage({
      ...(await input(fetcher as typeof fetch)),
      prompt,
    });

    const payload = JSON.parse(String(fetcher.mock.calls[0][1]?.body));
    expect(payload.contents[0].parts[0]).toEqual({ text: prompt });
  });

  it("labels the optional latest render after the frozen reference images", async () => {
    const source = await image();
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: "image/png",
                      data: Buffer.from(source.bytes).toString("base64"),
                    },
                  },
                ],
              },
            },
          ],
        }),
    );
    await generateMockupImage({
      ...(await input(fetcher as typeof fetch)),
      currentRender: source,
    });
    const payload = JSON.parse(String(fetcher.mock.calls[0][1]?.body));
    expect(payload.contents[0].parts.slice(-2)).toEqual([
      { text: "CURRENT_RENDER image:" },
      { inlineData: { mimeType: "image/png", data: expect.any(String) } },
    ]);
  });

  it("rejects unapproved or wrong-endpoint profiles before a paid request", async () => {
    const fetcher = vi.fn(async () => Response.json({}));
    const base = await input(fetcher as typeof fetch);
    await expect(
      generateMockupImage({
        ...base,
        profile: {
          ...profile,
          status: "DISABLED",
        } as unknown as MockupModelProfile,
      }),
    ).rejects.toThrow("MOCKUP_MODEL_NOT_APPROVED");
    await expect(
      generateMockupImage({
        ...base,
        profile: { ...profile, endpoint: "https://example.test/steal" },
      }),
    ).rejects.toThrow("MOCKUP_MODEL_ENDPOINT_INVALID");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("allows the pending candidate route for result QA after generation", async () => {
    const source = await image();
    const fetcher = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: Buffer.from(source.bytes).toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      }),
    );
    await expect(
      generateMockupImage({
        ...(await input(fetcher as typeof fetch)),
        profile: {
          ...profile,
          modelId: "gemini-nano-banana-2.1",
          status: "PENDING_EVALUATION",
          evaluatedAt: null,
          endpoint:
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent",
        },
      }),
    ).resolves.toMatchObject({ bytes: source.bytes });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("does not use a different pending model as a candidate", async () => {
    const fetcher = vi.fn(async () => Response.json({}));
    await expect(
      generateMockupImage({
        ...(await input(fetcher as typeof fetch)),
        profile: {
          ...profile,
          status: "PENDING_EVALUATION",
          evaluatedAt: null,
        },
      }),
    ).rejects.toThrow("MOCKUP_MODEL_NOT_APPROVED");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("classifies provider rate limiting and malformed output without exposing body", async () => {
    const rateLimited = vi.fn(
      async () => new Response("sensitive provider body", { status: 429 }),
    );
    await expect(
      generateMockupImage(await input(rateLimited as typeof fetch)),
    ).rejects.toThrow("MOCKUP_PROVIDER_RATE_LIMITED");
    const malformed = vi.fn(async () => Response.json({ candidates: [] }));
    await expect(
      generateMockupImage(await input(malformed as typeof fetch)),
    ).rejects.toThrow("MOCKUP_PROVIDER_OUTPUT_INVALID");
  });

  it("aborts a slow provider request after the configured timeout", async () => {
    const waiting = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit): Promise<Response> =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("aborted", "AbortError"));
          });
        }),
    );
    const base = await input(waiting as typeof fetch);
    await expect(
      generateMockupImage({
        ...base,
        profile: { ...profile, timeoutMs: 5 },
      }),
    ).rejects.toThrow("MOCKUP_PROVIDER_TIMEOUT");
    expect(waiting).toHaveBeenCalledOnce();
  });

  it("aborts a response that stalls while streaming its image body", async () => {
    const streaming = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) => {
        const body = new ReadableStream({
          start(controller) {
            init?.signal?.addEventListener("abort", () => {
              controller.error(new DOMException("aborted", "AbortError"));
            });
          },
        });
        return new Response(body, { status: 200 });
      },
    );
    const base = await input(streaming as typeof fetch);
    await expect(
      generateMockupImage({
        ...base,
        profile: { ...profile, timeoutMs: 5 },
      }),
    ).rejects.toThrow("MOCKUP_PROVIDER_TIMEOUT");
  });
});
