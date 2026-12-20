import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  generateMockupImage,
  generateSceneRelightImage,
  type MockupModelProfile,
} from "./mockup-generation-provider";

const primary: MockupModelProfile = {
  routeKey: "image.mockup.generate",
  provider: "GOOGLE",
  modelId: "gemini-nano-banana-2.1",
  status: "APPROVED",
  evaluatedAt: "2026-11-01T00:00:00Z",
  endpoint:
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent",
  timeoutMs: 1_000,
  maxInputBytes: 1_000_000,
  maxOutputBytes: 1_000_000,
  unitCostMicros: 100_000,
};
const fallback = (modelId: string): MockupModelProfile => ({
  ...primary,
  routeKey: `image.mockup.generate.fallback.${modelId}`,
  modelId,
  endpoint: `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`,
});
const first = fallback("gemini-3.1-flash-image");
const second = fallback("gemini-3.1-flash-lite-image");

async function setup(statuses: number[]) {
  const bytes = new Uint8Array(
    await sharp({
      create: { width: 32, height: 24, channels: 3, background: "white" },
    })
      .png()
      .toBuffer(),
  );
  const endpoints: string[] = [];
  const fetcher: typeof fetch = async (url) => {
    endpoints.push(String(url));
    const status = statuses.shift() ?? 200;
    return status === 200
      ? Response.json({
          candidates: [
            {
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
            promptTokenCount: 3,
            candidatesTokenCount: 5,
            totalTokenCount: 8,
          },
        })
      : new Response("private provider details", { status });
  };
  const image = { bytes, mimeType: "image/png" as const };
  return {
    bytes,
    endpoints,
    input: {
      profile: {
        ...primary,
        fallbackMaxUnitCostMicros: 220_000,
        fallbackProfiles: [first, second],
      },
      apiKey: "fixture-only-key",
      prompt: "Build the selected sign",
      cleanPlate: image,
      artwork: image,
      placementReference: image,
      fetcher,
    },
  };
}

describe("SignFlow image quota fallback", () => {
  it("accounts for a prior scene request before choosing an affordable sign fallback", async () => {
    const { input, endpoints } = await setup([200, 429, 200]);
    const costState = { estimatedCostMicros: 0, hasUnknownCost: false };
    const prepared = {
      ...input,
      costState,
      profile: {
        ...input.profile,
        fallbackProfiles: [{ ...first, unitCostMicros: 150_000 }, second],
      },
    };
    await generateSceneRelightImage(prepared);
    const result = await generateMockupImage(prepared);
    expect(result.usage.totalTokenCount).toBe(8);
    expect(endpoints).toEqual([
      primary.endpoint,
      primary.endpoint,
      second.endpoint,
    ]);
    expect(costState.estimatedCostMicros).toBe(200_000);
  });

  it("does not spend on an automatic fallback after a prior success with unknown cost", async () => {
    const { input, endpoints } = await setup([429, 200]);
    await expect(
      generateMockupImage({
        ...input,
        costState: {
          estimatedCostMicros: 0,
          hasUnknownCost: true,
        },
      }),
    ).rejects.toThrow("MOCKUP_PROVIDER_RATE_LIMITED");
    expect(endpoints).toEqual([primary.endpoint]);
  });

  it("keeps the primary first and does not call backups after success", async () => {
    const { input, endpoints, bytes } = await setup([200]);
    const result = await generateMockupImage(input);
    expect(result.bytes).toEqual(bytes);
    expect(endpoints).toEqual([primary.endpoint]);
    expect(input.profile.modelId).toBe(primary.modelId);
  });

  it("advances across two rate-limited image models and returns the third image with actual usage", async () => {
    const { input, endpoints, bytes } = await setup([429, 429, 200]);
    const attempts: unknown[] = [];
    const result = await generateMockupImage({
      ...input,
      onAttempt: (attempt) => attempts.push(attempt),
    });
    expect(result.bytes).toEqual(bytes);
    expect(result.usage.totalTokenCount).toBe(8);
    expect(endpoints).toEqual([
      primary.endpoint,
      first.endpoint,
      second.endpoint,
    ]);
    expect(attempts).toMatchObject([
      {
        modelId: primary.modelId,
        status: "RATE_LIMITED",
        httpStatus: 429,
        estimatedCostMicros: null,
      },
      { modelId: first.modelId, status: "RATE_LIMITED", httpStatus: 429 },
      {
        modelId: second.modelId,
        status: "SUCCEEDED",
        usage: { totalTokenCount: 8 },
        estimatedCostMicros: 100_000,
      },
    ]);
    expect(JSON.stringify(attempts)).not.toMatch(
      /fixture-only-key|private provider details|https:/,
    );
  });

  it("shares quota state across scene, DAY and NIGHT calls without changing the next job's primary", async () => {
    const { input, endpoints } = await setup([429, 200, 200, 200]);
    const routingState = { rateLimitedModelIds: new Set<string>() };
    await generateSceneRelightImage({ ...input, routingState });
    await generateMockupImage({ ...input, routingState });
    await generateMockupImage(input);
    expect(endpoints).toEqual([
      primary.endpoint,
      first.endpoint,
      first.endpoint,
      primary.endpoint,
    ]);
  });

  it("never sends pending, unevaluated, unknown-cost or over-budget backups", async () => {
    const invalid = [
      { ...first, status: "PENDING_EVALUATION" as const, evaluatedAt: null },
      { ...first, evaluatedAt: null },
      { ...first, unitCostMicros: null },
      { ...first, unitCostMicros: 220_001 },
    ];
    for (const profile of invalid) {
      const { input, endpoints } = await setup([429, 200]);
      const result = await generateMockupImage({
        ...input,
        profile: { ...input.profile, fallbackProfiles: [profile, second] },
      });
      expect(result.usage.totalTokenCount).toBe(8);
      expect(endpoints).toEqual([primary.endpoint, second.endpoint]);
    }
  });

  it("attempts each distinct model once and stops after all quotas are exhausted", async () => {
    const { input, endpoints } = await setup([429, 429, 429]);
    await expect(
      generateMockupImage({
        ...input,
        profile: {
          ...input.profile,
          fallbackProfiles: [primary, first, first],
        },
      }),
    ).rejects.toThrow("MOCKUP_PROVIDER_RATE_LIMITED");
    expect(endpoints).toEqual([primary.endpoint, first.endpoint]);
  });

  it.each([400, 402, 403, 500, 503])(
    "does not switch after HTTP %s",
    async (status) => {
      const { input, endpoints } = await setup([status, 200]);
      await expect(generateMockupImage(input)).rejects.toThrow();
      expect(endpoints).toEqual([primary.endpoint]);
    },
  );

  it("does not switch after ambiguous transport or malformed output failures", async () => {
    for (const fetcher of [
      async () => {
        throw new TypeError("connection lost");
      },
      async () => Response.json({ candidates: [] }),
    ]) {
      const { input } = await setup([]);
      const transport = vi.fn(fetcher);
      await expect(
        generateMockupImage({ ...input, fetcher: transport }),
      ).rejects.toThrow();
      expect(transport).toHaveBeenCalledOnce();
    }
  });

  it("does not reset the stage deadline when a rate-limited response arrives late", async ({
    onTestFinished,
  }) => {
    const { input } = await setup([]);
    vi.useFakeTimers({ now: Date.parse("2026-12-20T00:00:00Z") });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const transport = vi.fn(async () => {
      vi.advanceTimersByTime(25);
      return new Response(null, { status: 429 });
    });
    await expect(
      generateMockupImage({
        ...input,
        profile: { ...input.profile, timeoutMs: 5 },
        fetcher: transport,
      }),
    ).rejects.toThrow("MOCKUP_PROVIDER_TIMEOUT");
    expect(transport).toHaveBeenCalledOnce();
  });

  it("rejects a selected fallback's unsafe endpoint before sending credentials", async () => {
    const { input, endpoints } = await setup([429, 200]);
    await expect(
      generateMockupImage({
        ...input,
        profile: {
          ...input.profile,
          fallbackProfiles: [
            { ...first, endpoint: "https://example.test/steal" },
          ],
        },
      }),
    ).rejects.toThrow("MOCKUP_MODEL_ENDPOINT_INVALID");
    expect(endpoints).toEqual([primary.endpoint]);
  });
});
