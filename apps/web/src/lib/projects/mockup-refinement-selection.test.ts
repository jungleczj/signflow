import { describe, expect, it } from "vitest";
import {
  bestAutomaticCandidate,
  requiredRefinementModes,
  shouldReplaceRefinement,
} from "./mockup-refinement-selection";
import type { MockupVisualReviewResult } from "./mockup-visual-review-provider";

const passed = {
  artworkIdentity: "PASS",
  frontFaceShape: "PASS",
  oldSignRemoved: "PASS",
  dayLightsOff: "PASS",
  nightSignPresent: "PASS",
  sceneConsistency: "PASS",
  returnAppearance: "PASS",
} as const;

function review(
  overrides: Partial<MockupVisualReviewResult["checks"]> = {},
  confidence = 0.9,
) {
  const checks = { ...passed, ...overrides };
  const verdict: MockupVisualReviewResult["verdict"] = Object.values(
    checks,
  ).includes("FAIL")
    ? "REJECT"
    : Object.values(checks).includes("UNCERTAIN")
      ? "UNCERTAIN"
      : "PASS";
  return { checks, verdict, confidence };
}

const comparison = { verdict: "BETTER", confidence: 0.86 } as const;
const current = review({ nightSignPresent: "FAIL" });
const candidate = review();
const day = { hash: "a".repeat(64) };
const night = { hash: "b".repeat(64) };
const first = { attemptNo: 1, day, night };
const second = { attemptNo: 2, day, night };
const third = { attemptNo: 3, day, night };

describe("required refinement modes", () => {
  it("skips both modes when all checks pass even below the early-stop confidence", () => {
    expect(requiredRefinementModes(review({}, 0.8), true)).toEqual({
      day: false,
      night: false,
    });
  });

  it("repairs only the failed or uncertain lighting mode", () => {
    expect(requiredRefinementModes(current, true)).toEqual({
      day: false,
      night: true,
    });
    expect(
      requiredRefinementModes(review({ dayLightsOff: "FAIL" }), true),
    ).toEqual({
      day: true,
      night: false,
    });
    expect(
      requiredRefinementModes(review({ nightSignPresent: "UNCERTAIN" }), true),
    ).toEqual({
      day: false,
      night: true,
    });
  });

  it.each([
    "artworkIdentity",
    "frontFaceShape",
    "oldSignRemoved",
    "sceneConsistency",
    "returnAppearance",
  ] as const)("repairs both modes for a shared %s issue", (key) => {
    expect(requiredRefinementModes(review({ [key]: "FAIL" }), true)).toEqual({
      day: true,
      night: true,
    });
  });

  it("treats missing, malformed or contradictory evidence as needing repair", () => {
    for (const result of [
      null,
      undefined,
      { ...candidate, checks: { ...passed, dayLightsOff: undefined } },
      { ...candidate, verdict: "REJECT" },
    ]) {
      expect(
        requiredRefinementModes(
          result as Parameters<typeof requiredRefinementModes>[0],
          true,
        ),
      ).toEqual({ day: true, night: true });
    }
  });

  it("never generates an unrequested night image", () => {
    expect(requiredRefinementModes(null, false)).toEqual({
      day: true,
      night: false,
    });
    expect(requiredRefinementModes(current, false)).toEqual({
      day: false,
      night: false,
    });
  });
});

