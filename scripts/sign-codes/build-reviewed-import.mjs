import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHA_RE = /^[0-9a-f]{64}$/;
const KEY_RE = /^US:[A-Z]{2}:STATE$|^US:CA:FONTANA:(COMMERCIAL_WALL|GENERAL)$/;

function sha256Json(payload) {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function sqlLiteral(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

export function buildReviewedImportSql(
  candidateRows,
  approval,
  reviewerUserId,
) {
  if (!UUID_RE.test(reviewerUserId))
    throw new Error("Valid --reviewer-user-id UUID required");
  if (!Array.isArray(candidateRows) || candidateRows.length !== 53) {
    throw new Error("Expected exactly 53 candidate references");
  }
  if (
    !Array.isArray(approval?.approvedRows) ||
    approval.approvedRows.length !== 53
  ) {
    throw new Error(
      "Approval manifest must explicitly list all 53 jurisdiction/hash pairs",
    );
  }
  const approved = new Map();
  for (const row of approval.approvedRows) {
    if (!KEY_RE.test(row.jurisdictionKey) || !SHA_RE.test(row.payloadSha256)) {
      throw new Error(
        "Approval manifest contains invalid jurisdiction or hash",
      );
    }
    if (approved.has(row.jurisdictionKey))
      throw new Error("Duplicate approval key");
    approved.set(row.jurisdictionKey, row.payloadSha256);
  }
  const seen = new Set();
  const values = [];
  for (const row of candidateRows) {
    if (!KEY_RE.test(row.jurisdictionKey) || seen.has(row.jurisdictionKey)) {
      throw new Error("Invalid or duplicate candidate jurisdiction");
    }
    seen.add(row.jurisdictionKey);
    if (
      !row.payload ||
      typeof row.payload !== "object" ||
      Array.isArray(row.payload)
    ) {
      throw new Error("Candidate payload must be an object");
    }
    if (!row.payload.summary || !Array.isArray(row.payload.sources)) {
      throw new Error("Candidate missing concise summary or source list");
    }
    if (row.sourceSha256 !== null && !SHA_RE.test(row.sourceSha256)) {
      throw new Error("Invalid source hash");
    }
    const digest = sha256Json(row.payload);
    if (
      digest !== row.payloadSha256 ||
      approved.get(row.jurisdictionKey) !== digest
    ) {
      throw new Error(
        `Unapproved or modified payload for ${row.jurisdictionKey}`,
      );
    }
    const reviewedAt = new Date(row.reviewedAt);
    const nextReviewAt = new Date(row.nextReviewAt);
    if (
      Number.isNaN(reviewedAt.getTime()) ||
      Number.isNaN(nextReviewAt.getTime()) ||
      nextReviewAt <= reviewedAt
    ) {
      throw new Error("Invalid review window");
    }
    const idempotencyKey = `sign-code:${row.jurisdictionKey}:${digest}`;
    const payloadHex = Buffer.from(
      JSON.stringify(row.payload),
      "utf8",
    ).toString("hex");
    values.push(
      `  (${sqlLiteral(row.jurisdictionKey)}, convert_from(decode('${payloadHex}', 'hex'), 'UTF8')::jsonb, '${digest}', ${row.sourceSha256 ? sqlLiteral(row.sourceSha256) : "null"}, ${sqlLiteral(row.reviewedAt)}::timestamptz, ${sqlLiteral(row.nextReviewAt)}::timestamptz, ${sqlLiteral(reviewerUserId)}::uuid, ${sqlLiteral(idempotencyKey)})`,
    );
  }
  if (
    approved.size !== seen.size ||
    !approved.has("US:CA:FONTANA:COMMERCIAL_WALL") ||
    !approved.has("US:CA:FONTANA:GENERAL")
  ) {
    throw new Error("Approval jurisdiction set does not match candidates");
  }
  return [
    "-- REVIEWED IMPORT ONLY. Inspect the approved manifest, project ref and diff before manual execution.",
    "-- This file is generated locally and does not connect to production.",
    "begin;",
    "insert into app.sign_code_reference_snapshots",
    "  (jurisdiction_key, payload, payload_sha256, source_sha256, reviewed_at, next_review_at, actor_user_id, idempotency_key)",
    "values",
    values.join(",\n"),
    "on conflict (idempotency_key) do nothing;",
    "commit;",
    "",
  ].join("\n");
}

async function main() {
  const args = process.argv.slice(2);
  const value = (flag) => {
    const index = args.indexOf(flag);
    return index < 0 ? null : args[index + 1];
  };
  const candidateFile = value("--candidates");
  const approvalFile = value("--approved-manifest");
  const out = value("--out");
  if (!candidateFile || !approvalFile || !out) {
    throw new Error(
      "Usage: build-reviewed-import.mjs --candidates FILE --approved-manifest FILE --reviewer-user-id UUID --out FILE",
    );
  }
  const [candidate, approval] = await Promise.all([
    readFile(candidateFile, "utf8").then(JSON.parse),
    readFile(approvalFile, "utf8").then(JSON.parse),
  ]);
  const sql = buildReviewedImportSql(
    candidate.candidates,
    approval,
    value("--reviewer-user-id"),
  );
  await writeFile(out, sql);
  process.stdout.write(
    `${JSON.stringify({ reviewedRows: candidate.candidates.length, out })}\n`,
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
