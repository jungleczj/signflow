import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const DEFAULT_INPUT =
  ".scratch/phase-1-opportunity-discovery/g1-public-qualification-review.candidate.json";
const DEFAULT_QUALIFICATION =
  ".scratch/phase-1-opportunity-discovery/g1-qualification-review.csv";
const DEFAULT_MERGE =
  ".scratch/phase-1-opportunity-discovery/g1-merge-review.csv";
const DEFAULT_REVIEWED =
  ".scratch/phase-1-opportunity-discovery/g1-public-qualification-review.reviewed.json";

const qualificationHeaders = Object.freeze([
  "sample_number",
  "opportunity_id",
  "bucket",
  "score",
  "signal",
  "business_name",
  "address",
  "evidence",
  "source_pages",
  "verdict",
  "reviewer",
  "reviewed_at",
  "reason",
]);

const mergeHeaders = Object.freeze([
  "sample_number",
  "opportunity_id",
  "signal",
  "business_name",
  "address",
  "evidence",
  "source_pages",
  "verdict",
  "reviewer",
  "reviewed_at",
  "reason",
]);

export function createReviewCsvFiles(pack) {
  const qualificationRows = requiredArray(
    pack?.sample,
    "G1_SAMPLE_REQUIRED",
  ).map((item) => ({
    sample_number: item.sampleNumber,
    opportunity_id: item.opportunityId,
    bucket: item.bucket,
    score: item.score,
    signal: item.signal,
    business_name: item.businessName,
    address: item.address,
    evidence: evidenceSummary(item.evidence),
    source_pages: sourcePages(item.evidence),
    verdict: item.review?.verdict ?? "",
    reviewer: item.review?.reviewer ?? "",
    reviewed_at: item.review?.reviewedAt ?? "",
    reason: item.review?.falsePositiveReason ?? "",
  }));
  const mergeRows = requiredArray(
    pack?.mergeAuditSample,
    "G1_MERGE_SAMPLE_REQUIRED",
  ).map((item) => ({
    sample_number: item.sampleNumber,
    opportunity_id: item.opportunityId,
    signal: item.signal,
    business_name: item.businessName,
    address: item.address,
    evidence: evidenceSummary(item.evidence),
    source_pages: sourcePages(item.evidence),
    verdict: item.review?.verdict ?? "",
    reviewer: item.review?.reviewer ?? "",
    reviewed_at: item.review?.reviewedAt ?? "",
    reason: item.review?.incorrectMergeReason ?? "",
  }));
  return Object.freeze({
    qualificationCsv: serializeCsv(qualificationRows, qualificationHeaders),
    mergeCsv: serializeCsv(mergeRows, mergeHeaders),
  });
}

export function applyReviewCsv(pack, { qualificationCsv, mergeCsv }) {
  const qualificationRows = parseCsv(qualificationCsv);
  const mergeRows = parseCsv(mergeCsv);
  const expectedFiles = createReviewCsvFiles(pack);
  const expectedQualificationRows = parseCsv(expectedFiles.qualificationCsv);
  const expectedMergeRows = parseCsv(expectedFiles.mergeCsv);
  assertHeaders(qualificationRows, qualificationHeaders, "QUALIFICATION");
  assertHeaders(mergeRows, mergeHeaders, "MERGE");

  const sample = applyRows({
    items: requiredArray(pack?.sample, "G1_SAMPLE_REQUIRED"),
    rows: qualificationRows,
    expectedRows: expectedQualificationRows,
    kind: "QUALIFICATION",
    allowedVerdicts: ["QUALIFIED", "FALSE_POSITIVE"],
    negativeVerdict: "FALSE_POSITIVE",
    reasonKey: "falsePositiveReason",
  });
  const mergeAuditSample = applyRows({
    items: requiredArray(pack?.mergeAuditSample, "G1_MERGE_SAMPLE_REQUIRED"),
    rows: mergeRows,
    expectedRows: expectedMergeRows,
    kind: "MERGE",
    allowedVerdicts: ["CORRECT_MERGE", "INCORRECT_MERGE"],
    negativeVerdict: "INCORRECT_MERGE",
    reasonKey: "incorrectMergeReason",
  });

  return structuredClone({ ...pack, sample, mergeAuditSample });
}

export function serializeCsv(rows, headers = Object.keys(rows[0] ?? {})) {
  const lines = [headers.map(csvCell).join(",")];
  for (const row of rows) {
    lines.push(headers.map((header) => csvCell(row[header] ?? "")).join(","));
  }
  return `${lines.join("\r\n")}\r\n`;
}

export function parseCsv(value) {
  const records = parseCsvRecords(value);
  if (records.length === 0) return [];
  const headers = records[0];
  if (headers.some((header) => !header))
    throw new Error("G1_CSV_HEADER_INVALID");
  return records.slice(1).map((record) => {
    if (record.length !== headers.length) throw new Error("G1_CSV_ROW_INVALID");
    return Object.fromEntries(
      headers.map((header, index) => [header, record[index]]),
    );
  });
}

