import { describe, expect, it } from "vitest";

import {
  filterDiscoveryOpportunities,
  readDiscoveryQuery,
} from "./discovery-query";
import type { OpportunityRecord } from "./read-model";

function opportunity(
  id: string,
  overrides: Partial<OpportunityRecord> = {},
): OpportunityRecord {
  return {
    id,
    organizationId: "organization-test",
    businessName: "Example storefront",
    address: "100 Example Street, Austin, TX",
    signal: "Sign permit",
    signalDate: "2026-12-01T00:00:00.000Z",
    distance: null,
    score: 80,
    bucket: "HOT",
    scorePolicyVersion: null,
    scoreBreakdown: null,
    sourceCount: 1,
    assigneeUserId: null,
    nextAction: null,
    nextActionDueAt: null,
    stage: "NEW",
    version: 1,
    latitude: null,
    longitude: null,
    evidence: [],
    ...overrides,
  };
}

describe("readDiscoveryQuery", () => {
  it("applies identical trimming to raw workspace and parsed HTTP queries", () => {
    const input = {
      query: "  coffee  ",
      bucket: "ALL" as const,
      sort: "score-desc" as const,
    };
    const records = [opportunity("trim", { businessName: "Coffee fixture" })];
    expect(
      filterDiscoveryOpportunities(records, input).map((record) => record.id),
    ).toEqual(["trim"]);
    expect(
      filterDiscoveryOpportunities(records, { ...input, query: "   " }),
    ).toEqual(records);
  });
  it("supplies defaults and trims the shared query", () => {
    expect(readDiscoveryQuery(new URLSearchParams())).toEqual({
      query: "",
      bucket: "ALL",
      sort: "score-desc",
    });
    expect(
      readDiscoveryQuery(
        new URLSearchParams({
          q: "  Example  ",
          bucket: "REVIEW",
          sort: "newest",
        }),
      ),
    ).toEqual({ query: "Example", bucket: "REVIEW", sort: "newest" });
  });

  it("accepts 200 trimmed characters and rejects a longer query", () => {
    expect(
      readDiscoveryQuery(new URLSearchParams({ q: ` ${"x".repeat(200)} ` }))
        .query,
    ).toHaveLength(200);
    expect(() =>
      readDiscoveryQuery(new URLSearchParams({ q: "x".repeat(201) })),
    ).toThrow("DISCOVERY_QUERY_TOO_LONG");
  });

  it.each(["ARCHIVE", "hot", "", "HOT,REVIEW"])(
    "rejects unsupported bucket %j",
    (bucket) => {
      expect(() => readDiscoveryQuery(new URLSearchParams({ bucket }))).toThrow(
        "DISCOVERY_BUCKET_INVALID",
      );
    },
  );

  it.each(["priority", "", "score-desc,newest"])(
    "rejects unsupported sort %j",
    (sort) => {
      expect(() => readDiscoveryQuery(new URLSearchParams({ sort }))).toThrow(
        "DISCOVERY_SORT_INVALID",
      );
    },
  );
});

describe("filterDiscoveryOpportunities", () => {
  const records = [
    opportunity("business", { businessName: "River Cafe" }),
    opportunity("address", { address: "42 River Road" }),
    opportunity("signal", { signal: "Riverfront tenant improvement" }),
    opportunity("unrelated", { bucket: "REVIEW" }),
  ];

  it("filters actual signal type and event age against the same observed catalog time", () => {
    const items = [
      opportunity("recent", {
        signal: "Tenant improvement",
        signalDate: "2026-12-02T00:00:00Z",
      }),
      opportunity("old", {
        signal: "Tenant improvement",
        signalDate: "2026-11-03T00:00:00Z",
      }),
      opportunity("sign", {
        signal: "Sign permit",
        signalDate: "2026-12-02T00:00:00Z",
      }),
    ];
    expect(
      filterDiscoveryOpportunities(items, {
        query: "",
        bucket: "ALL",
        sort: "newest",
        signalType: "TENANT_IMPROVEMENT",
        days: 7,
        asOf: "2026-12-03T00:00:00Z",
      }).map((item) => item.id),
    ).toEqual(["recent"]);
  });
  it("searches business, address and signal without case sensitivity", () => {
    const input = readDiscoveryQuery(new URLSearchParams({ q: " RIVER " }));
    expect(
      filterDiscoveryOpportunities(records, input).map((item) => item.id),
    ).toEqual(["address", "business", "signal"]);
  });

  it("combines the query with a bucket filter", () => {
    const input = readDiscoveryQuery(
      new URLSearchParams({ q: "example", bucket: "REVIEW" }),
    );
    expect(
      filterDiscoveryOpportunities(records, input).map((item) => item.id),
    ).toEqual(["unrelated"]);
  });

  it("sorts scores with newest secondary, missing scores last, then stable ID", () => {
    const items = [
      opportunity("missing", { score: null, signalDate: "2026-12-03" }),
      opportunity("z"),
      opportunity("older", { signalDate: "2026-11-30" }),
      opportunity("a"),
      opportunity("higher", { score: 90 }),
    ];
    const original = [...items];
    const input = readDiscoveryQuery(new URLSearchParams());
    expect(
      filterDiscoveryOpportunities(items, input).map((item) => item.id),
    ).toEqual(["higher", "a", "z", "older", "missing"]);
    expect(items).toEqual(original);
  });

  it("sorts newest by actual time with unavailable dates last and ID ties", () => {
    const items = [
      opportunity("missing", { signalDate: "" }),
      opportunity("z", { signalDate: "2026-12-01T04:00:00Z" }),
      opportunity("a", { signalDate: "2026-12-01T04:00:00Z" }),
      opportunity("latest", { signalDate: "2026-11-30T23:00:00-08:00" }),
    ];
    const input = readDiscoveryQuery(new URLSearchParams({ sort: "newest" }));
    expect(
      filterDiscoveryOpportunities(items, input).map((item) => item.id),
    ).toEqual(["latest", "a", "z", "missing"]);
  });

  it("sorts distance ascending, preserves zero, puts null last and breaks ID ties", () => {
    const items = [
      opportunity("missing", { distance: null }),
      opportunity("z", { distance: 2 }),
      opportunity("a", { distance: 2 }),
      opportunity("nearest", { distance: 0 }),
    ];
    const input = readDiscoveryQuery(new URLSearchParams({ sort: "distance" }));
    expect(
      filterDiscoveryOpportunities(items, input).map((item) => item.id),
    ).toEqual(["nearest", "a", "z", "missing"]);
  });
});
