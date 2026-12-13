import type { MockupVisualReviewResult } from "./mockup-visual-review-provider";

type Review = Pick<
  MockupVisualReviewResult,
  "checks" | "verdict" | "confidence"
>;
const checks = [
  "artworkIdentity",
  "frontFaceShape",
  "oldSignRemoved",
  "dayLightsOff",
  "nightSignPresent",
  "sceneConsistency",
  "returnAppearance",
] as const satisfies readonly (keyof Review["checks"])[];

function validConfidence(value: number) {
  return Number.isFinite(value) && value >= 0 && value <= 1;
}

function validReview(review?: Review | null): review is Review {
  return Boolean(
    review &&
      validConfidence(review.confidence) &&
      ["PASS", "REJECT", "UNCERTAIN"].includes(review.verdict) &&
      review.checks &&
      typeof review.checks === "object" &&
      Object.keys(review.checks).length === checks.length &&
      checks.every((key) => {
        const value = review.checks[key];
        return (
          Object.hasOwn(review.checks, key) &&
          (value === "PASS" || value === "FAIL" || value === "UNCERTAIN") &&
          (review.verdict !== "PASS" || value === "PASS")
        );
      }),
  );
}

/** A complete PASS never requires another image call, regardless of score. */
export function requiredRefinementModes(
  review: Review | null | undefined,
  nightRequested: boolean,
) {
  const allRequested = { day: true, night: nightRequested };
  if (!validReview(review)) return allRequested;
  const { checks, verdict } = review;
  if (
    checks.artworkIdentity !== "PASS" ||
    checks.frontFaceShape !== "PASS" ||
    checks.oldSignRemoved !== "PASS" ||
    checks.sceneConsistency !== "PASS" ||
    checks.returnAppearance !== "PASS" ||
    (verdict !== "PASS" &&
      checks.dayLightsOff === "PASS" &&
      checks.nightSignPresent === "PASS")
  )
    return allRequested;
  return {
    day: checks.dayLightsOff !== "PASS",
    night: nightRequested && checks.nightSignPresent !== "PASS",
  };
}

export type RefinementComparison = Readonly<{
  verdict: "BETTER" | "SAME" | "WORSE" | "UNCERTAIN";
  confidence: number;
}>;

export function shouldReplaceRefinement({
  current,
  candidate,
  comparison,
}: Readonly<{
  current?: Review | null;
  candidate?: Review | null;
  comparison?: RefinementComparison | null;
}>) {
  if (!validReview(current) || !validReview(candidate))
    return { replace: false, reason: "MISSING_OR_INVALID_REVIEW" } as const;
  if (comparison && !validConfidence(comparison.confidence))
    return { replace: false, reason: "NO_CONFIRMED_IMPROVEMENT" } as const;
  if (candidate.verdict !== "PASS")
    return { replace: false, reason: "REVIEW_REGRESSION" } as const;
  if (candidate.confidence <= current.confidence)
    return { replace: false, reason: "NO_CONFIDENCE_GAIN" } as const;
  return { replace: true, reason: "BETTER" } as const;
}

type AutomaticCandidate = Readonly<{
  attemptNo: number;
  day: { readonly hash: string } | null;
  night: { readonly hash: string } | null;
  review?: Review | null;
  passedModes?: number;
}>;

/** Historical attempts are read in order. Never mix modes or rescore saved pixels. */
export function bestAutomaticCandidate<T extends AutomaticCandidate>(
  candidates: readonly T[],
) {
  const ordered = candidates
    .filter(
      ({ attemptNo, day, night }) =>
        Number.isInteger(attemptNo) &&
        attemptNo >= 1 &&
        attemptNo <= 3 &&
        (day?.hash || night?.hash),
    )
    .sort((a, b) => a.attemptNo - b.attemptNo);
  let candidate = ordered[0];
  if (!candidate) return null;
  for (const next of ordered.slice(1)) {
    if (
      next.attemptNo > candidate.attemptNo &&
      next.day?.hash &&
      (!candidate.night?.hash || next.night?.hash) &&
      validReview(candidate.review) &&
      validReview(next.review) &&
      next.review.verdict === "PASS" &&
      next.review.confidence > candidate.review.confidence
    )
      candidate = next;
  }
  const reason = validReview(candidate.review)
    ? candidate.review.verdict === "PASS"
      ? "ALL_PASS"
      : "REVIEWED"
    : candidate.passedModes
      ? "DETERMINISTIC_QA"
      : "AVAILABLE";
  return { candidate, reason } as const;
}