function applyRows({
  items,
  rows,
  expectedRows,
  kind,
  allowedVerdicts,
  negativeVerdict,
  reasonKey,
}) {
  if (rows.length !== items.length) {
    throw new Error(`G1_${kind}_REVIEW_ROWS_MISMATCH`);
  }
  const byKey = new Map(
    rows.map((row) => [`${row.sample_number}:${row.opportunity_id}`, row]),
  );
  const expectedByKey = new Map(
    expectedRows.map((row) => [
      `${row.sample_number}:${row.opportunity_id}`,
      row,
    ]),
  );
  if (byKey.size !== rows.length)
    throw new Error(`G1_${kind}_REVIEW_ROW_DUPLICATE`);

  return items.map((item) => {
    const key = `${item.sampleNumber}:${item.opportunityId}`;
    const row = byKey.get(key);
    if (!row) throw new Error(`G1_${kind}_REVIEW_ID_MISMATCH`);
    const expected = expectedByKey.get(key);
    if (!expected) throw new Error(`G1_${kind}_REVIEW_ID_MISMATCH`);
    for (const column of Object.keys(expected)) {
      if (["verdict", "reviewer", "reviewed_at", "reason"].includes(column)) {
        continue;
      }
      if (row[column] !== expected[column]) {
        throw new Error(`G1_${kind}_IMMUTABLE_COLUMN_CHANGED:${column}`);
      }
    }
    const verdict = row.verdict.trim();
    if (!verdict) {
      return {
        ...item,
        review: {
          verdict: null,
          reviewer: null,
          reviewedAt: null,
          [reasonKey]: null,
        },
      };
    }
    if (!allowedVerdicts.includes(verdict)) {
      throw new Error(`G1_${kind}_VERDICT_INVALID`);
    }
    if (!row.reviewer.trim()) throw new Error(`G1_${kind}_REVIEWER_REQUIRED`);
    if (!isIsoDate(row.reviewed_at)) {
      throw new Error(`G1_${kind}_REVIEWED_AT_INVALID`);
    }
    const reason = row.reason.trim();
    if (verdict === negativeVerdict && !reason) {
      throw new Error(`G1_${kind}_NEGATIVE_REASON_REQUIRED`);
    }
    return {
      ...item,
      review: {
        verdict,
        reviewer: row.reviewer.trim(),
        reviewedAt: row.reviewed_at.trim(),
        [reasonKey]: reason || null,
      },
    };
  });
}

function assertHeaders(rows, headers, kind) {
  if (rows.length === 0) return;
  const actual = Object.keys(rows[0]);
  if (
    actual.length !== headers.length ||
    actual.some((key, index) => key !== headers[index])
  ) {
    throw new Error(`G1_${kind}_CSV_HEADERS_INVALID`);
  }
}

function parseCsvRecords(value) {
  const records = [];
  let record = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (quoted) {
      if (character === '"' && value[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
      continue;
    }
    if (character === '"' && field === "") quoted = true;
    else if (character === ",") {
      record.push(field);
      field = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && value[index + 1] === "\n") index += 1;
      record.push(field);
      if (record.some((cell) => cell !== "")) records.push(record);
      record = [];
      field = "";
    } else field += character;
  }
  if (quoted) throw new Error("G1_CSV_QUOTE_UNCLOSED");
  if (field !== "" || record.length > 0) {
    record.push(field);
    if (record.some((cell) => cell !== "")) records.push(record);
  }
  return records;
}

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function evidenceSummary(evidence) {
  return requiredArray(evidence, "G1_EVIDENCE_REQUIRED")
    .map(({ sourceKey, recordId }) => `${sourceKey}:${recordId}`)
    .join(" | ");
}

function sourcePages(evidence) {
  return requiredArray(evidence, "G1_EVIDENCE_REQUIRED")
    .map(({ dataPageUrl }) => dataPageUrl)
    .join(" | ");
}

function requiredArray(value, code) {
  if (!Array.isArray(value)) throw new Error(code);
  return value;
}

function isIsoDate(value) {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T/.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}

function argument(name, fallback) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

async function main() {
  const mode = argument("--mode", "export");
  const input = argument("--input", DEFAULT_INPUT);
  if (!input) throw new Error("G1_REVIEW_INPUT_REQUIRED");
  const pack = JSON.parse(await readFile(input, "utf8"));
  const qualificationPath = argument("--qualification", DEFAULT_QUALIFICATION);
  const mergePath = argument("--merge", DEFAULT_MERGE);
  if (!qualificationPath || !mergePath)
    throw new Error("G1_REVIEW_CSV_PATH_REQUIRED");

  if (mode === "export") {
    const files = createReviewCsvFiles(pack);
    await Promise.all([
      writeFile(qualificationPath, files.qualificationCsv, "utf8"),
      writeFile(mergePath, files.mergeCsv, "utf8"),
    ]);
    process.stdout.write(
      `${JSON.stringify({ mode, input, qualificationPath, mergePath, qualificationRows: pack.sample.length, mergeRows: pack.mergeAuditSample.length })}\n`,
    );
    return;
  }
  if (mode !== "import") throw new Error("G1_REVIEW_CSV_MODE_INVALID");
  const output = argument("--output", DEFAULT_REVIEWED);
  if (!output) throw new Error("G1_REVIEW_OUTPUT_REQUIRED");
  const [qualificationCsv, mergeCsv] = await Promise.all([
    readFile(qualificationPath, "utf8"),
    readFile(mergePath, "utf8"),
  ]);
  const reviewed = applyReviewCsv(pack, { qualificationCsv, mergeCsv });
  await writeFile(output, `${JSON.stringify(reviewed, null, 2)}\n`, "utf8");
  process.stdout.write(`${JSON.stringify({ mode, input, output })}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await main();
}
