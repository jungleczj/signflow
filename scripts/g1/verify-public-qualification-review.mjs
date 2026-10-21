import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const DEFAULT_INPUT =
  ".scratch/phase-1-opportunity-discovery/g1-public-qualification-review.candidate.json";

export function verifyPublicQualificationReview(pack) {
  const failures = [];
  const sample = Array.isArray(pack?.sample) ? pack.sample : [];
  const requiredSampleSize = pack?.acceptance?.requiredSampleSize;
  const requiredQualifiedPrecision =
    pack?.acceptance?.requiredQualifiedPrecision;
  const maximumFalsePositiveRate = pack?.acceptance?.maximumFalsePositiveRate;
  const mergeSample = Array.isArray(pack?.mergeAuditSample)
    ? pack.mergeAuditSample
    : [];
  const requiredMergeSampleSize = pack?.acceptance?.requiredMergeSampleSize;
  const requiredHighConfidenceMergePrecision =
    pack?.acceptance?.requiredHighConfidenceMergePrecision;

  if (
    !Number.isInteger(requiredSampleSize) ||
    requiredSampleSize < 1 ||
    sample.length !== requiredSampleSize
  ) {
    failures.push("REVIEW_SAMPLE_SIZE_MISMATCH");
  }

  let qualified = 0;
  let falsePositive = 0;
  let incomplete = 0;
  let missingFalsePositiveReason = 0;
  for (const item of sample) {
    const review = item?.review;
    if (
      !["QUALIFIED", "FALSE_POSITIVE"].includes(review?.verdict) ||
      !nonEmpty(review?.reviewer) ||
      !isIsoDate(review?.reviewedAt)
    ) {
      incomplete += 1;
      continue;
    }
    if (review.verdict === "QUALIFIED") qualified += 1;
    if (review.verdict === "FALSE_POSITIVE") {
      falsePositive += 1;
      if (!nonEmpty(review.falsePositiveReason)) {
        missingFalsePositiveReason += 1;
      }
    }
  }
  if (incomplete > 0) failures.push("REVIEW_SAMPLE_INCOMPLETE");
  if (missingFalsePositiveReason > 0) {
    failures.push("FALSE_POSITIVE_REASON_REQUIRED");
  }

  const reviewed = qualified + falsePositive;
  const qualifiedPrecision = reviewed === 0 ? null : qualified / reviewed;
  const falsePositiveRate = reviewed === 0 ? null : falsePositive / reviewed;
  if (
    typeof qualifiedPrecision !== "number" ||
    typeof requiredQualifiedPrecision !== "number" ||
    qualifiedPrecision < requiredQualifiedPrecision
  ) {
    failures.push("QUALIFIED_PRECISION_70_PERCENT_REQUIRED");
  }
  if (
    typeof falsePositiveRate !== "number" ||
    typeof maximumFalsePositiveRate !== "number" ||
    falsePositiveRate > maximumFalsePositiveRate
  ) {
    failures.push("FALSE_POSITIVE_RATE_MAX_30_PERCENT_REQUIRED");
  }

  if (
    !Number.isInteger(requiredMergeSampleSize) ||
    requiredMergeSampleSize < 1 ||
    mergeSample.length !== requiredMergeSampleSize
  ) {
    failures.push("MERGE_REVIEW_SAMPLE_SIZE_MISMATCH");
  }
  let correctMerges = 0;
  let incorrectMerges = 0;
  let incompleteMergeReviews = 0;
  let missingIncorrectMergeReason = 0;
  for (const item of mergeSample) {
    const review = item?.review;
    if (
      !["CORRECT_MERGE", "INCORRECT_MERGE"].includes(review?.verdict) ||
      !nonEmpty(review?.reviewer) ||
      !isIsoDate(review?.reviewedAt)
    ) {
      incompleteMergeReviews += 1;
      continue;
    }
    if (review.verdict === "CORRECT_MERGE") correctMerges += 1;
    if (review.verdict === "INCORRECT_MERGE") {
      incorrectMerges += 1;
      if (!nonEmpty(review.incorrectMergeReason)) {
        missingIncorrectMergeReason += 1;
      }
    }
  }
  if (incompleteMergeReviews > 0) {
    failures.push("MERGE_REVIEW_SAMPLE_INCOMPLETE");
  }
  if (missingIncorrectMergeReason > 0) {
    failures.push("INCORRECT_MERGE_REASON_REQUIRED");
  }
  const reviewedMerges = correctMerges + incorrectMerges;
  const highConfidenceMergePrecision =
    reviewedMerges === 0 ? null : correctMerges / reviewedMerges;
  if (
    typeof highConfidenceMergePrecision !== "number" ||
    typeof requiredHighConfidenceMergePrecision !== "number" ||
    highConfidenceMergePrecision < requiredHighConfidenceMergePrecision
  ) {
    failures.push("HIGH_CONFIDENCE_MERGE_PRECISION_98_PERCENT_REQUIRED");
  }

  return {
    decision: failures.length === 0 ? "GO" : "NO_GO",
    failures,
    metrics: {
      required: requiredSampleSize ?? null,
      reviewed,
      incomplete,
      qualified,
      falsePositive,
      qualifiedPrecision,
      falsePositiveRate,
      reviewedMerges,
      incompleteMergeReviews,
      correctMerges,
      incorrectMerges,
      highConfidenceMergePrecision,
    },
  };
}

function nonEmpty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isIsoDate(value) {
  return (
    nonEmpty(value) &&
    !Number.isNaN(Date.parse(value)) &&
    /^\d{4}-\d{2}-\d{2}T/.test(value)
  );
}

async function main() {
  const inputIndex = process.argv.indexOf("--input");
  const input = inputIndex >= 0 ? process.argv[inputIndex + 1] : DEFAULT_INPUT;
  if (!input) throw new Error("G1_REVIEW_INPUT_REQUIRED");
  const pack = JSON.parse(await readFile(input, "utf8"));
  const result = verifyPublicQualificationReview(pack);
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  if (result.decision !== "GO") process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await main();
}
