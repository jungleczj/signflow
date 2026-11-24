import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  generateMockupImage,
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
  unitCostMicros: 60_000,
  fallbackMaxUnitCostMicros: 300_000,
};

function fallback(modelId: string, unitCostMicros: number): MockupModelProfile {
  return {
    ...primary,
    routeKey: `image.mockup.generate.fallback.${modelId}`,
    modelId,
    endpoint: `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`,
    unitCostMicros,
  };
}

async function setup(statuses: number[] = [200]) {
  const bytes = await sharp({
    create: { width: 16, height: 12, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  const fetcher = vi.fn(async (_url: Parameters<typeof fetch>[0]) => {
    const status = statuses.shift() ?? 200;
    if (status !== 200) return new Response(null, { status });
    return Response.json({
      candidates: [
        {
          content: {
            parts: [
              {
                inlineData: {
                  mimeType: "image/png",
                  data: bytes.toString("base64"),
                },
              },
            ],
          },
        },
      ],
      usageMetadata: { totalTokenCount: 8 },
    });
  });
  const image = { bytes, mimeType: "image/png" as const };
  return {
    fetcher,
    input: {
      profile: { ...primary },
      apiKey: "fixture-only-key",
      prompt: "Build the selected sign",
      cleanPlate: image,
      artwork: image,
      placementReference: image,
      fetcher,
    },
  };
}

describe("Mockup regeneration keeps the remaining stage budget reserved", () => {
  it("blocks the primary before fetch when its cost exceeds the remaining ceiling", async () => {
    const { input, fetcher } = await setup();
    const costState = { estimatedCostMicros: 100_000, hasUnknownCost: false };
    await expect(
      generateMockupImage({ ...input, costState, costCeilingMicros: 150_000 }),
    ).rejects.toThrow("MOCKUP_PROVIDER_BUDGET_EXHAUSTED");
    expect(fetcher).not.toHaveBeenCalled();
    expect(costState.estimatedCostMicros).toBe(100_000);
  });

  it("allows a known-cost primary at exactly the remaining ceiling", async () => {
    const { input, fetcher } = await setup();
    const costState = { estimatedCostMicros: 100_000, hasUnknownCost: false };
    const result = await generateMockupImage({
      ...input,
      costState,
      costCeilingMicros: 160_000,
    });
    expect(result.usage.totalTokenCount).toBe(8);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(costState.estimatedCostMicros).toBe(160_000);
  });

  it("skips an expensive fallback after 429 and uses an affordable evaluated fallback", async () => {
    const { input, fetcher } = await setup([429, 200]);
    const expensive = fallback("gemini-3.1-flash-image", 120_000);
    const affordable = fallback("gemini-3.1-flash-lite-image", 80_000);
    const costState = { estimatedCostMicros: 100_000, hasUnknownCost: false };
    const result = await generateMockupImage({
      ...input,
      profile: { ...input.profile, fallbackProfiles: [expensive, affordable] },
      costState,
      costCeilingMicros: 200_000,
    });
    expect(result.usage.totalTokenCount).toBe(8);
    expect(fetcher.mock.calls.map(([url]) => String(url))).toEqual([
      primary.endpoint,
      affordable.endpoint,
    ]);
    expect(costState.estimatedCostMicros).toBe(180_000);
  });

  it("never spends the future-stage reserve when every fallback is too expensive", async () => {
    const { input, fetcher } = await setup([429, 200]);
    const costState = { estimatedCostMicros: 100_000, hasUnknownCost: false };
    await expect(
      generateMockupImage({
        ...input,
        profile: {
          ...input.profile,
          fallbackProfiles: [fallback("gemini-3.1-flash-image", 120_000)],
        },
        costState,
        costCeilingMicros: 200_000,
      }),
    ).rejects.toThrow();
    expect(fetcher.mock.calls.map(([url]) => String(url))).toEqual([
      primary.endpoint,
    ]);
    expect(costState.estimatedCostMicros).toBe(100_000);
  });

  it("fails closed before fetch when the primary price is unknown", async () => {
    const { input, fetcher } = await setup();
    await expect(
      generateMockupImage({
        ...input,
        profile: { ...input.profile, unitCostMicros: null },
        costCeilingMicros: 200_000,
      }),
    ).rejects.toThrow("MOCKUP_PROVIDER_BUDGET_EXHAUSTED");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("fails closed before fetch when the primary price is missing", async () => {
    const { input, fetcher } = await setup();
    Reflect.deleteProperty(input.profile, "unitCostMicros");
    await expect(
      generateMockupImage({ ...input, costCeilingMicros: 200_000 }),
    ).rejects.toThrow("MOCKUP_PROVIDER_BUDGET_EXHAUSTED");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("fails closed before fetch when a previous paid attempt has unknown cost", async () => {
    const { input, fetcher } = await setup();
    await expect(
      generateMockupImage({
        ...input,
        costState: { estimatedCostMicros: 0, hasUnknownCost: true },
        costCeilingMicros: 200_000,
      }),
    ).rejects.toThrow("MOCKUP_PROVIDER_BUDGET_EXHAUSTED");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("preserves existing unknown-price primary behavior without a ceiling", async () => {
    const { input, fetcher } = await setup();
    const costState = { estimatedCostMicros: 0, hasUnknownCost: false };
    const result = await generateMockupImage({
      ...input,
      profile: { ...input.profile, unitCostMicros: null },
      costState,
    });
    expect(result.usage.totalTokenCount).toBe(8);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(costState.hasUnknownCost).toBe(true);
  });

  it("preserves the existing registry fallback cap when no runtime ceiling is supplied", async () => {
    const { input, fetcher } = await setup([429, 200]);
    const expensive = fallback("gemini-3.1-flash-image", 120_000);
    const costState = { estimatedCostMicros: 100_000, hasUnknownCost: false };
    await generateMockupImage({
      ...input,
      profile: { ...input.profile, fallbackProfiles: [expensive] },
      costState,
    });
    expect(fetcher.mock.calls.map(([url]) => String(url))).toEqual([
      primary.endpoint,
      expensive.endpoint,
    ]);
    expect(costState.estimatedCostMicros).toBe(220_000);
  });
});
