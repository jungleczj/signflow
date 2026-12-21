import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildArchiveCandidateForKey,
  buildArchiveCandidates,
} from "./build-archive-candidates.mjs";

test("emits review-only candidates and never invents source hashes", () => {
  const sources = [{ title: "Official", url: "https://example.gov" }];
  const rows = buildArchiveCandidates(
    {
      CA: {
        stateCode: "CA",
        stateName: "California",
        reviewRequired: false,
        sources,
        guidance: [],
      },
    },
    () => ({
      status: "MUNICIPAL_REFERENCE",
      scope: "MUNICIPAL_CONDITIONAL",
      sources,
      summary: {},
    }),
    "2026-11-22",
  );
  assert.equal(rows.length, 3);
  assert(
    rows.every((row) => row.reviewStatus === "CANDIDATE_REQUIRES_APPROVAL"),
  );
  assert(rows.every((row) => row.sourceSha256 === null));
  assert(rows.every((row) => /^[0-9a-f]{64}$/.test(row.payloadSha256)));
  assert.equal(
    rows.find((row) => row.jurisdictionKey === "US:CA:STATE").payload.summary
      .maxArea.value,
    "Local review required",
  );
  assert.equal(
    buildArchiveCandidateForKey(
      {
        CA: {
          stateCode: "CA",
          stateName: "California",
          reviewRequired: false,
          sources,
          guidance: [],
        },
      },
      () => ({
        status: "MUNICIPAL_REFERENCE",
        scope: "MUNICIPAL_CONDITIONAL",
        sources,
        summary: {},
      }),
      "2026-11-22",
      "US:CA:SAN_FRANCISCO:GENERAL",
    ),
    null,
  );
});
