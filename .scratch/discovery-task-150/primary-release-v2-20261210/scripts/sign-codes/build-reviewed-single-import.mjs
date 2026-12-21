import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHA = /^[0-9a-f]{64}$/;
const KEY =
  /^US:[A-Z]{2}:(?:STATE|CITY:[A-Z][A-Z_]{1,79}:GENERAL)$|^US:CA:FONTANA:(?:GENERAL|COMMERCIAL_WALL)$/;
const positiveId = (value) => /^[1-9]\d*$/.test(String(value));
const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;

export function buildReviewedSingleImportSql(candidate, approval) {
  if (!KEY.test(candidate?.jurisdictionKey ?? ""))
    throw new Error("Valid jurisdictionKey required");
  if (!positiveId(approval?.organizationId) || !positiveId(approval?.projectId))
    throw new Error("Organization and project IDs required");
  if (!UUID.test(approval?.reviewerUserId ?? ""))
    throw new Error("Valid reviewerUserId required");
  if (
    !candidate.payload ||
    typeof candidate.payload !== "object" ||
    Array.isArray(candidate.payload)
  )
    throw new Error("Candidate payload object required");
  if (!candidate.payload.summary || !Array.isArray(candidate.payload.sources))
    throw new Error("Candidate summary and official sources required");
  const payloadSha256 = createHash("sha256")
    .update(JSON.stringify(candidate.payload))
    .digest("hex");
  const sourceSha256 = candidate.sourceSha256;
  const sourceHashValid =
    sourceSha256 === null || SHA.test(sourceSha256 ?? "");
  if (
    approval.jurisdictionKey !== candidate.jurisdictionKey ||
    approval.payloadSha256 !== payloadSha256 ||
    !Object.hasOwn(approval, "sourceSha256") ||
    !sourceHashValid ||
    approval.sourceSha256 !== sourceSha256
  )
    throw new Error(
      "Payload and source-baseline status require explicit matching approval",
    );
  const reviewedAt = new Date(approval.reviewedAt);
  const nextReviewAt = new Date(approval.nextReviewAt);
  if (
    !Number.isFinite(reviewedAt.getTime()) ||
    !Number.isFinite(nextReviewAt.getTime()) ||
    reviewedAt > new Date() ||
    nextReviewAt <= reviewedAt
  )
    throw new Error("Valid review window required");
  const idempotencyKey = `sign-code:reviewed:${candidate.jurisdictionKey}:${payloadSha256}:${sourceSha256 ?? "SOURCE_BASELINE_MISSING"}`;
  const payloadHex = Buffer.from(
    JSON.stringify(candidate.payload),
    "utf8",
  ).toString("hex");
  return [
    "-- REVIEWED SINGLE-JURISDICTION IMPORT. Check project/org/actor and approval before manual execution.",
    ...(sourceSha256 === null
      ? ["-- SOURCE_BASELINE_MISSING: official indexed text was reviewed, but original response bytes were not archived."]
      : []),
    "begin;",
    "select api.publish_reviewed_sign_code_reference(",
    `  ${approval.organizationId}::bigint, ${approval.projectId}::bigint,`,
    `  ${quote(candidate.jurisdictionKey)}, convert_from(decode('${payloadHex}', 'hex'), 'UTF8')::jsonb,`,
    `  ${quote(payloadSha256)}, ${sourceSha256 === null ? "null" : quote(sourceSha256)},`,
    `  ${quote(reviewedAt.toISOString())}::timestamptz, ${quote(nextReviewAt.toISOString())}::timestamptz,`,
    `  ${quote(approval.reviewerUserId)}::uuid, ${quote(idempotencyKey)}`,
    ");",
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
  const candidateFile = value("--candidate");
  const approvalFile = value("--approval");
  const out = value("--out");
  if (!candidateFile || !approvalFile || !out)
    throw new Error(
      "Usage: build-reviewed-single-import.mjs --candidate FILE --approval FILE --out FILE",
    );
  const [candidate, approval] = await Promise.all([
    readFile(candidateFile, "utf8").then(JSON.parse),
    readFile(approvalFile, "utf8").then(JSON.parse),
  ]);
  await writeFile(out, buildReviewedSingleImportSql(candidate, approval));
  process.stdout.write(
    `${JSON.stringify({ jurisdictionKey: candidate.jurisdictionKey, out })}\n`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