describe("manual refinement comparison", () => {
  it("allows a verified improvement, including visual improvement with identical checks", () => {
    expect(
      shouldReplaceRefinement({ current, candidate, comparison }).replace,
    ).toBe(true);
    expect(
      shouldReplaceRefinement({
        current: candidate,
        candidate: review({}, 0.8),
        comparison,
      }).replace,
    ).toBe(true);
  });

  it.each(["SAME", "WORSE", "UNCERTAIN"] as const)(
    "keeps the current image for a %s comparison even with more passing checks",
    (verdict) => {
      expect(
        shouldReplaceRefinement({
          current,
          candidate,
          comparison: { ...comparison, verdict },
        }).replace,
      ).toBe(false);
    },
  );

  it.each([NaN, Infinity, -0.01, 1.01])(
    "rejects invalid confidence %s",
    (confidence) => {
      expect(
        shouldReplaceRefinement({
          current,
          candidate,
          comparison: { ...comparison, confidence },
        }).replace,
      ).toBe(false);
      expect(
        shouldReplaceRefinement({
          current,
          candidate: review({}, confidence),
          comparison,
        }).replace,
      ).toBe(false);
    },
  );

  it("returns a keep decision without throwing on missing or incomplete evidence", () => {
    for (const input of [
      { current, candidate, comparison: null },
      { current, candidate: null, comparison },
      { current: null, candidate, comparison },
      {
        current,
        candidate: {
          ...candidate,
          checks: { ...passed, returnAppearance: undefined },
        },
        comparison,
      },
      {
        current,
        candidate: { ...candidate, checks: { ...passed, unknown: "PASS" } },
        comparison,
      },
      {
        current,
        candidate: {
          ...candidate,
          checks: { ...passed, artworkIdentity: "FAIL" },
        },
        comparison,
      },
    ]) {
      const decision = shouldReplaceRefinement(
        input as Parameters<typeof shouldReplaceRefinement>[0],
      );
      expect(decision.replace).toBe(false);
      expect(decision.reason).toBeTruthy();
    }
  });

  it.each(["FAIL", "UNCERTAIN"] as const)(
    "does not trade a previously passing check for %s when total passes improve",
    (result) => {
      expect(
        shouldReplaceRefinement({
          current: review({
            artworkIdentity: "FAIL",
            sceneConsistency: "FAIL",
          }),
          candidate: review({ returnAppearance: result }),
          comparison,
        }).replace,
      ).toBe(false);
    },
  );

  it("protects uncertain checks from regression and cannot replace a PASS with a confident rejection", () => {
    expect(
      shouldReplaceRefinement({
        current: review({ nightSignPresent: "UNCERTAIN" }),
        candidate: current,
        comparison,
      }).replace,
    ).toBe(false);
    expect(
      shouldReplaceRefinement({
        current: candidate,
        candidate: { ...candidate, verdict: "REJECT", confidence: 1 },
        comparison,
      }).replace,
    ).toBe(false);
  });
});

describe("automatic display candidate", () => {
  it("keeps the original complete pair and its metadata even when neither image passed review", () => {
    const pair = { ...second, review: current, detail: "preserve" };
    const result = bestAutomaticCandidate([
      { ...first, night: null, review: candidate },
      pair,
    ]);
    expect(result?.candidate).toBe(pair);
    expect(result?.reason).toBeTruthy();
  });

  it("prefers more passes then fewer failures instead of high rejection confidence", () => {
    const better = {
      ...third,
      review: review({ nightSignPresent: "UNCERTAIN" }, 0.4),
    };
    const result = bestAutomaticCandidate([
      { ...first, review: review({ nightSignPresent: "FAIL" }, 1) },
      {
        ...second,
        review: review(
          { artworkIdentity: "UNCERTAIN", dayLightsOff: "UNCERTAIN" },
          1,
        ),
      },
      better,
    ]);
    expect(result?.candidate).toBe(better);
  });

  it("uses confidence only between accepted seven-check passes", () => {
    const accepted = { ...second, review: review({}, 0.89) };
    expect(
      bestAutomaticCandidate([
        { ...first, review: { ...review({}, 1), verdict: "REJECT" as const } },
        accepted,
        { ...third, review: review({}, 0.81) },
      ])?.candidate,
    ).toBe(accepted);
    const early = { ...first, review: review({ dayLightsOff: "FAIL" }, 0.2) };
    expect(
      bestAutomaticCandidate([
        { ...second, review: review({ dayLightsOff: "FAIL" }, 0.99) },
        early,
      ])?.candidate,
    ).toBe(early);
  });

  it("uses passed modes and the earliest round when review is missing or invalid", () => {
    const better = { ...second, passedModes: 2 };
    const candidates = Object.freeze([
      { ...third, passedModes: 2 },
      { ...first, passedModes: 1, review: review({}, NaN) },
      better,
    ]);
    expect(bestAutomaticCandidate(candidates)?.candidate).toBe(better);
    expect(candidates.map((item) => item.attemptNo)).toEqual([3, 1, 2]);
  });

  it("allows a lone returned image without synthesizing the missing mode", () => {
    const partial = { ...second, day: null };
    expect(bestAutomaticCandidate([partial])?.candidate).toBe(partial);
  });

  it("ignores out-of-contract attempts and returns null when there are no images", () => {
    expect(bestAutomaticCandidate([])).toBeNull();
    expect(
      bestAutomaticCandidate([
        { ...first, attemptNo: 0 },
        { ...second, day: null, night: null },
        { ...third, attemptNo: 4 },
      ]),
    ).toBeNull();
  });
});
