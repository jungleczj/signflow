import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";

export function hashJson(value) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

/** Split a Postgres VALUES tuple while preserving quoted JSON payloads. */
export function splitSqlValues(text) {
  const values = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === "'" && text[index + 1] === "'") {
        current += "'";
        index += 1;
        continue;
      }
      if (char === "'") {
        quoted = false;
        continue;
      }
      current += char;
      continue;
    }
    if (char === "'") {
      quoted = true;
      continue;
    }
    if (char === ",") {
      values.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  values.push(current.trim());
  return values;
}

function sqlText(value) {
  if (value === null || value === undefined || value === "null") return "null";
  return `'${String(value).replaceAll("'", "''")}'`;
}

function cleanSqlValue(value) {
  return typeof value === "string"
    ? value.replace(/::[a-z]+(?:\[\])?$/i, "").trim()
    : value;
}

function tupleValues(line) {
  return (
    /values \((.*?)\) on conflict/i.exec(line) ?? /values \((.*)\);?$/.exec(line)
  );
}

export function parseStateSnapshots(sql) {
  const rows = new Map();
  for (const line of sql.split("\n")) {
    if (!line.startsWith("insert into app.sign_code_reference_snapshots")) continue;
    const match = tupleValues(line);
    if (!match) continue;
    const values = splitSqlValues(match[1]).map(cleanSqlValue);
    const key = values[0];
    const stateCode = /^US:([A-Z]{2}):STATE$/.exec(key)?.[1];
    if (!stateCode || rows.has(stateCode)) continue;
    rows.set(stateCode, {
      jurisdictionKey: key,
      payload: JSON.parse(values[1]),
      payloadSha256: values[2],
      sourceSha256: values[3] === "null" ? null : values[3],
      reviewedAt: values[4],
      nextReviewAt: values[5],
      actorUserId: values[6],
      idempotencyKey: values[7],
      ruleScope: values[8],
      primarySourceUrl: values[9] === "null" ? null : values[9],
      primarySourceAccessible: values[10],
      primarySourceHttpStatus: values[11],
      primarySourceCheckedAt: values[12] === "null" ? null : values[12],
    });
  }
  return rows;
}

export function parseMunicipalJurisdictions(sql) {
  const rows = [];
  for (const line of sql.split("\n")) {
    if (!line.startsWith("insert into app.sign_code_municipal_jurisdictions")) continue;
    const match = tupleValues(line);
    if (!match) continue;
    const values = splitSqlValues(match[1]).map(cleanSqlValue);
    rows.push({
      jurisdictionKey: values[0],
      censusGeoid: values[1],
      cityName: values[2],
      stateCode: values[3],
      sourceReviewStatus: values[5],
    });
  }
  return rows;
}

export function buildCityBackfill({
  municipalSql,
  stateSql,
  candidates,
  actorUserId,
  now = new Date(),
}) {
  if (!/^[0-9a-f-]{36}$/i.test(actorUserId ?? ""))
    throw new Error("Valid actorUserId required");
  const states = parseStateSnapshots(stateSql);
  const cities = parseMunicipalJurisdictions(municipalSql);
  const candidateByKey = new Map(
    (candidates?.rows ?? []).map((row) => [row.jurisdictionKey, row.payload]),
  );
  const reviewedAt = now.toISOString();
  const nextReviewAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const rows = [];
  const skipped = [];

  for (const city of cities) {
    const candidate = candidateByKey.get(city.jurisdictionKey);
    const state = states.get(city.stateCode);
    if (!candidate && !state) {
      skipped.push({ jurisdictionKey: city.jurisdictionKey, reason: "NO_STATE_SNAPSHOT" });
      continue;
    }
    const source = candidate
      ? { kind: "CITY", payload: candidate, state: null }
      : { kind: "STATE", payload: state.payload, state };
    const payload = {
      ...source.payload,
      jurisdictionText: `${city.cityName}, ${city.stateCode}`,
    };
    const payloadSha256 = hashJson(payload);
    rows.push({
      jurisdictionKey: city.jurisdictionKey,
      backfillKind: source.kind,
      payload,
      payloadSha256,
      sourceSha256: source.state?.sourceSha256 ?? null,
      reviewedAt: source.state?.reviewedAt ?? reviewedAt,
      nextReviewAt: source.state?.nextReviewAt ?? nextReviewAt,
      actorUserId,
      idempotencyKey: `sign-code:city-backfill:${city.jurisdictionKey}:${payloadSha256}`,
      ruleScope: source.kind === "STATE" ? "STATE" : "MUNICIPAL",
      primarySourceUrl: source.state?.primarySourceUrl ?? null,
      primarySourceAccessible: source.state?.primarySourceAccessible ?? "null",
      primarySourceHttpStatus: source.state?.primarySourceHttpStatus ?? "null",
      primarySourceCheckedAt: source.state?.primarySourceCheckedAt ?? null,
    });
  }

  return { rows, skipped, states: states.size, cities: cities.length };
}

