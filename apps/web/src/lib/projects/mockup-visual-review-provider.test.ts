import { createHash } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  reviewMockupCandidate,
  type MockupVisualReviewInput,
  type MockupVisualReviewProfile,
} from "./mockup-visual-review-provider";

const hash = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");

const schema = {
  type: "OBJECT",
  properties: {
    verdict: { type: "STRING", enum: ["PASS", "REJECT", "UNCERTAIN"] },
    confidence: { type: "NUMBER" },
    checks: { type: "OBJECT" },
  },
  required: ["verdict", "confidence", "checks"],
};

const profile: MockupVisualReviewProfile = {
  routeKey: "image.mockup.visual_review",
  provider: "GOOGLE",
  modelId: "gemini-review-test",
  status: "APPROVED",
  evaluatedAt: "2026-11-20T00:00:00Z",
  endpoint:
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-review-test:generateContent",
  promptTemplate:
    "Inspect these frozen source and generated sign images. Return the requested checks.",
  outputSchema: schema,
  timeoutMs: 1000,
  maxInputBytes: 1_000_000,
  maxOutputBytes: 10_000,
  maxOutputTokens: 1024,
  unitCostMicros: 30_000,
};

const passingChecks = {
  artworkIdentity: "PASS",
  oldSignRemoved: "PASS",
  dayLightsOff: "PASS",
  nightSignPresent: "PASS",
  sceneConsistency: "PASS",
  returnAppearance: "PASS",
};

async function fixture() {
  const cleanPlate = new Uint8Array(
    await sharp({
      create: { width: 64, height: 48, channels: 3, background: "#dadada" },
    })
      .png()
      .toBuffer(),
  );
  const artwork = new Uint8Array(
    await sharp({
      create: { width: 16, height: 8, channels: 3, background: "#d12a2a" },
    })
      .png()
      .toBuffer(),
  );
  const day = new Uint8Array(
    await sharp({
      create: { width: 64, height: 48, channels: 3, background: "#f4f4f4" },
    })
      .png()
      .toBuffer(),
  );
  const night = new Uint8Array(
    await sharp({
      create: { width: 64, height: 48, channels: 3, background: "#555555" },
    })
      .png()
      .toBuffer(),
  );
  const input: MockupVisualReviewInput = {
    profile,
    apiKey: "unit-test-key",
    cleanPlate,
    artwork,
    day,
    night,
    hashes: {
      cleanPlate: hash(cleanPlate),
      artwork: hash(artwork),
      day: hash(day),
      night: hash(night),
    },
    spec: {
      signType: "Channel Letters",
      fabrication: "Channel Letters",
      material: "Acrylic",
      mounting: "Flush Mount",
      lighting: "Halo",
      face: { enabled: true, color: { source: "CUSTOM", srgb: "#a12bb1" } },
      return: { enabled: true, color: { source: "CUSTOM", srgb: "#eeeeee" } },
      led: { enabled: true, color: { source: "CUSTOM", srgb: "#da2b2b" } },
      backer: { enabled: false },
    },
    placement: {
      centerX: 0.5,
      centerY: 0.5,
      widthRatio: 0.25,
      rotationDegrees: 0,
    },
  };
  return input;
}

function response(
  answer: Record<string, unknown> = {
    verdict: "PASS",
    confidence: 0.99,
    checks: passingChecks,
  },
) {
  return Response.json({
    candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }],
    usageMetadata: {
      promptTokenCount: 100,
      candidatesTokenCount: 20,
      totalTokenCount: 120,
      ignoredString: "do not retain",
    },
  });
}

