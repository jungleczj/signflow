import { createHash } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  reviewExistingMockupJob,
  type ExistingMockupReviewClaim,
} from "./mockup-generation-worker";

const hash = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");

const claim: ExistingMockupReviewClaim = {
  state: "CLAIMED",
  claimToken: "11111111-1111-4111-8111-111111111111",
  jobId: "71",
  organizationId: "1",
  projectId: "11",
  signId: "39",
  photoVersionId: "10",
  cleanPlate: {
    path: "1/project-assets/" + "a".repeat(64),
    hash: "a".repeat(64),
    mimeType: "image/png",
  },
  artwork: {
    path: "1/project-assets/" + "b".repeat(64),
    hash: "b".repeat(64),
    mimeType: "image/png",
  },
  day: {
    path: "1/project-assets/" + "c".repeat(64),
    hash: "c".repeat(64),
    mimeType: "image/png",
  },
  night: null,
  spec: { signType: "Channel Letters" } as ExistingMockupReviewClaim["spec"],
  placement: {
    centerX: 0.5,
    centerY: 0.5,
    widthRatio: 0.25,
    rotationDegrees: 0,
  },
  profile: {
    routeKey: "image.mockup.visual_review",
    provider: "GOOGLE",
    modelId: "gemini-review-test",
    status: "APPROVED",
    evaluatedAt: "2026-11-20T00:00:00Z",
    endpoint:
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-review-test:generateContent",
    promptTemplate: "Inspect the frozen sign evidence and return the checks.",
    outputSchema: { type: "OBJECT" },
    timeoutMs: 1000,
    maxInputBytes: 1_000_000,
    maxOutputBytes: 10_000,
    maxOutputTokens: 1024,
    unitCostMicros: 30_000,
  },
};

function dependencies(
  overrides: Partial<Parameters<typeof reviewExistingMockupJob>[2]> = {},
) {
  return {
    apiKey: "test-key",
    claimExistingReview: vi.fn(async () => claim),
    beginExistingReview: vi.fn(async () => undefined),
    completeExistingReview: vi.fn(async () => "SUCCEEDED" as const),
    loadBlob: vi.fn(async () => new Uint8Array()),
    ...overrides,
  };
}

function frozenClaimFor(bytes: Uint8Array): ExistingMockupReviewClaim {
  const digest = hash(bytes);
  const asset = {
    path: `1/project-assets/${digest}`,
    hash: digest,
    mimeType: "image/png",
  };
  return { ...claim, cleanPlate: asset, artwork: asset, day: asset };
}

describe("existing mockup AI review", () => {
  it("never starts a model call for an ambiguous, in-progress or completed claim", async () => {
    for (const state of ["COMPLETE", "AMBIGUOUS", "IN_PROGRESS"] as const) {
      const d = dependencies({
        claimExistingReview: vi.fn(async () => ({ state, jobId: "71" })),
      });
      await expect(reviewExistingMockupJob("71", "trace-1", d)).resolves.toBe(
        state,
      );
      expect(d.beginExistingReview).not.toHaveBeenCalled();
      expect(d.loadBlob).not.toHaveBeenCalled();
      expect(d.completeExistingReview).not.toHaveBeenCalled();
    }
  });

  it("keeps a failed asset load recoverable without starting the model call", async () => {
    const d = dependencies({
      loadBlob: vi.fn(async () => {
        throw new Error("STORAGE_TEMPORARY_FAILURE");
      }),
    });
    await expect(
      reviewExistingMockupJob("71", "trace-storage", d),
    ).resolves.toBe("MANUAL_REVIEW");
    expect(d.beginExistingReview).not.toHaveBeenCalled();
    expect(d.completeExistingReview).not.toHaveBeenCalled();
  });

  it("keeps the candidate held when the claim cannot be started", async () => {
    const bytes = new Uint8Array([1]);
    const d = dependencies({
      claimExistingReview: vi.fn(async () => frozenClaimFor(bytes)),
      loadBlob: vi.fn(async () => bytes),
      beginExistingReview: vi.fn(async () => {
        throw new Error("MOCKUP_REVIEW_CLAIM_STALE");
      }),
    });
    await expect(reviewExistingMockupJob("71", "trace-2", d)).resolves.toBe(
      "MANUAL_REVIEW",
    );
    expect(d.loadBlob).toHaveBeenCalledTimes(3);
    expect(d.completeExistingReview).not.toHaveBeenCalled();
  });

  it("reviews the frozen images and publishes through the existing-review RPC", async () => {
    const bytes = new Uint8Array(
      await sharp({
        create: { width: 8, height: 8, channels: 3, background: "#cccccc" },
      })
        .png()
        .toBuffer(),
    );
    const frozenClaim = frozenClaimFor(bytes);
    const fetcher = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    verdict: "PASS",
                    confidence: 0.99,
                    checks: {
                      artworkIdentity: "PASS",
                      frontFaceShape: "PASS",
                      oldSignRemoved: "PASS",
                      dayLightsOff: "PASS",
                      nightSignPresent: "PASS",
                      sceneConsistency: "PASS",
                      returnAppearance: "PASS",
                    },
                  }),
                },
              ],
            },
          },
        ],
        usageMetadata: {
          promptTokenCount: 10,
          candidatesTokenCount: 5,
          totalTokenCount: 15,
        },
      }),
    );
    const d = dependencies({
      claimExistingReview: vi.fn(async () => frozenClaim),
      fetcher: fetcher as typeof fetch,
      loadBlob: vi.fn(async () => bytes),
    });
    await expect(reviewExistingMockupJob("71", "trace-3", d)).resolves.toBe(
      "SUCCEEDED",
    );
    expect(d.beginExistingReview).toHaveBeenCalledWith("71", claim.claimToken);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(d.completeExistingReview).toHaveBeenCalledTimes(1);
    expect(d.completeExistingReview).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: "71", claimToken: claim.claimToken }),
    );
  });
});
