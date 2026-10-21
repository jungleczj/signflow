import { describe, expect, it } from "vitest";

import { calculateOpportunityScore } from "./score-breakdown";
import { phase1ScorePolicy } from "./score-policy";

const baseInput = {
  asOf: "2026-09-02T00:00:00.000Z",
  signals: [
    {
      sourceKey: "texas.sales-tax",
      signalType: "NEW_BUSINESS_REGISTRATION",
      effectiveAt: "2026-09-20T00:00:00.000Z",
    },
    {
      sourceKey: "austin.permits",
      signalType: "TENANT_IMPROVEMENT",
      effectiveAt: "2026-09-25T00:00:00.000Z",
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
} as const;

describe("calculateOpportunityScore", () => {
  it("returns a bounded integer breakdown and policy version", () => {
    const score = calculateOpportunityScore(baseInput, phase1ScorePolicy);

    expect(score).toMatchObject({
      policyVersion: "phase1-v2",
      intent: 25,
      timing: 20,
      fit: 17,
      reachability: 10,
      corroboration: 10,
      penalties: 0,
      total: 82,
      bucket: "HOT",
    });
    expect(Number.isInteger(score.total)).toBe(true);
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

    expect(score.intent).toBe(40);
    expect(score.fit).toBe(20);
    expect(score.penalties).toBe(100);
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
    const totals = Array.from({ length: 90 }, (_, age) =>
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
