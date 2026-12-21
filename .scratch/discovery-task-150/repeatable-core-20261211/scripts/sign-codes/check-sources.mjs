import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const MAX_BYTES = 12 * 1024 * 1024;
const TIMEOUT_MS = 15_000;

export function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

export function validatedSourceUrl(raw) {
  const url = new URL(raw);
  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    throw new Error(
      "Official source must be an HTTPS URL without credentials or port",
    );
  }
  if (
    /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(
      url.hostname,
    )
  ) {
    throw new Error("Private-network source URL is forbidden");
  }
  return url;
}

export function catalogSourceEntries(stateReferences, fontanaSources) {
  const entries = Object.values(stateReferences).map((reference) => ({
    jurisdictionKey: `US:${reference.stateCode}:STATE`,
    sources: reference.sources.map((source) => source.url),
  }));
  for (const suffix of ["COMMERCIAL_WALL", "GENERAL"]) {
    entries.push({
      jurisdictionKey: `US:CA:FONTANA:${suffix}`,
      sources: fontanaSources.map((source) => source.url),
    });
  }
  return entries.sort((a, b) =>
    a.jurisdictionKey.localeCompare(b.jurisdictionKey),
  );
}

export async function fetchSourceDigest(rawUrl, fetchImpl = fetch) {
  const url = validatedSourceUrl(rawUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, {
      redirect: "manual",
      signal: controller.signal,
      headers: { "user-agent": "SignFlow-source-review/1.0" },
    });
    if (!response.ok || response.status >= 300) {
      return { url: url.href, status: response.status, sha256: null };
    }
    const statedLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(statedLength) && statedLength > MAX_BYTES) {
      return { url: url.href, status: "TOO_LARGE", sha256: null };
    }
    const reader = response.body?.getReader();
    if (!reader) return { url: url.href, status: "NO_BODY", sha256: null };
    const hash = createHash("sha256");
    let bytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) {
        await reader.cancel();
        return { url: url.href, status: "TOO_LARGE", sha256: null };
      }
      hash.update(value);
    }
    return {
      url: url.href,
      status: response.status,
      sha256: hash.digest("hex"),
    };
  } catch {
    return { url: url.href, status: "UNAVAILABLE", sha256: null };
  } finally {
    clearTimeout(timeout);
  }
}

export function classifySourceCheck(sourceResults, archivedBaseline) {
  if (sourceResults.some((result) => !result.sha256)) return "UNAVAILABLE";
  if (!archivedBaseline) return "BASELINE_MISSING";
  const current = Object.fromEntries(
    sourceResults.map(({ url, sha256: hash }) => [url, hash]),
  );
  const baseline = archivedBaseline.sourceHashes;
  if (!baseline || Object.keys(current).length !== Object.keys(baseline).length)
    return "CHANGED";
  return Object.entries(current).every(([url, hash]) => baseline[url] === hash)
    ? "UNCHANGED"
    : "CHANGED";
}

export async function checkSources(
  entries,
  baselineByKey = {},
  fetchImpl = fetch,
) {
  const cache = new Map();
  const results = new Array(entries.length);
  let next = 0;
  async function worker() {
    while (next < entries.length) {
      const index = next++;
      const entry = entries[index];
      const sources = [];
      for (const sourceUrl of entry.sources) {
        if (!cache.has(sourceUrl))
          cache.set(sourceUrl, fetchSourceDigest(sourceUrl, fetchImpl));
        sources.push(await cache.get(sourceUrl));
      }
      results[index] = {
        jurisdictionKey: entry.jurisdictionKey,
        snapshotId: baselineByKey[entry.jurisdictionKey]?.snapshotId ?? null,
        outcome: classifySourceCheck(
          sources,
          baselineByKey[entry.jurisdictionKey],
        ),
        sources,
      };
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(6, entries.length) }, worker),
  );
  return results;
}

export async function checkSourceEntry(
  entry,
  baseline = null,
  fetchImpl = fetch,
) {
  const results = await checkSources(
    [entry],
    baseline ? { [entry.jurisdictionKey]: baseline } : {},
    fetchImpl,
  );
  return results[0];
}

async function main() {
  const args = process.argv.slice(2);
  const option = (flag) => {
    const index = args.indexOf(flag);
    return index === -1 ? null : args[index + 1];
  };
  const out = option("--out");
  if (!out)
    throw new Error("Usage: check-sources.mjs --out FILE [--baseline FILE]");
  const [
    { STATE_SIGN_CODE_REFERENCES },
    { municipalReferenceForJurisdictionKey },
  ] = await Promise.all([
    import("../../apps/web/src/lib/sign-codes/catalog.ts"),
    import("../../apps/web/src/lib/sign-codes/municipal-reference-catalog.ts"),
  ]);
  const fontanaSources =
    municipalReferenceForJurisdictionKey("US:CA:FONTANA:GENERAL")?.sources ??
    [];
  const entries = catalogSourceEntries(
    STATE_SIGN_CODE_REFERENCES,
    fontanaSources,
  );
  const baselineFile = option("--baseline");
  const baseline = baselineFile
    ? JSON.parse(await readFile(baselineFile, "utf8"))
    : {};
  const checkedAt = new Date().toISOString();
  const checks = await checkSources(entries, baseline);
  await writeFile(out, JSON.stringify({ checkedAt, checks }, null, 2) + "\n");
  const counts = Object.fromEntries(
    ["UNCHANGED", "CHANGED", "BASELINE_MISSING", "UNAVAILABLE"].map(
      (status) => [
        status,
        checks.filter((check) => check.outcome === status).length,
      ],
    ),
  );
  process.stdout.write(
    `${JSON.stringify({ checkedAt, jurisdictions: checks.length, counts, out })}\n`,
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
