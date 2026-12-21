import { describe, expect, it } from "vitest";

import { calculateOpportunityScore } from "./score-breakdown";
import { phase1ScorePolicy } from "./score-policy";

const baseInput = {
  asOf: "2026-09-02T00:00:00.000Z",
  signals: [
    {
      sourceKey: "texas.sales-tax",
      signalType: "NEW_BUSINESS_REGISTRATION",
      effectiveAt: "2026-08-30T00:00:00.000Z",
    },
    {
      sourceKey: "austin.permits",
      signalType: "TENANT_IMPROVEMENT",
      effectiveAt: "2026-09-01T00:00:00.000Z",
    },
  ],
  industryFit: true,
  multiLocation: false,
  inServiceRadius: true,
  hasWebsite: true,
  hasPhone: true,
  hasPublicBusinessEmail: true,
  applicantIsSignCompany: false,
  finalOrInstalled: false,
  permanentlyClosed: false,
  duplicate: false,
  signApplicationStatus: "NO_MATCH_IN_SCOPE",
  signageNeed: "CONFIRMED",
} as const;

describe("calculateOpportunityScore", () => {
  it("ranks recent renovation above an equally recent sign filing and keeps the latter scored", () => {
    const recent = {
      sourceKey: "official:review",
      effectiveAt: baseInput.asOf,
    };
    const renovation = calculateOpportunityScore(
      {
        ...baseInput,
        signals: [{ ...recent, signalType: "TENANT_IMPROVEMENT" }],
        signApplicationStatus: "NO_MATCH_IN_SCOPE",
      },
      phase1ScorePolicy,
    );
    const sign = calculateOpportunityScore(
      {
        ...baseInput,
        signals: [{ ...recent, signalType: "SIGN_PERMIT" }],
        signApplicationStatus: "MATCH_FOUND",
      },
      phase1ScorePolicy,
    );
    expect(renovation.policyVersion).toBe("phase1-v4");
    expect(renovation.intent).toBe(48);
    expect(sign.intent).toBe(15);
    expect(sign.total).toBeGreaterThan(0);
    expect(sign.total).toBeLessThan(renovation.total);
  });

  it("gives a recent, checked storefront 80 points while keeping the unknown need visible in the score", () => {
    const input = {
      ...baseInput,
      signals: [
        {
          sourceKey: "official:review",
          signalType: "TENANT_IMPROVEMENT",
          effectiveAt: "2026-08-29T00:00:00.000Z",
        },
      ],
      inServiceRadius: false,
      hasWebsite: false,
      hasPhone: false,
      hasPublicBusinessEmail: false,
    };
    const verified = calculateOpportunityScore(input, phase1ScorePolicy);
    const checked = calculateOpportunityScore(
      { ...input, signageNeed: "UNKNOWN" },
      phase1ScorePolicy,
    );
    const unchecked = calculateOpportunityScore(
      {
        ...input,
        signApplicationStatus: "NOT_CHECKED",
        signageNeed: "UNKNOWN",
      },
      phase1ScorePolicy,
    );
    expect(verified).toMatchObject({
      intent: 48,
      timing: 26,
      total: 86,
      bucket: "HOT",
    });
    expect(checked).toMatchObject({ penalties: 6, total: 80, bucket: "HOT" });
    expect(unchecked).toMatchObject({
      penalties: 16,
      total: 70,
      bucket: "REVIEW",
    });
  });

  it("reduces a renovation score when its same-store sign application is found without discarding it", () => {
    const input = {
      ...baseInput,
      signals: [
        {
          sourceKey: "official:review",
          signalType: "TENANT_IMPROVEMENT",
          effectiveAt: baseInput.asOf,
        },
      ],
    };
    const early = calculateOpportunityScore(
      { ...input, signApplicationStatus: "NO_MATCH_IN_SCOPE" },
      phase1ScorePolicy,
    );
    const filed = calculateOpportunityScore(
      { ...input, signApplicationStatus: "MATCH_FOUND" },
      phase1ScorePolicy,
    );
    expect(early.total - filed.total).toBe(25);
    expect(filed.total).toBeGreaterThan(0);
    expect(filed.inputSignals).toHaveLength(1);
  });

  it("gives every more recent application a higher time score across the whole 30-day window", () => {
    const scores = Array.from({ length: 30 }, (_, age) =>
      calculateOpportunityScore(
        {
          ...baseInput,
          signals: [
            {
              sourceKey: "official:review",
              signalType: "TENANT_IMPROVEMENT",
              effectiveAt: new Date(
                Date.parse(baseInput.asOf) - age * 86400000,
              ).toISOString(),
            },
          ],
          signApplicationStatus: "NO_MATCH_IN_SCOPE",
        },
        phase1ScorePolicy,
      ),
    );
    expect(scores[0]!.timing).toBe(30);
    expect(scores[29]!.timing).toBe(1);
    expect(
      scores.every(
        (score, age) => age === 0 || score.total < scores[age - 1]!.total,
      ),
    ).toBe(true);
  });

  it("does not refresh old renovation age using a newer sign application", () => {
    const input = {
      ...baseInput,
      signals: [
        {
          sourceKey: "official:review",
          signalType: "TENANT_IMPROVEMENT",
          effectiveAt: "2026-08-10T00:00:00.000Z",
        },
      ],
      signApplicationStatus: "NO_MATCH_IN_SCOPE" as const,
    };
    const early = calculateOpportunityScore(input, phase1ScorePolicy);
    const filed = calculateOpportunityScore(
      {
        ...input,
        signApplicationStatus: "MATCH_FOUND",
        signals: [
          ...input.signals,
          {
            sourceKey: "official:signs",
            signalType: "SIGN_PERMIT",
            effectiveAt: baseInput.asOf,
          },
        ],
      },
      phase1ScorePolicy,
    );
    expect(filed.timing).toBe(early.timing);
    expect(filed.total).toBeLessThan(early.total);
  });

  it.each([
    "NOT_CHECKED",
    "AMBIGUOUS",
    "SOURCE_UNAVAILABLE",
    "STALE",
    "NEEDS_REVIEW",
  ] as const)(
    "does not reward %s as a checked no-match",
    (signApplicationStatus) => {
      const input = {
        ...baseInput,
        signals: [
          {
            sourceKey: "official:review",
            signalType: "TENANT_IMPROVEMENT",
            effectiveAt: baseInput.asOf,
          },
        ],
      };
      const early = calculateOpportunityScore(
        { ...input, signApplicationStatus: "NO_MATCH_IN_SCOPE" },
        phase1ScorePolicy,
      );
      const unverified = calculateOpportunityScore(
        { ...input, signApplicationStatus },
        phase1ScorePolicy,
      );
      expect(early.total - unverified.total).toBe(10);
    },
  );

  it("does not score a confirmed no-signage job as an actionable signage opportunity", () => {
    const score = calculateOpportunityScore(
      {
        ...baseInput,
        signals: [
          {
            sourceKey: "official:review",
            signalType: "TENANT_IMPROVEMENT",
            effectiveAt: baseInput.asOf,
          },
        ],
        signApplicationStatus: "NO_MATCH_IN_SCOPE",
        signageNeed: "NOT_REQUIRED",
      },
      phase1ScorePolicy,
    );
    expect(score.total).toBe(0);
    expect(score.bucket).toBe("ARCHIVE");
  });

  it("keeps unproven future signage need separate from a verified permit requirement", () => {
    const verified = calculateOpportunityScore(baseInput, phase1ScorePolicy);
    const unknown = calculateOpportunityScore(
      { ...baseInput, signageNeed: "UNKNOWN" },
      phase1ScorePolicy,
    );
    expect(verified.total - unknown.total).toBe(6);
  });
  it("returns a bounded integer breakdown and policy version", () => {
    const score = calculateOpportunityScore(baseInput, phase1ScorePolicy);

    expect(score).toMatchObject({
      policyVersion: "phase1-v4",
      intent: 48,
      timing: 29,
      fit: 11,
      reachability: 6,
      corroboration: 4,
      penalties: 0,
      total: 98,
      bucket: "HOT",
    });
    expect(Number.isInteger(score.total)).toBe(true);
  });

  it("allows a fully supported opportunity to reach 100 points", () => {
    const [registration, renovation] = baseInput.signals;
    const score = calculateOpportunityScore(
      {
        ...baseInput,
        signals: [registration, { ...renovation, effectiveAt: baseInput.asOf }],
        multiLocation: true,
      },
      phase1ScorePolicy,
    );
    expect(score).toMatchObject({ total: 100, bucket: "HOT" });
  });

  it("is invariant to signal ordering across 100 deterministic replays", () => {
    const expected = calculateOpportunityScore(baseInput, phase1ScorePolicy);

    for (let index = 0; index < 100; index += 1) {
      const signals =
        index % 2 ? [...baseInput.signals].reverse() : baseInput.signals;
      expect(
        calculateOpportunityScore({ ...baseInput, signals }, phase1ScorePolicy),
      ).toEqual(expected);
    }
  });

  it("caps every component and clamps duplicate penalties to zero", () => {
    const score = calculateOpportunityScore(
      {
        ...baseInput,
        signals: [
          ...baseInput.signals,
          {
            sourceKey: "austin.sign-permits",
            signalType: "SIGN_PERMIT",
            effectiveAt: "2026-09-10T00:00:00.000Z",
          },
        ],
        multiLocation: true,
        duplicate: true,
      },
      phase1ScorePolicy,
    );

    expect(score.intent).toBe(48);
    expect(score.fit).toBe(12);
    expect(score.penalties).toBe(125);
    expect(score.total).toBe(0);
    expect(score.bucket).toBe("ARCHIVE");
  });

  it("rejects invalid instants instead of allowing nondeterministic time", () => {
    expect(() =>
      calculateOpportunityScore(
        { ...baseInput, asOf: "today" },
        phase1ScorePolicy,
      ),
    ).toThrow("SCORE_AS_OF_INVALID");
  });

  it("awards no fit or reachability points when those facts are absent", () => {
    const score = calculateOpportunityScore(
      {
        ...baseInput,
        industryFit: false,
        multiLocation: false,
        inServiceRadius: false,
        hasWebsite: false,
        hasPhone: false,
        hasPublicBusinessEmail: false,
      },
      phase1ScorePolicy,
    );

    expect(score.fit).toBe(0);
    expect(score.reachability).toBe(0);
  });

  it("separates recent evidence by age instead of collapsing it into one score", () => {
    const totals = Array.from(
      { length: 90 },
      (_, age) =>
        calculateOpportunityScore(
          {
            ...baseInput,
            signals: [
              {
                sourceKey: "austin.permits",
                signalType: "TENANT_IMPROVEMENT",
                effectiveAt: new Date(
                  Date.parse(baseInput.asOf) - age * 86_400_000,
                ).toISOString(),
              },
            ],
          },
          phase1ScorePolicy,
        ).total,
    );

    expect(new Set(totals).size).toBeGreaterThanOrEqual(12);
    expect(totals[5]!).toBeGreaterThan(totals[80]!);
  });
});
