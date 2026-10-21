import assert from "node:assert/strict";
import test from "node:test";

import {
  createPublicQualificationReview,
  mergeOpportunityPages,
  selectEvidenceAuditSample,
  selectMergeAuditSample,
  selectStratifiedOpportunitySample,
} from "./public-qualification-review.mjs";

function opportunity(id, bucket, signal, sourceKey = "sign") {
  return {
    id,
    bucket,
    signal,
    businessName: `Business ${id}`,
    address: `${id} Main St`,
    score: 70,
    signalDate: "2026-09-14T00:00:00.000Z",
    evidence: [
      {
        sourceKey,
        recordId: `record-${id}`,
        url: `https://example.test/data?q=${id}`,
        apiUrl: `https://example.test/api?id=${id}`,
      },
    ],
  };
}

test("merges cross-page sites without losing source evidence", () => {
  const merged = mergeOpportunityPages([
    [opportunity("one", "HOT", "Sign permit", "sign")],
    [
      {
        ...opportunity("one", "HOT", "Sign permit", "construction"),
        evidence: [
          {
            sourceKey: "construction",
            recordId: "record-construction",
            url: "https://example.test/data?q=construction",
            apiUrl: "https://example.test/api?id=construction",
          },
        ],
      },
    ],
  ]);

  assert.equal(merged.length, 1);
  assert.deepEqual(
    merged[0].evidence.map(({ sourceKey }) => sourceKey),
    ["construction", "sign"],
  );
});

test("selects a deterministic round-robin sample across bucket and signal strata", () => {
  const population = [
    opportunity("6", "HOT", "Sign permit"),
    opportunity("2", "HOT", "Sign permit"),
    opportunity("5", "REVIEW", "Tenant improvement"),
    opportunity("1", "REVIEW", "Tenant improvement"),
    opportunity("4", "NURTURE", "New business location"),
    opportunity("3", "NURTURE", "New business location"),
  ];

  const first = selectStratifiedOpportunitySample(population, 5);
  const second = selectStratifiedOpportunitySample(
    [...population].reverse(),
    5,
  );

  assert.deepEqual(first, second);
  assert.equal(first.length, 5);
  assert.deepEqual(
    new Set(first.map(({ bucket }) => bucket)),
    new Set(["HOT", "REVIEW", "NURTURE"]),
  );
});

test("never requests more review records than the population", () => {
  const population = [opportunity("1", "HOT", "Sign permit")];
  assert.equal(selectStratifiedOpportunitySample(population, 100).length, 1);
});

test("selects an independent evidence audit cohort per source", () => {
  const population = sourcesForAudit().flatMap(({ sourceKey }, sourceIndex) =>
    Array.from({ length: 3 }, (_, index) =>
      opportunity(`${sourceIndex}-${index}`, "NURTURE", "Signal", sourceKey),
    ),
  );
  const sample = selectEvidenceAuditSample(population, 2);

  assert.equal(sample.length, 8);
  assert.deepEqual(
    Object.fromEntries(
      sourcesForAudit().map(({ sourceKey }) => [
        sourceKey,
        sample.filter((item) => item.sourceKey === sourceKey).length,
      ]),
    ),
    Object.fromEntries(
      sourcesForAudit().map(({ sourceKey }) => [sourceKey, 2]),
    ),
  );
});

test("selects only multi-source sites for merge precision review", () => {
  const single = opportunity("single", "NURTURE", "Sign permit", "sign");
  const multi = opportunity("multi", "REVIEW", "Sign permit", "sign");
  multi.evidence.push({
    sourceKey: "construction",
    recordId: "construction-1",
    url: "https://example.test/data?q=construction-1",
    apiUrl: "https://example.test/api?id=construction-1",
  });

  const sample = selectMergeAuditSample([single, multi], 100);

  assert.equal(sample.length, 1);
  assert.equal(sample[0].opportunityId, "multi");
  assert.deepEqual(
    sample[0].evidence.map(({ sourceKey }) => sourceKey),
    ["construction", "sign"],
  );
  assert.equal(sample[0].review.verdict, null);
});

