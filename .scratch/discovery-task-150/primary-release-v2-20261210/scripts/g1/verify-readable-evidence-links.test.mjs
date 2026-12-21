import assert from "node:assert/strict";
import test from "node:test";

import { verifyReadableEvidenceLinks } from "./verify-readable-evidence-links.mjs";

const sources = [
  ["austin.sign_banner_permits", "8wgz-z8nv"],
  ["austin.construction_permits.commercial", "3syk-w9eu"],
  ["austin.certificates_of_occupancy", "f9mz-m6dy"],
  ["texas.sales_tax_locations.austin", "3kx8-uryv"],
];

function pack(recordsPerSource = 20) {
  return {
    sample: sources.flatMap(([sourceKey, dataset]) =>
      Array.from({ length: recordsPerSource }, (_, index) => ({
        evidence: [
          {
            sourceKey,
            recordId: `${sourceKey}-${index}`,
            dataPageUrl: `https://${sourceKey.startsWith("texas") ? "data.texas.gov" : "data.austintexas.gov"}/d/${dataset}/data_preview?q=${sourceKey}-${index}`,
          },
        ],
      })),
    ),
  };
}

test("accepts four sources with 20 distinct readable record links each", async () => {
  const result = await verifyReadableEvidenceLinks(pack(), {
    fetchImpl: async (url) => ({
      ok: true,
      status: 200,
      url: String(url),
      headers: { get: () => "text/html; charset=utf-8" },
    }),
  });

  assert.equal(result.decision, "GO");
  assert.equal(result.metrics.checked, 80);
  assert.equal(result.metrics.broken, 0);
  assert.deepEqual(result.metrics.bySource, {
    "austin.certificates_of_occupancy": 20,
    "austin.construction_permits.commercial": 20,
    "austin.sign_banner_permits": 20,
    "texas.sales_tax_locations.austin": 20,
  });
});

test("uses the dedicated evidence audit cohort when the quality sample is sparse", async () => {
  const input = pack();
  input.evidenceAuditSample = input.sample.flatMap((item) => item.evidence);
  input.sample = [];
  const result = await verifyReadableEvidenceLinks(input, {
    fetchImpl: async (url) => ({
      ok: true,
      status: 200,
      url: String(url),
      headers: { get: () => "text/html" },
    }),
  });

  assert.equal(result.decision, "GO");
  assert.equal(result.metrics.checked, 80);
});

test("fails closed when a source has fewer than 20 links", async () => {
  const result = await verifyReadableEvidenceLinks(pack(19), {
    fetchImpl: async () => {
      throw new Error("must not fetch an incomplete cohort");
    },
  });

  assert.equal(result.decision, "NO_GO");
  assert.ok(result.failures.includes("READABLE_EVIDENCE_4X20_REQUIRED"));
  assert.equal(result.metrics.checked, 0);
});

test("rejects machine JSON URLs and links that do not carry the record id", async () => {
  const input = pack();
  input.sample[0].evidence[0].dataPageUrl =
    "https://data.austintexas.gov/resource/8wgz-z8nv.json";
  const result = await verifyReadableEvidenceLinks(input, {
    fetchImpl: async (url) => ({
      ok: true,
      status: 200,
      url: String(url),
      headers: { get: () => "application/json" },
    }),
  });

  assert.equal(result.decision, "NO_GO");
  assert.ok(result.failures.includes("READABLE_EVIDENCE_URL_INVALID"));
});

test("reports an unreachable human-readable page as broken", async () => {
  const result = await verifyReadableEvidenceLinks(pack(), {
    fetchImpl: async (url) => ({
      ok: !String(url).includes("sign_banner_permits-0"),
      status: String(url).includes("sign_banner_permits-0") ? 503 : 200,
      url: String(url),
      headers: { get: () => "text/html" },
    }),
  });

  assert.equal(result.decision, "NO_GO");
  assert.ok(result.failures.includes("READABLE_EVIDENCE_LINK_FAILURE_PRESENT"));
  assert.equal(result.metrics.broken, 1);
});
