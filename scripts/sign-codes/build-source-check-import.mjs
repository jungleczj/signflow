import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const KEY_RE = /^US:[A-Z]{2}:STATE$|^US:CA:FONTANA:(COMMERCIAL_WALL|GENERAL)$/;
const OUTCOMES = new Set([
  "BASELINE_MISSING",
  "UNCHANGED",
  "CHANGED",
  "UNAVAILABLE",
]);
const escapeSql = (value) => `'${String(value).replaceAll("'", "''")}'`;

export function buildSourceCheckImportSql(report, actorKey) {
  if (!/^[a-zA-Z0-9:_-]{3,100}$/.test(actorKey ?? "")) {
    throw new Error("Explicit non-secret --actor-key required");
  }
  if (
    !Number.isFinite(Date.parse(report?.checkedAt)) ||
    !Array.isArray(report?.checks)
  ) {
    throw new Error("Invalid source check report");
  }
  const rows = [];
  const seen = new Set();
  for (const check of report.checks) {
    if (
      !KEY_RE.test(check.jurisdictionKey) ||
      seen.has(check.jurisdictionKey)
    ) {
      throw new Error("Invalid or duplicate jurisdiction key");
    }
    seen.add(check.jurisdictionKey);
    if (
      !/^[1-9]\d*$/.test(String(check.snapshotId)) ||
      !OUTCOMES.has(check.outcome)
    ) {
      throw new Error(
        `Snapshot ID or outcome missing for ${check.jurisdictionKey}`,
      );
    }
    if (!Array.isArray(check.sources) || check.sources.length === 0) {
      throw new Error("Source details required");
    }
    const details = { sources: check.sources };
    const hashes = check.sources.map(({ url, sha256 }) => [url, sha256]);
    const sourceSha = hashes.every(([, hash]) =>
      /^[0-9a-f]{64}$/.test(hash ?? ""),
    )
      ? createHash("sha256").update(JSON.stringify(hashes)).digest("hex")
      : null;
    const detailsHex = Buffer.from(JSON.stringify(details), "utf8").toString(
      "hex",
    );
    const runKey = `sign-code-check:${report.checkedAt}:${check.jurisdictionKey}:${check.snapshotId}`;
    rows.push(
      `  (${escapeSql(check.jurisdictionKey)}, ${check.snapshotId}, ${escapeSql(report.checkedAt)}::timestamptz, ${sourceSha ? escapeSql(sourceSha) : "null"}, ${escapeSql(check.outcome)}, ${escapeSql(runKey)}, ${escapeSql(actorKey)}, convert_from(decode('${detailsHex}', 'hex'), 'UTF8')::jsonb)`,
    );
  }
  if (rows.length !== 53)
    throw new Error("Expected all 53 jurisdiction checks");
  return [
    "-- REVIEW SOURCE CHECKS. Requires actual snapshot IDs from production archive; no legal summary is changed.",
    "begin;",
    "insert into app.sign_code_source_checks",
    "  (jurisdiction_key, snapshot_id, checked_at, source_sha256, outcome, run_key, actor_key, details)",
    "values",
    rows.join(",\n"),
    "on conflict (run_key) do nothing;",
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
  const file = value("--report");
  const out = value("--out");
  if (!file || !out)
    throw new Error(
      "Usage: build-source-check-import.mjs --report FILE --actor-key KEY --out FILE",
    );
  const report = JSON.parse(await readFile(file, "utf8"));
  const sql = buildSourceCheckImportSql(report, value("--actor-key"));
  await writeFile(out, sql);
  process.stdout.write(
    `${JSON.stringify({ rows: report.checks.length, out })}\n`,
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
