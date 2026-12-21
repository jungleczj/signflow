import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSourceCheckImportSql } from "./build-source-check-import.mjs";

const stateCodes = [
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
const keys = [
  ...stateCodes.map((code) => `US:${code}:STATE`),
  "US:CA:FONTANA:COMMERCIAL_WALL",
  "US:CA:FONTANA:GENERAL",
];
const report = {
  checkedAt: "2026-12-03T05:37:00.000Z",
  checks: keys.map((jurisdictionKey, index) => ({
    jurisdictionKey,
    snapshotId: String(index + 1),
    outcome: "BASELINE_MISSING",
    sources: [
      { url: "https://example.gov", status: 200, sha256: "a".repeat(64) },
    ],
  })),
};

test("source-check import is append-only and requires snapshot IDs and actor", () => {
  assert.throws(() => buildSourceCheckImportSql(report, null), /actor-key/);
  const missing = structuredClone(report);
  missing.checks[0].snapshotId = null;
  assert.throws(
    () => buildSourceCheckImportSql(missing, "sign-code-monthly"),
    /Snapshot ID/,
  );
  const sql = buildSourceCheckImportSql(report, "sign-code-monthly");
  assert.equal((sql.match(/sign-code-check:/g) ?? []).length, 53);
  assert.match(sql, /on conflict \(run_key\) do nothing/);
  assert.match(sql, /actor_key, details/);
  assert.doesNotMatch(sql, /update app\.sign_code_reference_snapshots/i);
});
