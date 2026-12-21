import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  buildStateSnapshotImport,
  catalogGuidanceFromSource,
} from "./build-state-snapshot-import.mjs";

const hashJson = (value) => createHash("sha256").update(value).digest("hex");
const verifiedAt = "2026-11-30T02:03:30.068Z";
const report = {
  verifiedAt,
  sources: [
    {
      stateCode: "TX",
      stateName: "Texas",
      title: "Texas official sign guidance",
      url: "https://txdot.gov/sign",
      verdict: "VERIFIED",
      status: 200,
      sha256: "a".repeat(64),
    },
    {
      stateCode: "TX",
      stateName: "Texas",
      title: "Second reachable source",
      url: "https://txdot.gov/permit",
      verdict: "VERIFIED",
      status: 200,
      sha256: "b".repeat(64),
    },
    {
      stateCode: "TX",
      stateName: "Texas",
      title: "Blocked source",
      url: "https://txdot.gov/blocked",
      verdict: "UNREACHABLE",
      status: 403,
      sha256: null,
    },
    {
      stateCode: "AZ",
      stateName: "Arizona",
      title: "Only source blocked",
      url: "https://azdot.gov/sign",
      verdict: "UNREACHABLE",
      status: 403,
      sha256: null,
    },
  ],
};

test("emits one state row only for states with a verified link", () => {
  const rows = buildStateSnapshotImport(report, { hashJson });
  assert.equal(rows.length, 1);
  const row = rows[0];
  assert.equal(row.jurisdictionKey, "US:TX:STATE");
  assert.equal(row.ruleScope, "STATE");
  assert.equal(row.primarySourceUrl, "https://txdot.gov/sign");
  assert.equal(row.primarySourceAccessible, true);
  assert.equal(row.primarySourceHttpStatus, 200);
  assert.equal(row.primarySourceCheckedAt, verifiedAt);
  assert.equal(row.sourceSha256, "a".repeat(64));
});

test("excludes unreachable links from payload sources", () => {
  const row = buildStateSnapshotImport(report, { hashJson })[0];
  const urls = row.payload.sources.map((s) => s.url);
  assert.deepEqual(urls, ["https://txdot.gov/sign", "https://txdot.gov/permit"]);
  assert.ok(!urls.includes("https://txdot.gov/blocked"));
});

test("renders real three fields instead of a local-review placeholder", () => {
  const guidanceByState = catalogGuidanceFromSource(`
    {
      stateCode: "TX",
      stateName: "Texas",
      guidance: [
        "A maximum area of 672 square feet with a maximum height of 14 feet applies. Permits are required.",
      ],
      sources: [],
    },
  `);
  const row = buildStateSnapshotImport(report, {
    hashJson,
    guidanceByState,
  })[0];
  assert.equal(row.payload.summary.maxArea.value, "672 sq ft");
  assert.equal(row.payload.summary.permit.value, "Permit required under cited official source");
  assert.equal(row.payload.summary.height.value, "14 ft");
  assert.equal(row.payload.scope, "OFFICIAL_REFERENCE");
  assert.equal(row.payload.summary.applicability, "Official sign requirements for this location");
  assert.ok(!JSON.stringify(row.payload).includes("Local review required"));
  assert.equal(row.payloadSha256, hashJson(JSON.stringify(row.payload)));
});

test("requires a hash function", () => {
  assert.throws(
    () => buildStateSnapshotImport(report, {}),
    /hashJson option is required/,
  );
});
