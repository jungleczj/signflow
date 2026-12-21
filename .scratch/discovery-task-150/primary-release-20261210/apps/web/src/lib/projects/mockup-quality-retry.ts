import type { MockupModelProfile } from "./mockup-generation-provider";

type Mode = "DAY" | "NIGHT";
type Input = Readonly<{
  profile: MockupModelProfile;
  deadlineAt: number;
  costByMode: Record<
    Mode,
    { estimatedCostMicros: number; hasUnknownCost: boolean }
  >;
  onRetry?: (event: { mode: Mode; code: string }) => void;
}>;

const QUALITY_FAILURES = new Set([
  "MOCKUP_OUTPUT_ASPECT_INVALID",
  "MOCKUP_OUTPUT_INVALID",
  "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT",
  "MOCKUP_DAY_SCENE_NOT_TRANSFORMED",
  "MOCKUP_NIGHT_SCENE_UNCHANGED",
  "MOCKUP_NIGHT_SIGN_NOT_LIT",
  "MOCKUP_NIGHT_LIGHT_NOT_LOCALIZED",
  "MOCKUP_NIGHT_BACKER_INVENTED",
  "MOCKUP_SIGN_FACE_COLOR_MISMATCH",
]);

export function isMockupQualityFailure(error: unknown): error is Error {
  return error instanceof Error && QUALITY_FAILURES.has(error.message);
}

function nonnegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function createMockupQualityRetry(input: Input) {
  let retried = false;

  function permitted(mode: Mode, reserveRequests: number) {
    const { profile, deadlineAt } = input;
    const now = Date.now();
    const evaluatedAt =
      profile.evaluatedAt === null
        ? Number.NaN
        : Date.parse(profile.evaluatedAt);
    const cost = input.costByMode[mode];
    if (
      retried ||
      profile.status !== "APPROVED" ||
      !Number.isFinite(evaluatedAt) ||
      evaluatedAt > now ||
      !Number.isSafeInteger(deadlineAt) ||
      deadlineAt - now < 21_000 ||
      !nonnegativeInteger(profile.unitCostMicros) ||
      !nonnegativeInteger(profile.fallbackMaxUnitCostMicros) ||
      cost.hasUnknownCost !== false ||
      !nonnegativeInteger(cost.estimatedCostMicros) ||
      !nonnegativeInteger(reserveRequests)
    )
      return false;

    // The live mode cost already includes successful provider responses that
    // failed image QA. Keep reserve for the remaining mandatory scene/sign work.
    const requests = 1 + reserveRequests;
    const additionalCost = profile.unitCostMicros * requests;
    const totalCost = cost.estimatedCostMicros + additionalCost;
    return (
      Number.isSafeInteger(requests) &&
      Number.isSafeInteger(additionalCost) &&
      Number.isSafeInteger(totalCost) &&
      totalCost <= profile.fallbackMaxUnitCostMicros
    );
  }

  return {
    async run<T>(
      mode: Mode,
      action: () => Promise<T>,
      reserveRequests = 0,
    ): Promise<T> {
      try {
        return await action();
      } catch (error) {
        if (
          !isMockupQualityFailure(error) ||
          !permitted(mode, reserveRequests)
        )
          throw error;
        retried = true;
        try {
          input.onRetry?.({ mode, code: error.message });
        } catch {
          throw error;
        }
        // Do not catch this rejection: the final attempt's original error is
        // authoritative, and no subsequent stage may spend another retry.
        return action();
      }
    },
  };
}
