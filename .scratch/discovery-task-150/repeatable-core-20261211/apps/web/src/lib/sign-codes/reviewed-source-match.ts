import { createHash } from "node:crypto";

import type { OfficialSourceCheck } from "./official-source-check";

const SHA256 = /^[a-f0-9]{64}$/;

/** A legal reviewer must approve both the exact source body set and the summary. */
export type ReviewedSignCodeVersion = Readonly<{
  jurisdictionKey: string;
  sourceUrls: readonly string[];
  sourceSha256: string;
  payload: Readonly<Record<string, unknown>>;
  payloadSha256: string;
  reviewedAt: string;
  nextReviewAt: string;
  reviewerUserId: string;
}>;

export type ReviewedSourceMatch =
  | Readonly<{ status: "REVIEW_REQUIRED" }>
  | Readonly<{ status: "MATCHED"; version: ReviewedSignCodeVersion }>;

/**
 * A changed web page is evidence, never a new legal rule. Only an already
 * approved exact-body version can be published without another manual review.
 */
export function matchReviewedSignCodeVersion(
  jurisdictionKey: string,
  check: OfficialSourceCheck & Readonly<{ allSourcesFetched?: boolean }>,
  approvedVersions: readonly ReviewedSignCodeVersion[],
): ReviewedSourceMatch {
  if (
    check.outcome !== "PENDING_REVIEW" ||
    !check.sourceSha256 ||
    check.allSourcesFetched !== true
  )
    return { status: "REVIEW_REQUIRED" };

  for (const version of approvedVersions) {
    if (
      version.jurisdictionKey !== jurisdictionKey ||
      !SHA256.test(version.sourceSha256) ||
      version.sourceSha256 !== check.sourceSha256 ||
      version.sourceUrls.length !== check.sourceUrls.length ||
      version.sourceUrls.some(
        (url, index) => url !== check.sourceUrls[index],
      ) ||
      !SHA256.test(version.payloadSha256) ||
      createHash("sha256")
        .update(JSON.stringify(version.payload))
        .digest("hex") !== version.payloadSha256 ||
      !Number.isFinite(Date.parse(version.reviewedAt)) ||
      !Number.isFinite(Date.parse(version.nextReviewAt)) ||
      Date.parse(version.nextReviewAt) <= Date.parse(check.checkedAt) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        version.reviewerUserId,
      )
    )
      continue;
    return { status: "MATCHED", version };
  }
  return { status: "REVIEW_REQUIRED" };
}
