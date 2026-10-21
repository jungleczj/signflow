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
    40,
    signals.reduce(
      (maximum, signal) =>
        Math.max(maximum, policy.intent[signal.signalType] ?? 0),
      0,
    ),
  );
  const timing = Math.min(
    20,
    signals.reduce(
      (maximum, signal) =>
        Math.max(maximum, timingPoints(signal.effectiveAt, asOf)),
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
  const penalties =
    (input.applicantIsSignCompany
      ? policy.penalties.applicantIsSignCompany
      : 0) +
    (input.finalOrInstalled ? policy.penalties.finalOrInstalled : 0) +
    (input.permanentlyClosed ? policy.penalties.permanentlyClosed : 0) +
    (input.duplicate ? policy.penalties.duplicate : 0);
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

function timingPoints(value: string | undefined, asOf: number): number {
  if (!value) return 0;
  const effectiveAt = parseInstant(value, "SIGNAL_EFFECTIVE_AT_INVALID");
  const days = Math.floor((effectiveAt - asOf) / 86_400_000);
  if (days >= 0 && days <= 45) return 20;
  if (days >= 46 && days <= 90) return 12;
  if (days > 90) return 4;

  const age = Math.abs(days);
  if (age <= 14) return 20;
  if (age <= 90) return Math.max(4, 20 - Math.floor((age - 14) / 5));
  if (age <= 365) return Math.max(1, 4 - Math.floor((age - 90) / 92));
  return 0;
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
