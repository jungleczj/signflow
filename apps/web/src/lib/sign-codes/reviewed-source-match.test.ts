import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { matchReviewedSignCodeVersion } from "./reviewed-source-match";

const payload = {
  status: "MUNICIPAL_REFERENCE",
  scope: "MUNICIPAL_CONDITIONAL",
  summary: { maxArea: { value: "reviewed value" } },
  sources: [{ url: "https://fontanaca.gov/rule" }],
};
const digest = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const check = {
  outcome: "PENDING_REVIEW" as const,
  sourceUrls: ["https://fontanaca.gov/rule"],
  sourceSha256: "a".repeat(64),
  allSourcesFetched: true,
  checkedAt: "2026-11-23T00:00:00Z",
  nextCheckAt: "2026-11-24T00:00:00Z",
};
const version = {
  jurisdictionKey: "US:CA:FONTANA:COMMERCIAL_WALL",
  sourceUrls: check.sourceUrls,
  sourceSha256: check.sourceSha256,
  payload,
  payloadSha256: digest(payload),
  reviewedAt: "2026-11-22T00:00:00Z",
  nextReviewAt: "2026-12-22T00:00:00Z",
  reviewerUserId: "00000000-0000-4000-8000-000000000001",
};

describe("reviewed official-source match", () => {
  it("never publishes a fetched body without an approved exact version", () => {
    expect(
      matchReviewedSignCodeVersion(version.jurisdictionKey, check, []),
    ).toEqual({ status: "REVIEW_REQUIRED" });
  });

  it("accepts only the matching reviewed source and payload version", () => {
    expect(
      matchReviewedSignCodeVersion(version.jurisdictionKey, check, [version]),
    ).toEqual({ status: "MATCHED", version });
  });

  it.each([
    { sourceSha256: "b".repeat(64) },
    { sourceUrls: ["https://fontanaca.gov/other"] },
    { payloadSha256: "b".repeat(64) },
    { reviewerUserId: "not-reviewed" },
    { nextReviewAt: "2026-11-22T00:00:00Z" },
  ])("rejects mismatched or stale approval: %o", (change) => {
    expect(
      matchReviewedSignCodeVersion(version.jurisdictionKey, check, [
        { ...version, ...change },
      ]),
    ).toEqual({ status: "REVIEW_REQUIRED" });
  });

  it("rejects an unavailable source check", () => {
    expect(
      matchReviewedSignCodeVersion(
        version.jurisdictionKey,
        { ...check, outcome: "SOURCE_UNAVAILABLE" },
        [version],
      ),
    ).toEqual({ status: "REVIEW_REQUIRED" });
  });

  it("rejects partial or unverified source fetches", () => {
    expect(
      matchReviewedSignCodeVersion(
        version.jurisdictionKey,
        { ...check, allSourcesFetched: false },
        [version],
      ),
    ).toEqual({ status: "REVIEW_REQUIRED" });
  });
});
