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
const grade = { FAIL: 0, UNCERTAIN: 1, PASS: 2 };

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

/** Eligibility is per mode. Confidence only controls the automatic early stop. */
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
    (verdict === "REJECT" &&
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
  if (
    comparison?.verdict !== "BETTER" ||
    !validConfidence(comparison.confidence)
  )
    return { replace: false, reason: "NO_CONFIRMED_IMPROVEMENT" } as const;
  if (
    (current.verdict === "PASS" && candidate.verdict !== "PASS") ||
    checks.some(
      (key) => grade[candidate.checks[key]] < grade[current.checks[key]],
    )
  )
    return { replace: false, reason: "REVIEW_REGRESSION" } as const;

  // A side-by-side review can distinguish two equally passing images.
  return { replace: true, reason: "BETTER" } as const;
}

type AutomaticCandidate = Readonly<{
  attemptNo: number;
  day: { readonly hash: string } | null;
  night: { readonly hash: string } | null;
  review?: Review | null;
  passedModes?: number;
}>;

function score({
  day,
  night,
  review,
  passedModes,
  attemptNo,
}: AutomaticCandidate) {
  const images = Number(Boolean(day?.hash)) + Number(Boolean(night?.hash));
  if (!images || !Number.isInteger(attemptNo) || attemptNo < 1 || attemptNo > 3)
    return null;
  if (validReview(review)) {
    const values = Object.values(review.checks);
    const passed = values.filter((value) => value === "PASS").length;
    const failed = values.filter((value) => value === "FAIL").length;
    const accepted = review.verdict === "PASS";
    return {
      reason: accepted ? "ALL_PASS" : "REVIEWED",
      rank: [
        images,
        1,
        passed,
        -failed,
        Number(accepted),
        accepted ? review.confidence : 0,
        -attemptNo,
      ],
    } as const;
  }
  const modes =
    passedModes === 1 || (passedModes === 2 && images === 2) ? passedModes : 0;
  return {
    reason: modes ? "DETERMINISTIC_QA" : "AVAILABLE",
    rank: [images, 0, modes, 0, 0, 0, -attemptNo],
  } as const;
}

/** Select one attempt for display only. Never combine modes or authorize publication. */
export function bestAutomaticCandidate<T extends AutomaticCandidate>(
  candidates: readonly T[],
) {
  let best: {
    candidate: T;
    score: NonNullable<ReturnType<typeof score>>;
  } | null = null;
  for (const candidate of candidates) {
    const next = score(candidate);
    if (!next) continue;
    if (best) {
      const previous = best.score.rank;
      const index = next.rank.findIndex((value, i) => value !== previous[i]);
      if (index === -1 || next.rank[index] < previous[index]) continue;
    }
    best = { candidate, score: next };
  }
  return best ? { candidate: best.candidate, reason: best.score.reason } : null;
}
