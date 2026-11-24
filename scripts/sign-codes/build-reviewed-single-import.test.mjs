import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

import { buildReviewedSingleImportSql } from "./build-reviewed-single-import.mjs";

const payload = {
  jurisdictionText: "Fontana, CA",
  status: "CITY_REFERENCE",
  scope: "COMMERCIAL_WALL",
  summary: { maxArea: { value: "Review required" } },
  sources: [{ url: "https://www.fontanaca.gov/" }],
};
const candidate = {
  jurisdictionKey: "US:CA:FONTANA:COMMERCIAL_WALL",
  payload,
  sourceSha256: "a".repeat(64),
};
const approval = {
  organizationId: "7",
  projectId: "42",
  reviewerUserId: "11111111-1111-4111-8111-111111111111",
  jurisdictionKey: candidate.jurisdictionKey,
  payloadSha256: createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex"),
  sourceSha256: candidate.sourceSha256,
  reviewedAt: "2026-11-22T00:00:00Z",
  nextReviewAt: "2026-12-22T00:00:00Z",
};

test("generates a scoped, append-only RPC call for a separately approved city rule", () => {
  const sql = buildReviewedSingleImportSql(candidate, approval);
  assert.match(sql, /select api\.publish_reviewed_sign_code_reference\(/);
  assert.match(sql, /7::bigint, 42::bigint/);
  assert.match(sql, /US:CA:FONTANA:COMMERCIAL_WALL/);
  assert.match(sql, /11111111-1111-4111-8111-111111111111/);
  assert.doesNotMatch(sql, /\b(?:update|delete|truncate)\b/i);
});

test("rejects an unapproved payload, source change, and foreign project identity", () => {
  assert.throws(
    () =>
      buildReviewedSingleImportSql(
        { ...candidate, payload: { ...payload, status: "CHANGED" } },
        approval,
      ),
    /matching approval/,
  );
  assert.throws(
    () =>
      buildReviewedSingleImportSql(
        { ...candidate, sourceSha256: "b".repeat(64) },
        approval,
      ),
    /matching approval/,
  );
  assert.throws(
    () =>
      buildReviewedSingleImportSql(candidate, { ...approval, projectId: "0" }),
    /IDs required/,
  );
});

test("preserves an explicitly reviewed missing source-byte baseline", () => {
  const sql = buildReviewedSingleImportSql(
    { ...candidate, sourceSha256: null },
    { ...approval, sourceSha256: null },
  );
  assert.match(sql, /'US:CA:FONTANA:COMMERCIAL_WALL'/);
  assert.match(sql, /, null,/);
  assert.match(sql, /SOURCE_BASELINE_MISSING/);
  assert.throws(
    () =>
      buildReviewedSingleImportSql(
        { ...candidate, sourceSha256: null },
        { ...approval, sourceSha256: undefined },
      ),
    /matching approval/,
  );
});
