import assert from "node:assert/strict";
import test from "node:test";

import { measureOpportunityApi } from "./measure-opportunity-api.mjs";
import { verifyManualCloudReceipts } from "./verify-manual-cloud-receipts.mjs";
import { verifyCloudEvidence } from "./verify-static-security.mjs";
import { verifyUiEvidence } from "./verify-ui-evidence.mjs";

function realItems(count) {
  return Array.from({ length: count }, (_, index) => ({
    id: String(index),
    organizationId: "org-real",
  }));
}

test("500-record performance measurement reports p95 at the limit as NO_GO", async () => {
  const items = realItems(500);
  const response = {
    ok: true,
    status: 200,
    headers: { get: () => "trace-g1" },
    json: async () => ({
      organization: {
        id: "org-real",
        name: "Real organization",
        actorUserId: "actor-real",
      },
      items,
    }),
  };
  let tick = 0;
  const result = await measureOpportunityApi({
    baseUrl: "https://example.test",
    sessionCookie: "sb-session=test",
    fetchImpl: async () => response,
    now: () => (tick += 10),
    iterations: 4,
  });
  assert.equal(result.requiredRecordCount, 500);
  assert.equal(result.minimumObservedRecordCount, 500);
  assert.equal(result.decision, "GO");
  assert.equal(result.p95Ms, 10);

  const atLimit = await measureOpportunityApi({
    baseUrl: "https://example.test",
    sessionCookie: "sb-session=test",
    fetchImpl: async () => response,
    now: () => (tick += 800),
    iterations: 1,
  });
  assert.equal(atLimit.decision, "NO_GO");
  assert.match(atLimit.failures[0], /G1_PERF_P95_EXCEEDED/);
});

test("performance timing includes response body parsing", async () => {
  const items = realItems(500);
  let tick = 0;
  const result = await measureOpportunityApi({
    baseUrl: "https://example.test",
    sessionCookie: "sb-session=real",
    iterations: 1,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      headers: { get: () => "trace-g1" },
      json: async () => {
        tick = 125;
        return {
          organization: {
            id: "org-real",
            name: "Real organization",
            actorUserId: "actor-real",
          },
          items,
        };
      },
    }),
    now: () => tick,
  });

  assert.equal(result.p95Ms, 125);
});

test("a sub-500 first-sync cohort reports measured performance and a quantitative NO_GO", async () => {
  const items = realItems(400);
  let requests = 0;
  let tick = 0;
  const result = await measureOpportunityApi({
    baseUrl: "https://example.test",
    sessionCookie: "sb-session=real",
    iterations: 3,
    fetchImpl: async () => {
      requests += 1;
      return {
        ok: true,
        status: 200,
        headers: { get: () => `trace-g1-${requests}` },
        json: async () => ({
          organization: {
            id: "org-real",
            name: "Real organization",
            actorUserId: "actor-real",
          },
          items,
        }),
      };
    },
    now: () => (tick += 10),
  });

  assert.equal(requests, 3);
  assert.equal(result.p95Ms, 10);
  assert.equal(result.minimumObservedRecordCount, 400);
  assert.equal(result.decision, "NO_GO");
  assert.deepEqual(result.failures, [
    "G1_PERF_REAL_RECORD_COUNT_BELOW_GATE:400/500",
  ]);
});

test("performance measurement rejects preview-shaped or cross-organization cohorts", async () => {
  const input = {
    baseUrl: "https://example.test",
    sessionCookie: "sb-session=real",
    iterations: 1,
    now: (() => {
      let tick = 0;
      return () => (tick += 5);
    })(),
  };

  await assert.rejects(
    measureOpportunityApi({
      ...input,
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        headers: { get: () => "trace-g1" },
        json: async () => ({ state: "PREVIEW", items: realItems(500) }),
      }),
    }),
    /G1_PERF_AUTHENTICATED_ORGANIZATION_MISSING/,
  );

  await assert.rejects(
    measureOpportunityApi({
      ...input,
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        headers: { get: () => "trace-g1" },
        json: async () => ({
          organization: {
            id: "org-real",
            name: "Real organization",
            actorUserId: "actor-real",
          },
          items: [{ id: "1", organizationId: "org-other" }],
        }),
      }),
    }),
    /G1_PERF_CROSS_ORGANIZATION_ITEM/,
  );
});

test("performance measurement uses authenticated real data and never a fixture selector", async () => {
  const items = realItems(500);
  let requested;
  await measureOpportunityApi({
    baseUrl: "https://example.test",
    sessionCookie: "sb-session=real",
    iterations: 1,
    fetchImpl: async (url, init) => {
      requested = { url: String(url), init };
      return {
        ok: true,
        status: 200,
        headers: { get: () => "trace-g1" },
        json: async () => ({
          organization: {
            id: "org-real",
            name: "Real organization",
            actorUserId: "actor-real",
          },
          items,
        }),
      };
    },
    now: (() => {
      let tick = 0;
      return () => (tick += 5);
    })(),
  });
  assert.doesNotMatch(requested.url, /fixture=/);
  assert.match(requested.url, /limit=500/);
  assert.equal(requested.init.headers.cookie, "sb-session=real");
});

