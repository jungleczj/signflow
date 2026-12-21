import assert from "node:assert/strict";
import test from "node:test";

import { verifyPublicQualificationReview } from "./verify-public-qualification-review.mjs";

function reviewPack(verdicts, mergeVerdicts = ["CORRECT_MERGE"]) {
  return {
    ruleVersion: "phase1-signage-qualification-v1",
    acceptance: {
      requiredSampleSize: verdicts.length,
      requiredQualifiedPrecision: 0.7,
      maximumFalsePositiveRate: 0.3,
      requiredMergeSampleSize: mergeVerdicts.length,
      requiredHighConfidenceMergePrecision: 0.98,
    },
    sample: verdicts.map((verdict, index) => ({
      opportunityId: `opportunity-${index + 1}`,
      review: {
        verdict,
        reviewer: "Product Owner",
        reviewedAt: "2026-09-14T10:00:00.000Z",
        falsePositiveReason:
          verdict === "FALSE_POSITIVE" ? "Not a customer-facing site" : null,
      },
    })),
    mergeAuditSample: mergeVerdicts.map((verdict, index) => ({
      opportunityId: `merge-${index + 1}`,
      review: {
        verdict,
        reviewer: "Product Owner",
        reviewedAt: "2026-09-14T10:00:00.000Z",
        incorrectMergeReason:
          verdict === "INCORRECT_MERGE"
            ? "Different tenants at one address"
            : null,
      },
    })),
  };
}

test("fails closed when review decisions are missing", () => {
  const pack = reviewPack(["QUALIFIED", null]);
  const result = verifyPublicQualificationReview(pack);

  assert.equal(result.decision, "NO_GO");
  assert.ok(result.failures.includes("REVIEW_SAMPLE_INCOMPLETE"));
});

test("fails when qualified precision is below 70 percent", () => {
  const pack = reviewPack([
    "QUALIFIED",
    "QUALIFIED",
    "FALSE_POSITIVE",
    "FALSE_POSITIVE",
  ]);
  const result = verifyPublicQualificationReview(pack);

  assert.equal(result.decision, "NO_GO");
  assert.equal(result.metrics.qualifiedPrecision, 0.5);
  assert.equal(result.metrics.falsePositiveRate, 0.5);
  assert.ok(
    result.failures.includes("QUALIFIED_PRECISION_70_PERCENT_REQUIRED"),
  );
  assert.ok(
    result.failures.includes("FALSE_POSITIVE_RATE_MAX_30_PERCENT_REQUIRED"),
  );
});

test("passes exactly at the 70/30 acceptance boundary", () => {
  const pack = reviewPack([
    ...Array.from({ length: 7 }, () => "QUALIFIED"),
    ...Array.from({ length: 3 }, () => "FALSE_POSITIVE"),
  ]);
  const result = verifyPublicQualificationReview(pack);

  assert.equal(result.decision, "GO");
  assert.deepEqual(result.failures, []);
  assert.equal(result.metrics.reviewed, 10);
  assert.equal(result.metrics.qualifiedPrecision, 0.7);
  assert.equal(result.metrics.falsePositiveRate, 0.3);
});

test("requires a reason for every false positive", () => {
  const pack = reviewPack(["QUALIFIED", "FALSE_POSITIVE"]);
  pack.sample[1].review.falsePositiveReason = null;
  const result = verifyPublicQualificationReview(pack);

  assert.equal(result.decision, "NO_GO");
  assert.ok(result.failures.includes("FALSE_POSITIVE_REASON_REQUIRED"));
});

test("fails closed when merge review is incomplete or below 98 percent", () => {
  const incomplete = verifyPublicQualificationReview(
    reviewPack(["QUALIFIED"], [null]),
  );
  assert.ok(incomplete.failures.includes("MERGE_REVIEW_SAMPLE_INCOMPLETE"));

  const belowThreshold = verifyPublicQualificationReview(
    reviewPack(
      ["QUALIFIED"],
      [
        ...Array.from({ length: 97 }, () => "CORRECT_MERGE"),
        ...Array.from({ length: 3 }, () => "INCORRECT_MERGE"),
      ],
    ),
  );
  assert.equal(belowThreshold.decision, "NO_GO");
  assert.equal(belowThreshold.metrics.highConfidenceMergePrecision, 0.97);
  assert.ok(
    belowThreshold.failures.includes(
      "HIGH_CONFIDENCE_MERGE_PRECISION_98_PERCENT_REQUIRED",
    ),
  );
});

test("accepts merge precision exactly at 98 percent", () => {
  const result = verifyPublicQualificationReview(
    reviewPack(
      ["QUALIFIED"],
      [
        ...Array.from({ length: 98 }, () => "CORRECT_MERGE"),
        ...Array.from({ length: 2 }, () => "INCORRECT_MERGE"),
      ],
    ),
  );

  assert.equal(result.decision, "GO");
  assert.equal(result.metrics.highConfidenceMergePrecision, 0.98);
});
