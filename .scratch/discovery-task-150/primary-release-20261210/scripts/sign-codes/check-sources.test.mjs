import assert from "node:assert/strict";
import { test } from "node:test";
import {
  catalogSourceEntries,
  checkSources,
  checkSourceEntry,
  classifySourceCheck,
  fetchSourceDigest,
  sha256,
  validatedSourceUrl,
} from "./check-sources.mjs";

test("uses 51 state/DC entries and separate Fontana variants", () => {
  const references = Object.fromEntries(
    Array.from({ length: 51 }, (_, i) => [
      String(i),
      { stateCode: `X${i}`, sources: [{ url: "https://example.gov/rule" }] },
    ]),
  );
  const entries = catalogSourceEntries(references, [
    { url: "https://fontana.ca.gov/rule" },
  ]);
  assert.equal(entries.length, 53);
  assert(
    entries.some((entry) => entry.jurisdictionKey === "US:CA:FONTANA:GENERAL"),
  );
  assert(
    entries.some(
      (entry) => entry.jurisdictionKey === "US:CA:FONTANA:COMMERCIAL_WALL",
    ),
  );
});

test("rejects non-HTTPS and private URLs; never follows redirects", async () => {
  assert.throws(() => validatedSourceUrl("http://example.gov"));
  assert.throws(() => validatedSourceUrl("https://localhost/private"));
  let redirectMode;
  const result = await fetchSourceDigest(
    "https://example.gov/rule",
    async (_url, options) => {
      redirectMode = options.redirect;
      return new Response(null, {
        status: 302,
        headers: { location: "https://other.gov" },
      });
    },
  );
  assert.equal(redirectMode, "manual");
  assert.deepEqual(result, {
    url: "https://example.gov/rule",
    status: 302,
    sha256: null,
  });
});

test("hashes bounded source body and treats failed/oversized fetches as unavailable", async () => {
  const ok = await fetchSourceDigest(
    "https://example.gov/rule",
    async () => new Response("current law"),
  );
  assert.equal(ok.sha256, sha256("current law"));
  const tooLarge = await fetchSourceDigest(
    "https://example.gov/rule",
    async () =>
      new Response("too big", { headers: { "content-length": "13000000" } }),
  );
  assert.equal(tooLarge.status, "TOO_LARGE");
  assert.equal(tooLarge.sha256, null);
  const failed = await fetchSourceDigest(
    "https://example.gov/rule",
    async () => {
      throw new Error("failed");
    },
  );
  assert.equal(failed.status, "UNAVAILABLE");
});

test("classifies against reviewed per-URL body hashes without guessing baseline", async () => {
  const url = "https://example.gov/rule";
  const check = [{ url, status: 200, sha256: sha256("law") }];
  assert.equal(classifySourceCheck(check, undefined), "BASELINE_MISSING");
  assert.equal(
    classifySourceCheck(check, { sourceHashes: { [url]: sha256("law") } }),
    "UNCHANGED",
  );
  assert.equal(
    classifySourceCheck(check, { sourceHashes: { [url]: sha256("old") } }),
    "CHANGED",
  );
  assert.equal(
    classifySourceCheck([{ ...check[0], sha256: null }], undefined),
    "UNAVAILABLE",
  );
  const result = await checkSources(
    [{ jurisdictionKey: "US:CA:STATE", sources: [url, url] }],
    {},
    async () => new Response("law"),
  );
  assert.equal(result[0].outcome, "BASELINE_MISSING");
  assert.equal(result[0].sources.length, 2);
  const single = await checkSourceEntry(
    { jurisdictionKey: "US:CA:STATE", sources: [url] },
    { snapshotId: "7", sourceHashes: { [url]: sha256("law") } },
    async () => new Response("law"),
  );
  assert.equal(single.outcome, "UNCHANGED");
  assert.equal(single.snapshotId, "7");
});