test("treats repeated display labels as collisions, not exact entity duplicates", async () => {
  const first = opportunity("intent-1", "REVIEW", "Sign permit", "sign");
  const second = opportunity("intent-2", "REVIEW", "Sign permit", "sign");
  second.businessName = first.businessName;
  second.address = first.address;
  const review = await createPublicQualificationReview({
    endpoint: "https://example.test/api/public-opportunities?limit=500",
    sampleSize: 2,
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        items: [first, second],
        rawRecords: 2,
        qualifiedRecords: 2,
        filteredRecords: 0,
        quarantined: 0,
        degradedSources: [],
        nextCursor: null,
      }),
    }),
  });

  assert.equal(review.population.displayCollisionOpportunities, 1);
  assert.equal(review.population.exactDuplicateOpportunities, 0);
  assert.equal(review.population.exactDuplicateRate, 0);
});

test("reports the same source evidence assigned to two opportunity identities as an exact duplicate", async () => {
  const first = opportunity("intent-1", "REVIEW", "Sign permit", "sign");
  const second = opportunity("intent-2", "REVIEW", "Sign permit", "sign");
  second.evidence = structuredClone(first.evidence);
  const review = await createPublicQualificationReview({
    endpoint: "https://example.test/api/public-opportunities?limit=500",
    sampleSize: 2,
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        items: [first, second],
        rawRecords: 2,
        qualifiedRecords: 2,
        filteredRecords: 0,
        quarantined: 0,
        degradedSources: [],
        nextCursor: null,
      }),
    }),
  });

  assert.equal(review.population.exactDuplicateOpportunities, 1);
  assert.equal(review.population.exactDuplicateRate, 0.5);
});

test("reports terminal population, merge, multi-source, and CO-only metrics", async () => {
  const sign = opportunity("site-1", "HOT", "Sign permit", "sign");
  const co = {
    ...opportunity("site-1", "HOT", "Sign permit", "co"),
    evidence: [
      {
        sourceKey: "austin.certificates_of_occupancy",
        recordId: "co-1",
        url: "https://example.test/data?q=co-1",
        apiUrl: "https://example.test/api?id=co-1",
      },
    ],
  };
  const responses = [
    {
      items: [sign],
      rawRecords: 3,
      qualifiedRecords: 2,
      filteredRecords: 1,
      quarantined: 0,
      degradedSources: [],
      nextCursor: "page-2",
    },
    {
      items: [co],
      rawRecords: 1,
      qualifiedRecords: 1,
      filteredRecords: 0,
      quarantined: 0,
      degradedSources: [],
      nextCursor: null,
    },
  ];
  const review = await createPublicQualificationReview({
    endpoint: "https://example.test/api/public-opportunities?limit=500",
    sampleSize: 1,
    capturedAt: "2026-09-14T00:00:00.000Z",
    fetchImpl: async () => ({
      ok: true,
      json: async () => responses.shift(),
    }),
  });

  assert.deepEqual(review.population, {
    pages: 2,
    rawRecords: 4,
    qualifiedRecords: 3,
    filteredRecords: 1,
    quarantinedRecords: 0,
    pageOpportunityRows: 2,
    uniqueOpportunities: 1,
    crossPageSiteMerges: 1,
    multiSourceOpportunities: 1,
    coOnlyOpportunities: 0,
    displayCollisionOpportunities: 0,
    exactDuplicateOpportunities: 0,
    exactDuplicateRate: 0,
    sourceKeys: ["austin.certificates_of_occupancy", "sign"],
  });
});

function sourcesForAudit() {
  return [
    { sourceKey: "austin.sign_banner_permits" },
    { sourceKey: "austin.construction_permits.commercial" },
    { sourceKey: "austin.certificates_of_occupancy" },
    { sourceKey: "texas.sales_tax_locations.austin" },
  ];
}
