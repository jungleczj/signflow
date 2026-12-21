import type { OpportunityStage } from "./types";

type TransitionResult =
  | Readonly<{ ok: true; stage: OpportunityStage }>
  | Readonly<{ ok: false; reason: "ILLEGAL_TRANSITION" }>;

const allowedTransitions: Readonly<
  Record<OpportunityStage, ReadonlySet<OpportunityStage>>
> = {
  NEW: new Set(["REVIEW", "REJECTED", "SUPPRESSED"]),
  REVIEW: new Set(["CONFIRMED", "REJECTED", "MERGED", "SUPPRESSED"]),
  CONFIRMED: new Set(["SUPPRESSED"]),
  REJECTED: new Set(),
  MERGED: new Set(),
  SUPPRESSED: new Set(),
};

export function transition(
  from: OpportunityStage,
  to: OpportunityStage,
): TransitionResult {
  return allowedTransitions[from].has(to)
    ? { ok: true, stage: to }
    : { ok: false, reason: "ILLEGAL_TRANSITION" };
}