export function renderSql(build) {
  const columns =
    "(jurisdiction_key, payload, payload_sha256, source_sha256, reviewed_at, next_review_at, actor_user_id, idempotency_key, rule_scope, primary_source_url, primary_source_accessible, primary_source_http_status, primary_source_checked_at)";
  const tuples = build.rows.map(
    (row) =>
      `(${sqlText(row.jurisdictionKey)}, ${sqlText(JSON.stringify(row.payload))}, ${sqlText(row.payloadSha256)}, ${sqlText(row.sourceSha256)}, ${sqlText(row.reviewedAt)}, ${sqlText(row.nextReviewAt)}, ${sqlText(row.actorUserId)}, ${sqlText(row.idempotencyKey)}, ${sqlText(row.ruleScope)}, ${sqlText(row.primarySourceUrl)}, ${row.primarySourceAccessible}, ${row.primarySourceHttpStatus}, ${sqlText(row.primarySourceCheckedAt)})`,
  );
  return [
    "-- FULL-CITY BACKFILL: city candidate first, then the state snapshot.",
    "-- Idempotent and insert-only. Generated values are never guessed.",
    `insert into app.sign_code_reference_snapshots ${columns} values`,
    tuples.join(",\n"),
    "on conflict (idempotency_key) do nothing;",
    "",
  ].join("\n");
}

async function main() {
  const args = process.argv.slice(2);
  const value = (flag) => {
    const index = args.indexOf(flag);
    return index < 0 ? null : args[index + 1];
  };
  const municipalSqlFile = value("--municipal-sql");
  const stateSqlFile = value("--state-sql");
  const candidatesFile = value("--candidates");
  const actorUserId = value("--actor-user-id");
  const out = value("--out");
  const jsonOut = value("--json");
  if (!municipalSqlFile || !stateSqlFile || !actorUserId || !out)
    throw new Error(
      "Usage: build-city-backfill-import.mjs --municipal-sql FILE --state-sql FILE --candidates FILE --actor-user-id UUID --out FILE [--json FILE]",
    );
  const [municipalSql, stateSql, candidatesJson] = await Promise.all([
    readFile(municipalSqlFile, "utf8"),
    readFile(stateSqlFile, "utf8"),
    candidatesFile ? readFile(candidatesFile, "utf8").then(JSON.parse) : Promise.resolve({ rows: [] }),
  ]);
  const build = buildCityBackfill({
    municipalSql,
    stateSql,
    candidates: candidatesJson,
    actorUserId,
  });
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, renderSql(build));
  if (jsonOut) {
    await mkdir(dirname(jsonOut), { recursive: true });
    await writeFile(
      jsonOut,
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          states: build.states,
          cities: build.cities,
          archived: build.rows.length,
          skipped: build.skipped,
        },
        null,
        2,
      ) + "\n",
    );
  }
  process.stdout.write(
    `${JSON.stringify({ out, archived: build.rows.length, skipped: build.skipped.length })}\n`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
