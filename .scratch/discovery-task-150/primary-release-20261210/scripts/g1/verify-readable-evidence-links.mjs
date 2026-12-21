import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const REQUIRED_PER_SOURCE = 20;
const REQUIRED_SOURCES = [
  "austin.sign_banner_permits",
  "austin.construction_permits.commercial",
  "austin.certificates_of_occupancy",
  "texas.sales_tax_locations.austin",
];
const DEFAULT_INPUT =
  ".scratch/phase-1-opportunity-discovery/g1-public-qualification-review.candidate.json";
const DEFAULT_OUTPUT =
  ".scratch/phase-1-opportunity-discovery/g1-readable-evidence-links.candidate.json";

export async function verifyReadableEvidenceLinks(
  pack,
  { fetchImpl = fetch, checkedAt = new Date().toISOString() } = {},
) {
  const failures = [];
  const selected = selectEvidence(pack);
  const bySource = Object.fromEntries(
    REQUIRED_SOURCES.map((sourceKey) => [
      sourceKey,
      selected.filter((item) => item.sourceKey === sourceKey).length,
    ]),
  );
  if (
    REQUIRED_SOURCES.some(
      (sourceKey) => bySource[sourceKey] !== REQUIRED_PER_SOURCE,
    )
  ) {
    return result(["READABLE_EVIDENCE_4X20_REQUIRED"], checkedAt, bySource, []);
  }

  const invalid = selected.filter((item) => !validReadableUrl(item));
  if (invalid.length > 0) failures.push("READABLE_EVIDENCE_URL_INVALID");
  const checks = await mapBounded(selected, 4, async (item) => {
    if (!validReadableUrl(item)) {
      return { ...item, ok: false, status: null, error: "URL_INVALID" };
    }
    try {
      const response = await fetchImpl(item.dataPageUrl, {
        headers: { accept: "text/html,application/xhtml+xml" },
        redirect: "follow",
        signal: AbortSignal.timeout(15_000),
      });
      const contentType = response.headers?.get("content-type") ?? "";
      const ok = response.ok && contentType.toLowerCase().includes("text/html");
      return {
        ...item,
        ok,
        status: response.status,
        finalUrl: response.url,
        contentType,
        ...(ok ? {} : { error: "HUMAN_PAGE_UNAVAILABLE" }),
      };
    } catch (error) {
      return {
        ...item,
        ok: false,
        status: null,
        error: error instanceof Error ? error.message : "FETCH_FAILED",
      };
    }
  });
  if (checks.some(({ ok }) => !ok)) {
    failures.push("READABLE_EVIDENCE_LINK_FAILURE_PRESENT");
  }
  return result(failures, checkedAt, bySource, checks);
}

function selectEvidence(pack) {
  const bySource = new Map(REQUIRED_SOURCES.map((key) => [key, new Map()]));
  for (const evidence of Array.isArray(pack?.evidenceAuditSample)
    ? pack.evidenceAuditSample
    : []) {
    const records = bySource.get(evidence?.sourceKey);
    if (!records || !evidence?.recordId || !evidence?.dataPageUrl) continue;
    records.set(String(evidence.recordId), {
      opportunityId: evidence.opportunityId ?? null,
      sourceKey: evidence.sourceKey,
      recordId: String(evidence.recordId),
      dataPageUrl: String(evidence.dataPageUrl),
    });
  }
  for (const item of Array.isArray(pack?.sample) ? pack.sample : []) {
    for (const evidence of Array.isArray(item?.evidence) ? item.evidence : []) {
      const records = bySource.get(evidence?.sourceKey);
      if (!records || !evidence?.recordId || !evidence?.dataPageUrl) continue;
      records.set(String(evidence.recordId), {
        opportunityId: item.opportunityId ?? null,
        sourceKey: evidence.sourceKey,
        recordId: String(evidence.recordId),
        dataPageUrl: String(evidence.dataPageUrl),
      });
    }
  }
  return REQUIRED_SOURCES.flatMap((sourceKey) =>
    [...bySource.get(sourceKey).values()]
      .sort((left, right) => left.recordId.localeCompare(right.recordId))
      .slice(0, REQUIRED_PER_SOURCE),
  );
}

function validReadableUrl(item) {
  try {
    const url = new URL(item.dataPageUrl);
    const allowedHost =
      url.hostname === "data.austintexas.gov" ||
      url.hostname === "data.texas.gov";
    return (
      url.protocol === "https:" &&
      allowedHost &&
      url.pathname.endsWith("/data_preview") &&
      url.searchParams.get("q")?.includes(item.recordId)
    );
  } catch {
    return false;
  }
}

function result(failures, checkedAt, bySource, checks) {
  const broken = checks.filter(({ ok }) => !ok).length;
  return {
    decision: failures.length === 0 ? "GO" : "NO_GO",
    failures: [...new Set(failures)],
    checkedAt,
    metrics: {
      required: REQUIRED_SOURCES.length * REQUIRED_PER_SOURCE,
      checked: checks.length,
      broken,
      bySource,
    },
    checks,
  };
}

async function mapBounded(items, concurrency, callback) {
  const output = new Array(items.length);
  let nextIndex = 0;
  async function worker() {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      output[index] = await callback(items[index]);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => worker()),
  );
  return output;
}

async function main() {
  const inputIndex = process.argv.indexOf("--input");
  const outputIndex = process.argv.indexOf("--output");
  const input = inputIndex >= 0 ? process.argv[inputIndex + 1] : DEFAULT_INPUT;
  const output =
    outputIndex >= 0 ? process.argv[outputIndex + 1] : DEFAULT_OUTPUT;
  if (!input || !output) throw new Error("G1_EVIDENCE_LINK_PATH_REQUIRED");
  const pack = JSON.parse(await readFile(input, "utf8"));
  const verification = await verifyReadableEvidenceLinks(pack);
  await writeFile(output, `${JSON.stringify(verification, null, 2)}\n`, "utf8");
  process.stdout.write(`${JSON.stringify(verification.metrics)}\n`);
  if (verification.decision !== "GO") process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await main();
}
