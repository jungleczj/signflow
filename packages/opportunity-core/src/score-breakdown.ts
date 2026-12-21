import type { OpportunityScorePolicy, ScoreBucket } from "./score-policy";

export type ScoreSignal = Readonly<{
  sourceKey: string;
  signalType: string;
  effectiveAt?: string;
}>;

export type OpportunityScoreInput = Readonly<{
  asOf: string;
  signals: readonly ScoreSignal[];
  industryFit: boolean;
  multiLocation: boolean;
  inServiceRadius: boolean;
  hasWebsite: boolean;
  hasPhone: boolean;
  hasPublicBusinessEmail: boolean;
  applicantIsSignCompany: boolean;
  finalOrInstalled: boolean;
  permanentlyClosed: boolean;
  duplicate: boolean;
  signApplicationStatus?:
    | "NO_MATCH_IN_SCOPE"
    | "MATCH_FOUND"
    | "NOT_CHECKED"
    | "AMBIGUOUS"
    | "SOURCE_UNAVAILABLE"
    | "STALE"
    | "NEEDS_REVIEW";
  // Set CONFIRMED only from reviewed sign-work and local permit evidence.
  // A restaurant/retail renovation alone leaves this UNKNOWN.
  signageNeed?: "CONFIRMED" | "UNKNOWN" | "NOT_REQUIRED";
}>;

export type OpportunityScoreBreakdown = Readonly<{
  policyVersion: string;
  intent: number;
  timing: number;
  fit: number;
  reachability: number;
  corroboration: number;
  penalties: number;
  total: number;
  bucket: ScoreBucket;
  inputSignals: readonly ScoreSignal[];
}>;

export function calculateOpportunityScore(
  input: OpportunityScoreInput,
  policy: OpportunityScorePolicy,
): OpportunityScoreBreakdown {
  const asOf = parseInstant(input.asOf, "SCORE_AS_OF_INVALID");
  const signals = Object.freeze(
    [...input.signals]
      .map((signal) => Object.freeze({ ...signal }))
      .sort((left, right) =>
        [left.sourceKey, left.signalType, left.effectiveAt ?? ""]
          .join("\u0000")
          .localeCompare(
            [right.sourceKey, right.signalType, right.effectiveAt ?? ""].join(
              "\u0000",
            ),
          ),
      ),
  );

  const intent = Math.min(
    policy.intentMaximum,
    signals.reduce(
      (maximum, signal) =>
        Math.max(maximum, policy.intent[signal.signalType] ?? 0),
      0,
    ),
  );
  const renovationSignals = signals.filter(
    (signal) => signal.signalType === "TENANT_IMPROVEMENT",
  );
  const timing = Math.min(
    30,
    (renovationSignals.length ? renovationSignals : signals).reduce(
      (maximum, signal) => Math.max(maximum, timingPoints(signal, asOf)),
      0,
    ),
  );
  const fit = Math.min(
    policy.fit.maximum,
    (input.industryFit ? policy.fit.industry : 0) +
      (input.multiLocation ? policy.fit.multiLocation : 0) +
      (input.inServiceRadius ? policy.fit.serviceRadius : 0),
  );
  const reachability = Math.min(
    policy.reachability.maximum,
    (input.hasWebsite && input.hasPhone
      ? policy.reachability.websiteAndPhone
      : 0) +
      (input.hasPublicBusinessEmail
        ? policy.reachability.publicBusinessEmail
        : 0),
  );
  const sourceCount = new Set(signals.map(({ sourceKey }) => sourceKey)).size;
  const corroboration =
    sourceCount >= 2
      ? policy.corroboration.multipleSources
      : sourceCount === 1
        ? policy.corroboration.singleSource
        : 0;
  const signApplicationFiled =
    input.signApplicationStatus === "MATCH_FOUND" ||
    signals.some((signal) => signal.signalType === "SIGN_PERMIT");
  const penalties =
    (input.applicantIsSignCompany
      ? policy.penalties.applicantIsSignCompany
      : 0) +
    (input.finalOrInstalled ? policy.penalties.finalOrInstalled : 0) +
    (input.permanentlyClosed ? policy.penalties.permanentlyClosed : 0) +
    (input.duplicate ? policy.penalties.duplicate : 0) +
    (signApplicationFiled ? policy.penalties.signApplicationFiled : 0) +
    (renovationSignals.length &&
    !signApplicationFiled &&
    input.signApplicationStatus !== "NO_MATCH_IN_SCOPE"
      ? policy.penalties.unverifiedSignCheck
      : 0) +
    (input.signageNeed === "NOT_REQUIRED"
      ? 100
      : input.signageNeed === "CONFIRMED"
        ? 0
        : policy.penalties.unverifiedSignageNeed);
  const total = clampInteger(
    intent + timing + fit + reachability + corroboration - penalties,
  );

  return Object.freeze({
    policyVersion: policy.version,
    intent,
    timing,
    fit,
    reachability,
    corroboration,
    penalties,
    total,
    bucket: bucketFor(total, policy),
    inputSignals: signals,
  });
}

function timingPoints(signal: ScoreSignal, asOf: number): number {
  if (!signal.effectiveAt) return 0;
  const effectiveAt = parseInstant(
    signal.effectiveAt,
    "SIGNAL_EFFECTIVE_AT_INVALID",
  );
  if (effectiveAt > asOf) {
    // A future opening estimate is not a future renovation application.
    return signal.signalType === "FUTURE_OPENING" &&
      effectiveAt - asOf <= 45 * 86400000
      ? 30
      : 0;
  }
  const age = Math.floor((asOf - effectiveAt) / 86400000);
  return Math.max(0, 30 - age);
}

function parseInstant(value: string, error: string): number {
  const instant = Date.parse(value);
  if (!value.endsWith("Z") || Number.isNaN(instant)) throw new Error(error);
  return instant;
}

function clampInteger(value: number): number {
  return Math.max(0, Math.min(100, Math.trunc(value)));
}

function bucketFor(total: number, policy: OpportunityScorePolicy): ScoreBucket {
  if (total >= policy.buckets.hot) return "HOT";
  if (total >= policy.buckets.review) return "REVIEW";
  if (total >= policy.buckets.nurture) return "NURTURE";
  return "ARCHIVE";
}