test("cloud gate fails closed on missing or bad tenant evidence", () => {
  assert.deepEqual(verifyCloudEvidence({}), [
    "PROJECT_REF_MISMATCH",
    "MIGRATION_DRIFT",
    "CROSS_TENANT_CRUD",
    "RLS_FAILURE",
    "OPEN_P0_P1",
    "TRACE_COVERAGE",
    "CLOUD_CONTRACT_EVIDENCE_REQUIRED",
  ]);
  assert.ok(
    verifyCloudEvidence({
      projectRef: "cqgahycxekkmjgowwldo",
      migrationDrift: 0,
      crossTenantCrudSuccesses: 1,
      rlsFailures: 0,
      openP0P1: 0,
      traceCoverage: 1,
      contracts: Array.from({ length: 4 }, () => ({ output: "ok" })),
    }).includes("CROSS_TENANT_CRUD"),
  );
});

test("UI gate requires every E2E, viewport capture, a11y, and reviewed baseline", () => {
  assert.ok(verifyUiEvidence({}).includes("E2E_12_OF_12_REQUIRED"));
  const evidence = {
    e2e: { passed: 12, required: 12 },
    consoleErrors: 0,
    reducedMotion: true,
    keyboard: true,
    wcagCriticalBlockers: 0,
    visualBaselineApproved: true,
    viewports: [
      "desktop-wide",
      "desktop-compact",
      "tablet",
      "mobile-large",
      "mobile-small",
    ].map((name) => ({
      name,
      horizontalOverflow: 0,
      screenshotHash: "sha256:fixture",
    })),
  };
  assert.deepEqual(verifyUiEvidence(evidence), []);
});

test("manual cloud receipt gate requires real reads and no-write cross-tenant isolation", () => {
  const readOnly = {
    projectRef: "cqgahycxekkmjgowwldo",
    verificationMode: "READ_ONLY_EXISTING_TENANT",
    sourceDefinitions: 4,
    sourceHealth: [
      "austin.sign_banner_permits",
      "austin.construction_permits.commercial",
      "austin.certificates_of_occupancy",
      "texas.sales_tax_locations.austin",
    ].map((sourceKey) => ({ sourceKey, status: "HEALTHY" })),
    opportunities: 749,
    linkedEvidence: 749,
    rawSnapshotChainVerifiedBySignalForeignKey: true,
    isolationCandidates: [
      { id: "42", businessName: "Public business", stage: "NEW", version: 1 },
    ],
    performance: {
      realOpportunityCount: 500,
      iterations: 100,
      p95Ms: 240,
      traceCoverage: 1,
    },
  };
  const isolation = {
    verificationMode: "READ_ONLY_CROSS_TENANT_ISOLATION",
    alphaOrganizationId: "24",
    betaOrganizationId: "25",
    opportunityId: "42",
    alphaBefore: { stage: "NEW", version: 1 },
    betaReadDenial: { status: 404, tracePresent: true },
    betaCommandDenial: { status: 403, tracePresent: true },
    alphaAfter: { stage: "NEW", version: 1 },
    successfulStateWrites: 0,
  };

  assert.deepEqual(verifyManualCloudReceipts({ readOnly, isolation }), []);
  assert.ok(
    verifyManualCloudReceipts({
      readOnly: {
        ...readOnly,
        sourceHealth: [
          "austin.sign_banner_permits",
          "austin.construction_permits",
          "austin.certificates_of_occupancy",
          "texas.sales_tax_permits.austin",
        ].map((sourceKey) => ({ sourceKey, status: "HEALTHY" })),
      },
      isolation,
    }).includes("READ_EXACT_HEALTHY_SOURCE_SET_REQUIRED"),
  );
  assert.ok(
    verifyManualCloudReceipts({
      readOnly: {
        ...readOnly,
        performance: { ...readOnly.performance, p95Ms: 800 },
      },
      isolation: {
        ...isolation,
        betaOrganizationId: "24",
        successfulStateWrites: 1,
      },
    }).includes("READ_P95_BELOW_800MS_REQUIRED"),
  );
  assert.ok(
    verifyManualCloudReceipts({
      readOnly,
      isolation: { ...isolation, betaOrganizationId: "24" },
    }).includes("ISOLATION_DISTINCT_ORGANIZATIONS_REQUIRED"),
  );
  assert.ok(
    verifyManualCloudReceipts({
      readOnly,
      isolation: {
        ...isolation,
        alphaAfter: { stage: "REVIEW", version: 2 },
      },
    }).includes("ISOLATION_TARGET_CHANGED"),
  );
  assert.ok(
    verifyManualCloudReceipts({
      readOnly,
      isolation: { ...isolation, successfulStateWrites: 1 },
    }).includes("ISOLATION_SUCCESSFUL_WRITE_FORBIDDEN"),
  );
  assert.ok(
    verifyManualCloudReceipts({
      readOnly,
      isolation: { ...isolation, opportunityId: "999" },
    }).includes("ISOLATION_OPPORTUNITY_NOT_IN_READ_CANDIDATES"),
  );
  assert.ok(
    verifyManualCloudReceipts({
      readOnly,
      isolation: {
        ...isolation,
        alphaBefore: { stage: "REVIEW", version: 2 },
        alphaAfter: { stage: "REVIEW", version: 2 },
      },
    }).includes("ISOLATION_CANDIDATE_STATE_MISMATCH"),
  );
  assert.ok(
    verifyManualCloudReceipts({
      readOnly: {
        ...readOnly,
        isolationCandidates: [
          {
            id: "42",
            businessName: "Public business",
            stage: "CONFIRMED",
            version: 1,
          },
        ],
      },
      isolation,
    }).includes("READ_ISOLATION_CANDIDATE_REQUIRED"),
  );
});
