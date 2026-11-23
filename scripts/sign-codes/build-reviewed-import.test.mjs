import assert from "node:assert/strict";
import { test } from "node:test";
import { buildArchiveCandidates } from "./build-archive-candidates.mjs";
import { buildReviewedImportSql } from "./build-reviewed-import.mjs";

const states = [
  "AL",
  "AK",
  "AZ",
  "AR",
  "CA",
  "CO",
  "CT",
  "DE",
  "FL",
  "GA",
  "HI",
  "ID",
  "IL",
  "IN",
  "IA",
  "KS",
  "KY",
  "LA",
  "ME",
  "MD",
  "MA",
  "MI",
  "MN",
  "MS",
  "MO",
  "MT",
  "NE",
  "NV",
  "NH",
  "NJ",
  "NM",
  "NY",
  "NC",
  "ND",
  "OH",
  "OK",
  "OR",
  "PA",
  "RI",
  "SC",
  "SD",
  "TN",
  "TX",
  "UT",
  "VT",
  "VA",
  "WA",
  "WV",
  "WI",
  "WY",
  "DC",
];
const references = Object.fromEntries(
  states.map((stateCode) => [
    stateCode,
    {
      stateCode,
      stateName: stateCode,
      reviewRequired: false,
      sources: [{ title: "Official", url: "https://example.gov" }],
      guidance: [],
    },
  ]),
);
const rows = buildArchiveCandidates(
  references,
  () => ({
    status: "MUNICIPAL_REFERENCE",
    scope: "MUNICIPAL_CONDITIONAL",
    sources: [],
    summary: {},
  }),
  "2026-11-22",
);
const approved = {
  approvedRows: rows.map(({ jurisdictionKey, payloadSha256 }) => ({
    jurisdictionKey,
    payloadSha256,
  })),
};
const reviewer = "11111111-1111-4111-8111-111111111111";

test("requires explicit review of every candidate and a real actor identifier", () => {
  assert.throws(() => buildReviewedImportSql(rows, approved, null), /UUID/);
  assert.throws(
    () =>
      buildReviewedImportSql(
        rows,
        { approvedRows: approved.approvedRows.slice(1) },
        reviewer,
      ),
    /53/,
  );
  const changed = structuredClone(rows);
  changed[0].payload.maxArea = "123 sq ft";
  assert.throws(
    () => buildReviewedImportSql(changed, approved, reviewer),
    /Unapproved or modified/,
  );
});

test("emits idempotent, reviewable SQL without a cloud connection", () => {
  const sql = buildReviewedImportSql(rows, approved, reviewer);
  assert.equal((sql.match(/sign-code:US:/g) ?? []).length, 53);
  assert.match(sql, /on conflict \(idempotency_key\) do nothing/);
  assert.match(sql, /actor_user_id, idempotency_key/);
  assert.match(sql, /null, '2026-11-22'::timestamptz/);
  assert.doesNotMatch(sql, /delete|update app\.sign_code_reference_snapshots/i);
});
