import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";

import { municipalReferenceForJurisdictionKey } from "../../apps/web/src/lib/sign-codes/municipal-reference-catalog.ts";
import { municipalSourcesFor } from "../../apps/web/src/lib/sign-codes/municipal-source-registry.ts";

const INCORPORATED_LSAD = new Set([
  "00", "CG", "CN", "MG", "UC", "UG", "21", "25", "37", "43", "47", "53",
]);
const LSAD_SUFFIX =
  /(?: city and borough| consolidated government| metropolitan government| unified government| urban county| borough| city| town| village| municipality| corporation)$/i;

export function sha256Json(value) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function sqlLiteral(value) {
  if (value === null || value === undefined) return "null";
  return `'${String(value).replace(/'/g, "''")}'`;
}

function jsonLiteral(value) {
  return `convert_from(decode('${Buffer.from(JSON.stringify(value)).toString("hex")}', 'hex'), 'UTF8')::jsonb`;
}

export function jurisdictionKey(stateCode, rawCityName) {
  const normalized = String(rawCityName)
    .replace(LSAD_SUFFIX, "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!/^[A-Z][A-Z_]{1,79}$/.test(normalized)) return null;
  return `US:${stateCode}:CITY:${normalized}:GENERAL`;
}

/** Reviewed sign-type variants share one Census jurisdiction row. */
export function censusJurisdictionKey(key) {
  if (key.startsWith("US:CA:FONTANA:"))
    return "US:CA:CITY:FONTANA:GENERAL";
  if (key.startsWith("US:UT:CITY:SANDY:"))
    return "US:UT:CITY:SANDY:GENERAL";
  return key;
}

export function parseGazetteer(text) {
  const lines = text.split(/\r?\n/).filter(Boolean);
  const header = lines.shift()?.split("|") ?? [];
  const index = Object.fromEntries(header.map((name, i) => [name, i]));
  const rows = [];
  for (const line of lines) {
    const cells = line.split("|");
    if (cells[index.FUNCSTAT] !== "A") continue;
    if (!INCORPORATED_LSAD.has(cells[index.LSAD])) continue;
    const stateCode = cells[index.USPS];
    const cityName = cells[index.NAME];
    const key = jurisdictionKey(stateCode, cityName);
    if (!key) continue;
    rows.push({
      jurisdictionKey: key,
      censusGeoid: cells[index.GEOID],
      cityName,
      stateCode,
      lsad: cells[index.LSAD],
    });
  }
  return rows;
}

/** GOV domains and city-specific legislative hosts are official; generic
 * third-party codifiers are not assumed official without a separate review. */
export function officialityFor(source, key) {
  if (source.hostClass === "GOV")
    return { isOfficial: true, basis: "GOV_DOMAIN" };
  const parts = key.split(":");
  const cityPart = parts[2] === "CITY" ? parts[3] : parts[2];
  const citySlug = cityPart?.toLowerCase().replace(/_/g, "");
  if (
    source.hostClass === "AUTHORIZED_CODE_HOST" &&
    citySlug &&
    source.expectedHost.toLowerCase().replace(/[^a-z]/g, "").startsWith(citySlug)
  )
    return { isOfficial: true, basis: "CITY_CODE_HOST" };
  return { isOfficial: false, basis: null };
}

export function buildSourceRows(entryKey, verification, verifiedAt) {
  const reportEntry = verification?.jurisdictions?.find(
    (candidate) => candidate.jurisdictionKey === entryKey,
  );
  return municipalSourcesFor(entryKey).map((source) => {
    const checked = reportEntry?.sources?.find(
      (candidate) => candidate.url === source.url,
    );
    const verdict = checked?.verdict ?? "PENDING";
    const officiality = officialityFor(source, entryKey);
    const status = Number(checked?.status);
    return {
      title: source.title,
      url: source.url,
      role: source.role,
      hostClass: source.hostClass,
      expectedHost: source.expectedHost,
      expectedMarkers: source.expectedMarkers,
      isOfficial: officiality.isOfficial,
      officialityBasis: officiality.basis,
      isAccessible: verdict === "VERIFIED",
      lastHttpStatus: Number.isInteger(status) ? status : null,
      lastCheckedAt: verdict === "VERIFIED" ? verifiedAt : null,
      verificationVerdict: verdict,
      sourceSha256: checked?.sha256 ?? null,
      reviewedAt: source.reviewedAt,
      checkForDiscovery: source.checkForDiscovery,
      notes: null,
    };
  });
}

export function curatedResult(key) {
  const result = municipalReferenceForJurisdictionKey(key);
  if (!result) return null;
  return {
    status: result.status,
    scope: result.scope,
    reviewedAt: result.reviewedAt,
    sources: result.sources,
    maxArea: result.maxArea,
    permit: result.permit,
    height: result.height,
    summary: result.summary,
    guidance: result.guidance,
    limitations: result.limitations,
  };
}

export function buildImport({ gazetteerText, verification, verifiedAt }) {
  const jurisdictions = parseGazetteer(gazetteerText);
  const registryKeys = (verification?.jurisdictions ?? []).map(
    (entry) => entry.jurisdictionKey,
  );
  const byKey = new Map();
  for (const jurisdiction of jurisdictions) {
    if (!byKey.has(jurisdiction.jurisdictionKey))
      byKey.set(jurisdiction.jurisdictionKey, []);
    byKey.get(jurisdiction.jurisdictionKey).push(jurisdiction);
  }
  const sourcesByJurisdiction = new Map();
  for (const key of registryKeys) {
    const censusKey = censusJurisdictionKey(key);
    if (!byKey.has(censusKey)) continue;
    const previous = sourcesByJurisdiction.get(censusKey) ?? [];
    const merged = new Map(
      [...previous, ...buildSourceRows(key, verification, verifiedAt)].map(
        (source) => [source.url, source],
      ),
    );
    sourcesByJurisdiction.set(censusKey, [...merged.values()]);
  }
  const enriched = jurisdictions.map((jurisdiction) => {
    const sources = sourcesByJurisdiction.get(jurisdiction.jurisdictionKey);
    if (!sources?.length) return jurisdiction;
    return {
      ...jurisdiction,
      sourceReviewStatus: "VERIFIED",
      reviewedAt: verification?.verifiedAt ?? verifiedAt,
      notes: "Municipal source metadata registry; not a legal conclusion.",
    };
  });
  const extractedCandidates = [];
  for (const key of registryKeys) {
    const censusKey = censusJurisdictionKey(key);
    const sources = sourcesByJurisdiction.get(censusKey) ?? [];
    const qualifying = sources.filter(
      (source) => source.isOfficial && source.isAccessible,
    );
    const payload = curatedResult(key);
    if (!qualifying.length || !payload) continue;
    extractedCandidates.push({
      jurisdictionKey: key,
      payload,
      sourceSha256: null,
      sourceHashes: Object.fromEntries(
        qualifying.map((source) => [source.url, source.sourceSha256]),
      ),
      qualifyingSources: qualifying.map((source) => source.url),
      reviewedAt: verification?.verifiedAt ?? verifiedAt,
      extractionNote:
        "Conditional reviewed reference. Source byte baseline not archived; publish only after explicit reviewer approval.",
    });
  }
  return {
    verifiedAt,
    counts: {
      jurisdictions: enriched.length,
      withSources: sourcesByJurisdiction.size,
      extractedCandidates: extractedCandidates.length,
    },
    jurisdictions: enriched,
    sourcesByJurisdiction,
    extractedCandidates,
  };
}

export function renderSql(importData) {
  const lines = [
    "-- Generated from Census Gazetteer and reviewed municipal source verification.",
    "-- Insert-only, idempotent source metadata. Three fields are NOT stored here.",
    "begin;",
  ];
  for (const row of importData.jurisdictions) {
    lines.push(
      `insert into app.sign_code_municipal_jurisdictions (` +
        `jurisdiction_key,census_geoid,city_name,state_code,lsad,` +
        `source_review_status,reviewed_at,notes` +
        `) values (` +
        [
          sqlLiteral(row.jurisdictionKey),
          sqlLiteral(row.censusGeoid),
          sqlLiteral(row.cityName),
          sqlLiteral(row.stateCode),
          sqlLiteral(row.lsad),
          sqlLiteral(row.sourceReviewStatus ?? "PENDING_SOURCE"),
          sqlLiteral(row.reviewedAt ?? null),
          sqlLiteral(row.notes ?? null),
        ].join(",") +
        `) on conflict (jurisdiction_key, census_geoid) do nothing;`,
    );
  }
  for (const [key, sources] of importData.sourcesByJurisdiction) {
    for (const source of sources) {
      lines.push(
        `insert into app.sign_code_municipal_sources (` +
          `jurisdiction_id,title,url,role,host_class,expected_host,` +
          `expected_markers,is_official,officiality_basis,is_accessible,` +
          `last_http_status,last_checked_at,verification_verdict,` +
          `source_sha256,reviewed_at,check_for_discovery,notes` +
          `) values (` +
          [
            `(select id from app.sign_code_municipal_jurisdictions where jurisdiction_key=${sqlLiteral(key)} limit 1)`,
            sqlLiteral(source.title),
            sqlLiteral(source.url),
            sqlLiteral(source.role),
            sqlLiteral(source.hostClass),
            sqlLiteral(source.expectedHost),
            jsonLiteral(source.expectedMarkers),
            String(source.isOfficial),
            sqlLiteral(source.officialityBasis),
            String(source.isAccessible),
            sqlLiteral(source.lastHttpStatus),
            sqlLiteral(source.lastCheckedAt),
            sqlLiteral(source.verificationVerdict),
            sqlLiteral(source.sourceSha256),
            sqlLiteral(source.reviewedAt),
            String(source.checkForDiscovery),
            sqlLiteral(source.notes),
          ].join(",") +
          `) on conflict (jurisdiction_id, url) do nothing;`,
      );
    }
  }
  lines.push("commit;");
  return `${lines.join("\n")}\n`;
}

async function main() {
  const args = process.argv.slice(2);
  const option = (flag) => {
    const index = args.indexOf(flag);
    return index === -1 ? null : args[index + 1];
  };
  const gazetteerFile = option("--gazetteer");
  const verificationFile = option("--verification");
  const out = option("--out");
  const json = option("--json");
  const candidates = option("--candidates");
  if (!gazetteerFile || !verificationFile || !out || !json || !candidates)
    throw new Error(
      "Usage: build-municipal-registry-import.mjs --gazetteer FILE --verification FILE --out FILE --json FILE --candidates FILE",
    );
  const [gazetteerText, verificationText] = await Promise.all([
    readFile(gazetteerFile, "utf8"),
    readFile(verificationFile, "utf8"),
  ]);
  const verification = JSON.parse(verificationText);
  const importData = buildImport({
    gazetteerText,
    verification,
    verifiedAt: verification.verifiedAt,
  });
  for (const file of [out, json, candidates]) {
    await mkdir(dirname(file), { recursive: true });
  }
  await writeFile(out, renderSql(importData));
  await writeFile(json, `${JSON.stringify(importData, null, 2)}\n`);
  await writeFile(
    candidates,
    `${JSON.stringify({ rows: importData.extractedCandidates }, null, 2)}\n`,
  );
  process.stdout.write(
    `${JSON.stringify({ counts: importData.counts, out, json, candidates })}\n`,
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
