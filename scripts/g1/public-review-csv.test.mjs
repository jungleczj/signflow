import assert from "node:assert/strict";
import test from "node:test";

import {
  applyReviewCsv,
  createReviewCsvFiles,
  parseCsv,
  serializeCsv,
} from "./public-review-csv.mjs";

function pack() {
  return {
    acceptance: { requiredSampleSize: 1, requiredMergeSampleSize: 1 },
    sample: [
      {
        sampleNumber: 1,
        opportunityId: "opportunity-1",
        bucket: "REVIEW",
        score: 70,
        signal: "Tenant improvement",
        businessName: 'Cafe, "North"',
        address: "1 Main St\nSuite 2",
        evidence: [
          {
            sourceKey: "construction",
            recordId: "record-1",
            dataPageUrl: "https://example.test/data?q=record-1",
          },
        ],
        review: {
          verdict: null,
          reviewer: null,
          reviewedAt: null,
          falsePositiveReason: null,
        },
      },
    ],
    mergeAuditSample: [
      {
        sampleNumber: 1,
        opportunityId: "opportunity-2",
        businessName: "Retail North",
        address: "2 Main St",
        signal: "Sign permit",
        evidence: [
          {
            sourceKey: "sign",
            recordId: "sign-1",
            dataPageUrl: "https://example.test/data?q=sign-1",
          },
          {
            sourceKey: "tax",
            recordId: "tax-1",
            dataPageUrl: "https://example.test/data?q=tax-1",
          },
        ],
        review: {
          verdict: null,
          reviewer: null,
          reviewedAt: null,
          incorrectMergeReason: null,
        },
      },
    ],
  };
}

test("exports RFC4180-safe qualification and merge worksheets", () => {
  const files = createReviewCsvFiles(pack());
  const qualification = parseCsv(files.qualificationCsv);
  const merge = parseCsv(files.mergeCsv);

  assert.equal(qualification.length, 1);
  assert.equal(qualification[0].business_name, 'Cafe, "North"');
  assert.equal(qualification[0].address, "1 Main St\nSuite 2");
  assert.equal(qualification[0].verdict, "");
  assert.equal(merge.length, 1);
  assert.match(merge[0].evidence, /sign:sign-1/);
  assert.match(merge[0].evidence, /tax:tax-1/);
});

test("imports completed worksheets without changing source evidence", () => {
  const source = pack();
  const files = createReviewCsvFiles(source);
  const qualificationRows = parseCsv(files.qualificationCsv);
  qualificationRows[0].verdict = "QUALIFIED";
  qualificationRows[0].reviewer = "owner@example.com";
  qualificationRows[0].reviewed_at = "2026-09-17T01:00:00.000Z";
  const qualificationCsv = serializeCsv(qualificationRows);
  const mergeRows = parseCsv(files.mergeCsv);
  mergeRows[0].verdict = "CORRECT_MERGE";
  mergeRows[0].reviewer = "owner@example.com";
  mergeRows[0].reviewed_at = "2026-09-17T01:01:00.000Z";
  const mergeCsv = serializeCsv(mergeRows);
  const imported = applyReviewCsv(source, { qualificationCsv, mergeCsv });

  assert.equal(imported.sample[0].review.verdict, "QUALIFIED");
  assert.equal(imported.mergeAuditSample[0].review.verdict, "CORRECT_MERGE");
  assert.deepEqual(imported.sample[0].evidence, source.sample[0].evidence);
});

test("fails closed on missing rows, unknown verdicts, and missing negative reasons", () => {
  const source = pack();
  const files = createReviewCsvFiles(source);

  assert.throws(
    () =>
      applyReviewCsv(source, {
        qualificationCsv: files.qualificationCsv.split("\n")[0] + "\n",
        mergeCsv: files.mergeCsv,
      }),
    /G1_QUALIFICATION_REVIEW_ROWS_MISMATCH/,
  );
  assert.throws(
    () =>
      applyReviewCsv(source, {
        qualificationCsv: reviewedQualificationCsv(files, "MAYBE", ""),
        mergeCsv: files.mergeCsv,
      }),
    /G1_QUALIFICATION_VERDICT_INVALID/,
  );
  assert.throws(
    () =>
      applyReviewCsv(source, {
        qualificationCsv: reviewedQualificationCsv(files, "FALSE_POSITIVE", ""),
        mergeCsv: files.mergeCsv,
      }),
    /G1_QUALIFICATION_NEGATIVE_REASON_REQUIRED/,
  );
});

test("rejects edits to the immutable opportunity and evidence columns", () => {
  const source = pack();
  const files = createReviewCsvFiles(source);
  const rows = parseCsv(files.qualificationCsv);
  rows[0].evidence = "tampered:record";

  assert.throws(
    () =>
      applyReviewCsv(source, {
        qualificationCsv: serializeCsv(rows),
        mergeCsv: files.mergeCsv,
      }),
    /G1_QUALIFICATION_IMMUTABLE_COLUMN_CHANGED:evidence/,
  );
});

function reviewedQualificationCsv(files, verdict, reason) {
  const rows = parseCsv(files.qualificationCsv);
  rows[0].verdict = verdict;
  rows[0].reviewer = "owner@example.com";
  rows[0].reviewed_at = "2026-09-17T01:00:00.000Z";
  rows[0].reason = reason;
  return serializeCsv(rows);
}