describe("mockup visual review provider", () => {
  it("sends bounded image evidence and returns an auditable passing result", async () => {
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) => response(),
    );
    const input = await fixture();
    const result = await reviewMockupCandidate({
      ...input,
      fetcher: fetcher as typeof fetch,
    });

    expect(result).toMatchObject({
      verdict: "PASS",
      confidence: 0.99,
      checks: passingChecks,
      routeKey: "image.mockup.visual_review",
      modelId: profile.modelId,
      inputHash: expect.stringMatching(/^[0-9a-f]{64}$/),
      outputHash: expect.stringMatching(/^[0-9a-f]{64}$/),
      usage: {
        promptTokenCount: 100,
        candidatesTokenCount: 20,
        totalTokenCount: 120,
      },
      estimatedCostMicros: 30_000,
      elapsedMs: expect.any(Number),
    });
    const [url, options] = fetcher.mock.calls[0]!;
    expect(url).toBe(profile.endpoint);
    const body = JSON.parse(String(options?.body));
    expect(body.generationConfig).toEqual({
      temperature: 0,
      maxOutputTokens: profile.maxOutputTokens,
      responseMimeType: "application/json",
      responseSchema: schema,
    });
    expect(body.contents[0].parts).toHaveLength(9);
    expect(body.contents[0].parts[0].text).toContain("#eeeeee");
    expect(body.contents[0].parts[1]).toEqual({ text: "CLEAN_PLATE:" });
    expect(body.contents[0].parts[2].inlineData.mimeType).toBe("image/jpeg");
    expect(body.contents[0].parts[7]).toEqual({ text: "NIGHT_CANDIDATE:" });
  });

  it("does not make a model request for a route without fixed evaluation approval", async () => {
    const fetcher = vi.fn(async () => response());
    const input = await fixture();
    await expect(
      reviewMockupCandidate({
        ...input,
        profile: {
          ...profile,
          status: "PENDING_EVALUATION",
          evaluatedAt: null,
        },
        fetcher: fetcher as typeof fetch,
      }),
    ).rejects.toThrow("MOCKUP_REVIEW_MODEL_NOT_APPROVED");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("does not certify multi-element artwork from a single reference image", async () => {
    const fetcher = vi.fn(async () => response());
    const input = await fixture();
    await expect(
      reviewMockupCandidate({
        ...input,
        spec: { ...input.spec, composition: {} as never },
        fetcher: fetcher as typeof fetch,
      }),
    ).rejects.toThrow("MOCKUP_REVIEW_COMPOSITION_UNSUPPORTED");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects an image hash mismatch before sending source bytes", async () => {
    const fetcher = vi.fn(async () => response());
    const input = await fixture();
    await expect(
      reviewMockupCandidate({
        ...input,
        hashes: { ...input.hashes, day: input.hashes.cleanPlate },
        fetcher: fetcher as typeof fetch,
      }),
    ).rejects.toThrow("MOCKUP_REVIEW_INPUT_INVALID");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("cannot pass uncertain or failed visual checks even when the model claims PASS", async () => {
    const input = await fixture();
    const uncertain = await reviewMockupCandidate({
      ...input,
      fetcher: vi.fn(async () =>
        response({
          verdict: "PASS",
          confidence: 0.99,
          checks: { ...passingChecks, returnAppearance: "UNCERTAIN" },
        }),
      ) as typeof fetch,
    });
    expect(uncertain.verdict).toBe("UNCERTAIN");
    const rejected = await reviewMockupCandidate({
      ...input,
      fetcher: vi.fn(async () =>
        response({
          verdict: "PASS",
          confidence: 0.99,
          checks: { ...passingChecks, sceneConsistency: "FAIL" },
        }),
      ) as typeof fetch,
    });
    expect(rejected.verdict).toBe("REJECT");
  });

  it("requires every check and a high confidence before PASS", async () => {
    const input = await fixture();
    await expect(
      reviewMockupCandidate({
        ...input,
        fetcher: vi.fn(async () =>
          response({
            verdict: "PASS",
            confidence: 0.99,
            checks: { ...passingChecks, oldSignRemoved: undefined },
          }),
        ) as typeof fetch,
      }),
    ).rejects.toThrow("MOCKUP_REVIEW_OUTPUT_INVALID");
    const lowConfidence = await reviewMockupCandidate({
      ...input,
      fetcher: vi.fn(async () =>
        response({ verdict: "PASS", confidence: 0.8, checks: passingChecks }),
      ) as typeof fetch,
    });
    expect(lowConfidence.verdict).toBe("UNCERTAIN");
  });
});
