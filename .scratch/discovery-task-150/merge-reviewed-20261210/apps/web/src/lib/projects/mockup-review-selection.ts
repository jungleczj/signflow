const CHECK_NAMES = [
  "artworkIdentity",
  "oldSignRemoved",
  "dayLightsOff",
  "nightSignPresent",
  "sceneConsistency",
  "returnAppearance",
] as const;

type CheckResult = "PASS" | "FAIL" | "UNCERTAIN";
type Candidate = Readonly<{
  id: string;
  verdict: "PASS" | "REJECT" | "UNCERTAIN";
  confidence: number;
  checks: Readonly<Record<string, CheckResult>>;
  deterministicQaPassed: boolean;
}>;

/** Confidence ranks only images that passed every visual and deterministic check. */
export function decideMockupReviewSelection(
  attempts: readonly Candidate[],
):
  | Readonly<{ action: "ACCEPT"; candidateId: string }>
  | Readonly<{ action: "RETRY_PRIMARY" | "TRY_EVALUATED_FALLBACK" }> {
  if (attempts.length > 3 || new Set(attempts.map((item) => item.id)).size !== attempts.length)
    throw new Error("MOCKUP_REVIEW_ATTEMPTS_INVALID");
  for (const item of attempts) {
    if (
      typeof item.id !== "string" ||
      !item.id ||
      !["PASS", "REJECT", "UNCERTAIN"].includes(item.verdict) ||
      !Number.isFinite(item.confidence) ||
      item.confidence < 0 ||
      item.confidence > 1 ||
      typeof item.deterministicQaPassed !== "boolean" ||
      !item.checks ||
      Object.keys(item.checks).length !== CHECK_NAMES.length ||
      CHECK_NAMES.some(
        (name) =>
          !["PASS", "FAIL", "UNCERTAIN"].includes(item.checks[name]),
      )
    )
      throw new Error("MOCKUP_REVIEW_ATTEMPTS_INVALID");
  }
  const acceptable = attempts.filter(
    (item) =>
      item.deterministicQaPassed &&
      item.verdict === "PASS" &&
      CHECK_NAMES.every((name) => item.checks[name] === "PASS"),
  );
  const best = acceptable.reduce<Candidate | null>(
    (chosen, item) =>
      !chosen || item.confidence > chosen.confidence ? item : chosen,
    null,
  );
  if (best && (best.confidence >= 0.95 || attempts.length === 3))
    return { action: "ACCEPT", candidateId: best.id };
  return {
    action:
      attempts.length < 3 ? "RETRY_PRIMARY" : "TRY_EVALUATED_FALLBACK",
  };
}
