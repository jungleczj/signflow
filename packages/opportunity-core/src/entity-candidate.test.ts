import { describe, expect, it } from "vitest";

import { buildEntityCandidates } from "./entity-candidate";

describe("buildEntityCandidates", () => {
  it("produces 300 reviewable pairs without ever auto-merging", () => {
    const entities = Array.from({ length: 300 }, (_, index) => [
      {
        id: `left-${index}`,
        organizationId: "org-1",
        normalizedName: `shop ${index}`,
        normalizedAddress: `${index} main st suite 1`,
        stablePlaceId: `place-${index}`,
      },
      {
        id: `right-${index}`,
        organizationId: "org-1",
        normalizedName: `shop ${index}`,
        normalizedAddress: `${index} main st suite 1`,
        stablePlaceId: `place-${index}`,
      },
    ]).flat();

    const candidates = buildEntityCandidates(entities);

    expect(candidates).toHaveLength(300);
    expect(
      candidates.every(({ disposition }) => disposition === "REVIEW"),
    ).toBe(true);
    expect(
      candidates.every(({ confidenceBps }) => confidenceBps === 10_000),
    ).toBe(true);
  });

  it("does not join tenants or merge same-brand stores at different addresses", () => {
    const candidates = buildEntityCandidates([
      {
        id: "a",
        organizationId: "org-1",
        normalizedName: "ritual coffee",
        normalizedAddress: "100 main st",
      },
      {
        id: "b",
        organizationId: "org-2",
        normalizedName: "ritual coffee",
        normalizedAddress: "100 main st",
      },
      {
        id: "c",
        organizationId: "org-1",
        normalizedName: "ritual coffee",
        normalizedAddress: "900 market st",
      },
    ]);

    expect(candidates).toEqual([]);
  });

  it("returns stable pair ordering regardless of input order", () => {
    const entities = [
      {
        id: "z",
        organizationId: "org-1",
        normalizedName: "northstar",
        normalizedAddress: "1 lake st",
      },
      {
        id: "a",
        organizationId: "org-1",
        normalizedName: "northstar",
        normalizedAddress: "1 lake st",
      },
    ];

    expect(buildEntityCandidates(entities)).toEqual(
      buildEntityCandidates([...entities].reverse()),
    );
  });
});
