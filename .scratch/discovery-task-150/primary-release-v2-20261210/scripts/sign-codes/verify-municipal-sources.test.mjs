import assert from "node:assert/strict";
import { test } from "node:test";
import { sha256 } from "./check-sources.mjs";
import {
  verifyMunicipalSource,
  verifyRegistry,
} from "./verify-municipal-sources.mjs";

function source(overrides = {}) {
  return {
    title: "Test source",
    url: "https://example.gov/rule",
    role: "CODE",
    hostClass: "GOV",
    expectedHost: "example.gov",
    expectedMarkers: ["Sign", "Permit"],
    reviewedAt: "2026-11-29",
    checkForDiscovery: true,
    ...overrides,
  };
}

function html(body) {
  return new Response(body, {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

test("all expected markers in HTML yield VERIFIED", async () => {
  const body = "<html><body><h1>Sign PERMIT standards</h1></body></html>";
  const result = await verifyMunicipalSource(source(), async () => html(body));
  assert.equal(result.verdict, "VERIFIED");
  assert.equal(result.hostMatch, true);
  assert.equal(result.status, 200);
  assert.equal(result.finalUrl, "https://example.gov/rule");
  assert.equal(result.sha256, sha256(body));
  assert.equal(result.bytes, Buffer.byteLength(body));
  assert.deepEqual(result.markersFound, ["Sign", "Permit"]);
  assert.deepEqual(result.markersMissing, []);
});

test("403 response yields UNREACHABLE", async () => {
  const result = await verifyMunicipalSource(
    source(),
    async () => new Response("Forbidden", { status: 403 }),
  );
  assert.equal(result.verdict, "UNREACHABLE");
  assert.equal(result.status, 403);
  assert.equal(result.sha256, null);
  assert.deepEqual(result.markersFound, []);
});

test("cross-origin redirect yields HOST_MISMATCH without being followed", async () => {
  let calls = 0;
  let redirectMode;
  const result = await verifyMunicipalSource(source(), async (_url, options) => {
    calls += 1;
    redirectMode = options.redirect;
    return new Response(null, {
      status: 302,
      headers: { location: "https://other.gov/rule" },
    });
  });
  assert.equal(redirectMode, "manual");
  assert.equal(calls, 1);
  assert.equal(result.verdict, "HOST_MISMATCH");
  assert.equal(result.hostMatch, false);
  assert.equal(result.finalHost, "other.gov");
  assert.equal(result.error, "CROSS_ORIGIN_REDIRECT");
});

test("missing marker yields CONTENT_MISMATCH", async () => {
  const result = await verifyMunicipalSource(
    source(),
    async () => html("<main><p>Sign rules</p></main>"),
  );
  assert.equal(result.verdict, "CONTENT_MISMATCH");
  assert.deepEqual(result.markersFound, ["Sign"]);
  assert.deepEqual(result.markersMissing, ["Permit"]);
});

test("PDF and non-HTML responses skip marker checks", async () => {
  const pdf = await verifyMunicipalSource(
    source(),
    async () =>
      new Response("%PDF-1.7", {
        headers: { "content-type": "application/pdf" },
      }),
  );
  assert.equal(pdf.verdict, "VERIFIED");
  assert.equal(pdf.markersSkipped, true);
  assert.deepEqual(pdf.markersFound, []);
  assert.deepEqual(pdf.markersMissing, []);

  const text = await verifyMunicipalSource(
    source(),
    async () =>
      new Response("no markers here", {
        headers: { "content-type": "text/plain" },
      }),
  );
  assert.equal(text.verdict, "VERIFIED");
  assert.equal(text.markersSkipped, true);
});

test("rejects non-HTTPS and private URLs", async () => {
  const insecure = await verifyMunicipalSource(
    source({ url: "http://example.gov/rule" }),
    async () => html("<p>Sign Permit</p>"),
  );
  assert.equal(insecure.verdict, "UNREACHABLE");
  assert.equal(insecure.error, "INVALID_URL");
  const privateUrl = await verifyMunicipalSource(
    source({ url: "https://localhost/rule" }),
    async () => html("<p>Sign Permit</p>"),
  );
  assert.equal(privateUrl.error, "INVALID_URL");
});

test("follows at most two same-origin redirects", async () => {
  const chain = [
    new Response(null, { status: 302, headers: { location: "/step2" } }),
    new Response(null, { status: 302, headers: { location: "/step3" } }),
    html("<h1>Sign Permit</h1>"),
  ];
  let index = 0;
  const ok = await verifyMunicipalSource(source(), async () => chain[index++]);
  assert.equal(ok.verdict, "VERIFIED");
  assert.equal(ok.redirects, 2);
  assert.equal(ok.finalUrl, "https://example.gov/step3");

  const tooMany = await verifyMunicipalSource(
    source(),
    async () =>
      new Response(null, { status: 302, headers: { location: "/again" } }),
  );
  assert.equal(tooMany.verdict, "UNREACHABLE");
  assert.equal(tooMany.error, "TOO_MANY_REDIRECTS");
});

test("verifyRegistry aggregates summary and deduplicates URLs", async () => {
  const responses = {
    "https://example.gov/ok": () => html("<h1>Sign Permit</h1>"),
    "https://example.gov/denied": () =>
      new Response("Forbidden", { status: 403 }),
    "https://example.gov/redirect": () =>
      new Response(null, {
        status: 302,
        headers: { location: "https://other.gov/rule" },
      }),
    "https://example.gov/missing": () => html("<h1>Sign only</h1>"),
  };
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url.href);
    return responses[url.href]();
  };
  const ok = source({ url: "https://example.gov/ok" });
  const registry = [
    {
      jurisdictionKey: "US:CA:TEST:GENERAL",
      city: "Test",
      stateCode: "CA",
      notes: "",
      sources: [
        ok,
        source({ url: "https://example.gov/denied" }),
        source({ url: "https://example.gov/redirect" }),
      ],
    },
    {
      jurisdictionKey: "US:CA:TEST:WALL",
      city: "Test",
      stateCode: "CA",
      notes: "",
      sources: [
        source({ url: "https://example.gov/missing" }),
        source({ url: "https://example.gov/ok" }),
      ],
    },
  ];
  const report = await verifyRegistry(registry, fetchImpl);
  assert.equal(report.jurisdictions.length, 2);
  assert.equal(report.jurisdictions[0].city, "Test");
  assert.equal(new Set(calls).size, 4);
  assert.deepEqual(report.summary, {
    total: 5,
    verified: 2,
    unreachable: 1,
    hostMismatch: 1,
    contentMismatch: 1,
  });
  assert.ok(!Number.isNaN(Date.parse(report.verifiedAt)));
});
