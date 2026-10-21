import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const DEFAULT_ENDPOINT =
  "http://127.0.0.1:3018/api/public-opportunities?limit=500";
const DEFAULT_OUTPUT =
  ".scratch/phase-1-opportunity-discovery/g1-public-qualification-review.candidate.json";
const MAX_PAGES = 25;
const EVIDENCE_AUDIT_PER_SOURCE = 20;
const EVIDENCE_AUDIT_SOURCES = [
  "austin.sign_banner_permits",
  "austin.construction_permits.commercial",
  "austin.certificates_of_occupancy",
  "texas.sales_tax_locations.austin",
];

export function mergeOpportunityPages(pages) {
  const byId = new Map();
  for (const page of pages) {
    for (const opportunity of page) {
      const existing = byId.get(opportunity.id);
      if (!existing) {
        byId.set(opportunity.id, structuredClone(opportunity));
        continue;
      }
      const evidence = new Map(
        [...existing.evidence, ...opportunity.evidence].map((item) => [
          `${item.sourceKey}:${item.recordId}`,
          item,
        ]),
      );
      existing.evidence = [...evidence.values()].sort(compareEvidence);
      existing.sourceCount = new Set(
        existing.evidence.map(({ sourceKey }) => sourceKey),
      ).size;
    }
  }
  return [...byId.values()].sort((left, right) =>
    String(left.id).localeCompare(String(right.id)),
  );
}

export function selectStratifiedOpportunitySample(population, requestedSize) {
  if (!Number.isInteger(requestedSize) || requestedSize < 1) {
    throw new Error("G1_REVIEW_SAMPLE_SIZE_INVALID");
  }
  const strata = new Map();
  for (const opportunity of population) {
    const key = `${opportunity.bucket ?? "UNKNOWN"}:${opportunity.signal ?? "UNKNOWN"}`;
    const group = strata.get(key) ?? [];
    group.push(opportunity);
    strata.set(key, group);
  }
  const queues = [...strata.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([, items]) =>
      [...items].sort((left, right) =>
        String(left.id).localeCompare(String(right.id)),
      ),
    );
  const selected = [];
  const target = Math.min(requestedSize, population.length);
  while (selected.length < target) {
    let progressed = false;
    for (const queue of queues) {
      const next = queue.shift();
      if (!next) continue;
      selected.push(next);
      progressed = true;
      if (selected.length === target) break;
    }
    if (!progressed) break;
  }
  return selected;
}

export function selectEvidenceAuditSample(
  population,
  recordsPerSource = EVIDENCE_AUDIT_PER_SOURCE,
) {
  const bySource = new Map(
    EVIDENCE_AUDIT_SOURCES.map((sourceKey) => [sourceKey, new Map()]),
  );
  for (const opportunity of [...population].sort((left, right) =>
    String(left.id).localeCompare(String(right.id)),
  )) {
    for (const evidence of opportunity.evidence ?? []) {
      const source = bySource.get(evidence.sourceKey);
      if (!source || source.has(String(evidence.recordId))) continue;
      source.set(String(evidence.recordId), {
        opportunityId: opportunity.id,
        sourceKey: evidence.sourceKey,
        recordId: String(evidence.recordId),
        dataPageUrl: evidence.url,
        apiUrl: evidence.apiUrl,
      });
    }
  }
  return EVIDENCE_AUDIT_SOURCES.flatMap((sourceKey) =>
    [...bySource.get(sourceKey).values()]
      .sort((left, right) => left.recordId.localeCompare(right.recordId))
      .slice(0, recordsPerSource),
  );
}

export function selectMergeAuditSample(population, requestedSize = 100) {
  return [...population]
    .filter(
      ({ evidence = [] }) =>
        new Set(evidence.map(({ sourceKey }) => sourceKey)).size > 1,
    )
    .sort((left, right) => String(left.id).localeCompare(String(right.id)))
    .slice(0, requestedSize)
    .map((item, index) => ({
      sampleNumber: index + 1,
      opportunityId: item.id,
      businessName: item.businessName,
      address: item.address,
      signal: item.signal,
      evidence: [...(item.evidence ?? [])]
        .sort(compareEvidence)
        .map((evidence) => ({
          sourceKey: evidence.sourceKey,
          recordId: evidence.recordId,
          dataPageUrl: evidence.url,
          apiUrl: evidence.apiUrl,
        })),
      review: {
        verdict: null,
        reviewer: null,
        reviewedAt: null,
        incorrectMergeReason: null,
      },
    }));
}

