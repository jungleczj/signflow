import { describe, expect, it } from "vitest";
import { decideMockupReviewSelection } from "./mockup-review-selection";

const passChecks = {
  artworkIdentity: "PASS",
  oldSignRemoved: "PASS",
  dayLightsOff: "PASS",
  nightSignPresent: "PASS",
  sceneConsistency: "PASS",
  returnAppearance: "PASS",
} as const;

function candidate(
  id: string,
  confidence: number,
  checks: Record<string, "PASS" | "FAIL" | "UNCERTAIN"> = passChecks,
  verdict: "PASS" | "REJECT" | "UNCERTAIN" = "PASS",
) {
  return { id, confidence, checks, verdict, deterministicQaPassed: true };
}

describe("six-check mockup review selection", () => {
  it("accepts a clear six-check pass at 0.95 without spending more attempts", () => {
    expect(
      decideMockupReviewSelection([candidate("first", 0.95)]),
    ).toEqual({ action: "ACCEPT", candidateId: "first" });
  });

  it("publishes the second attempt immediately when it reaches 0.95", () => {
    expect(
      decideMockupReviewSelection([
        candidate("first", 0.88),
        candidate("second", 0.96),
      ]),
    ).toEqual({ action: "ACCEPT", candidateId: "second" });
  });

  it("waits for three attempts when all checks pass but confidence is lower", () => {
    expect(
      decideMockupReviewSelection([candidate("first", 0.82)]),
    ).toEqual({ action: "RETRY_PRIMARY" });
    expect(
      decideMockupReviewSelection([
        candidate("first", 0.82),
        candidate("second", 0.88),
        candidate("third", 0.85),
      ]),
    ).toEqual({ action: "ACCEPT", candidateId: "second" });
  });

  it("does not mistake a confident rejection for a high-quality image", () => {
    expect(
      decideMockupReviewSelection([
        candidate("black-backer", 0.99, {
          ...passChecks,
          sceneConsistency: "FAIL",
        }, "REJECT"),
        candidate("unlit-tagline", 0.98, {
          ...passChecks,
          nightSignPresent: "FAIL",
        }, "REJECT"),
        candidate("complete", 0.79),
      ]),
    ).toEqual({ action: "ACCEPT", candidateId: "complete" });
  });

  it("switches model only after three attempts with no six-check pass", () => {
    expect(
      decideMockupReviewSelection([
        candidate("one", 0.99, {
          ...passChecks,
          sceneConsistency: "FAIL",
        }, "REJECT"),
        candidate("two", 0.88, {
          ...passChecks,
          nightSignPresent: "UNCERTAIN",
        }, "UNCERTAIN"),
        { ...candidate("three", 0.99), deterministicQaPassed: false },
      ]),
    ).toEqual({ action: "TRY_EVALUATED_FALLBACK" });
  });

  it("rejects a fourth primary attempt and incomplete review evidence", () => {
    expect(() =>
      decideMockupReviewSelection([
        candidate("1", 0.8),
        candidate("2", 0.8),
        candidate("3", 0.8),
        candidate("4", 0.8),
      ]),
    ).toThrow("MOCKUP_REVIEW_ATTEMPTS_INVALID");
    expect(() =>
      decideMockupReviewSelection([candidate("1", 0.8, {})]),
    ).toThrow("MOCKUP_REVIEW_ATTEMPTS_INVALID");
  });
});