export async function createPublicQualificationReview({
  endpoint = DEFAULT_ENDPOINT,
  fetchImpl = fetch,
  sampleSize = 100,
  capturedAt = new Date().toISOString(),
}) {
  const pages = [];
  const seenCursors = new Set();
  const sourceKeys = new Set();
  let cursor = null;
  let pageCount = 0;
  let rawRecords = 0;
  let qualifiedRecords = 0;
  let filteredRecords = 0;
  let quarantinedRecords = 0;
  do {
    const url = new URL(endpoint);
    if (cursor) url.searchParams.set("cursor", cursor);
    const response = await fetchImpl(url);
    if (!response.ok) throw new Error(`G1_REVIEW_HTTP_${response.status}`);
    const body = await response.json();
    if (!Array.isArray(body.items)) throw new Error("G1_REVIEW_ITEMS_INVALID");
    if (
      Array.isArray(body.degradedSources) &&
      body.degradedSources.length > 0
    ) {
      throw new Error(
        `G1_REVIEW_SOURCES_DEGRADED:${body.degradedSources.join(",")}`,
      );
    }
    pages.push(body.items);
    rawRecords += body.rawRecords ?? 0;
    qualifiedRecords += body.qualifiedRecords ?? 0;
    filteredRecords += body.filteredRecords ?? 0;
    quarantinedRecords += body.quarantined ?? 0;
    for (const item of body.items) {
      for (const evidence of item.evidence ?? []) {
        sourceKeys.add(evidence.sourceKey);
      }
    }
    cursor = body.nextCursor ?? null;
    pageCount += 1;
    if (cursor && seenCursors.has(cursor))
      throw new Error("G1_REVIEW_CURSOR_LOOP");
    if (cursor) seenCursors.add(cursor);
    if (pageCount >= MAX_PAGES && cursor)
      throw new Error("G1_REVIEW_PAGE_LIMIT");
  } while (cursor);

  const population = mergeOpportunityPages(pages);
  const pageOpportunityRows = pages.reduce(
    (total, page) => total + page.length,
    0,
  );
  const multiSourceOpportunities = population.filter(
    ({ evidence = [] }) =>
      new Set(evidence.map(({ sourceKey }) => sourceKey)).size > 1,
  ).length;
  const coOnlyOpportunities = population.filter(
    ({ evidence = [] }) =>
      evidence.length > 0 &&
      evidence.every(
        ({ sourceKey }) => sourceKey === "austin.certificates_of_occupancy",
      ),
  ).length;
  const displayKeys = new Set();
  let displayCollisionOpportunities = 0;
  const assignedEvidence = new Set();
  let exactDuplicateOpportunities = 0;
  for (const opportunity of population) {
    const displayKey = `${normalizeExact(opportunity.businessName)}:${normalizeExact(opportunity.address)}`;
    if (displayKeys.has(displayKey)) displayCollisionOpportunities += 1;
    else displayKeys.add(displayKey);

    const evidenceKeys = (opportunity.evidence ?? []).map(
      ({ sourceKey, recordId }) => `${sourceKey}:${recordId}`,
    );
    if (evidenceKeys.some((key) => assignedEvidence.has(key))) {
      exactDuplicateOpportunities += 1;
    }
    for (const key of evidenceKeys) assignedEvidence.add(key);
  }
  const sample = selectStratifiedOpportunitySample(population, sampleSize).map(
    (item, index) => ({
      sampleNumber: index + 1,
      opportunityId: item.id,
      bucket: item.bucket,
      score: item.score,
      signal: item.signal,
      signalDate: item.signalDate,
      businessName: item.businessName,
      address: item.address,
      evidence: (item.evidence ?? []).map((evidence) => ({
        sourceKey: evidence.sourceKey,
        recordId: evidence.recordId,
        dataPageUrl: evidence.url,
        apiUrl: evidence.apiUrl,
      })),
      review: {
        verdict: null,
        reviewer: null,
        reviewedAt: null,
        falsePositiveReason: null,
      },
    }),
  );
  const mergeAuditSample = selectMergeAuditSample(population, sampleSize);

  return {
    status: "AWAITING_HUMAN_REVIEW",
    verificationMode: "REAL_PUBLIC_READ_ONLY",
    ruleVersion: "phase1-signage-qualification-v1",
    capturedAt,
    population: {
      pages: pageCount,
      rawRecords,
      qualifiedRecords,
      filteredRecords,
      quarantinedRecords,
      pageOpportunityRows,
      uniqueOpportunities: population.length,
      crossPageSiteMerges: pageOpportunityRows - population.length,
      multiSourceOpportunities,
      coOnlyOpportunities,
      displayCollisionOpportunities,
      exactDuplicateOpportunities,
      exactDuplicateRate:
        population.length === 0
          ? 0
          : exactDuplicateOpportunities / population.length,
      sourceKeys: [...sourceKeys].sort(),
    },
    acceptance: {
      requiredSampleSize: Math.min(sampleSize, population.length),
      requiredQualifiedPrecision: 0.7,
      maximumFalsePositiveRate: 0.3,
      requiredMergeSampleSize: Math.min(sampleSize, multiSourceOpportunities),
      requiredHighConfidenceMergePrecision: 0.98,
    },
    evidenceAuditSample: selectEvidenceAuditSample(population),
    mergeAuditSample,
    sample,
  };
}

function compareEvidence(left, right) {
  return `${left.sourceKey}:${left.recordId}`.localeCompare(
    `${right.sourceKey}:${right.recordId}`,
  );
}

function normalizeExact(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .trim()
    .toLocaleLowerCase("en-US")
    .replace(/\s+/g, " ");
}

async function main() {
  const outputIndex = process.argv.indexOf("--output");
  const output =
    outputIndex >= 0 ? process.argv[outputIndex + 1] : DEFAULT_OUTPUT;
  if (!output) throw new Error("G1_REVIEW_OUTPUT_REQUIRED");
  const pack = await createPublicQualificationReview({});
  await writeFile(output, `${JSON.stringify(pack, null, 2)}\n`, "utf8");
  process.stdout.write(
    `${JSON.stringify({ output, status: pack.status, ...pack.population, sampleSize: pack.sample.length })}\n`,
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await main();
}
