import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildImport,
  censusJurisdictionKey,
  jurisdictionKey,
  officialityFor,
  parseGazetteer,
  renderSql,
  sha256Json,
} from "./build-municipal-registry-import.mjs";

const HEADER =
  "USPS|GEOID|GEOIDFQ|ANSICODE|NAME|LSAD|FUNCSTAT|ALAND|AWATER|ALAND_SQMI|AWATER_SQMI|INTPTLAT|INTPTLONG";
const row = (usps, geoid, name, lsad, funcstat = "A") =>
  `${usps}|${geoid}|1600000US${geoid}|ANSI|${name}|${lsad}|${funcstat}|1|0|0.1|0|0|0`;

const gazetteerText = [
  HEADER,
  row("CA", "0605000", "Fontana city", "25"),
  row("TX", "4807000", "Fort Worth city", "25"),
  row("TX", "4805000", "Austin city", "25"),
  row("UT", "4967000", "Sandy city", "25"),
  row("CA", "0699999", "Some CDP", "57", "S"),
  row("CA", "0688888", "Old city", "25", "I"),
].join("\n");

function verification() {
  return {
    verifiedAt: "2026-11-29T12:00:00.000Z",
    jurisdictions: [
      {
        jurisdictionKey: "US:CA:FONTANA:GENERAL",
        sources: [
          {
            url: "https://fontana.legistar.com/LegislationDetail.aspx?GUID=657B18C5-3186-4163-992B-C5DBF22FCA61&ID=7642599&Options=&Search=",
            verdict: "VERIFIED",
            status: 200,
            sha256: "a".repeat(64),
          },
          {
            url: "https://library.municode.com/ca/fontana/codes/zoning_and_development_code?nodeId=ZODECOTA",
            verdict: "UNREACHABLE",
            status: 403,
            sha256: null,
          },
        ],
      },
      {
        jurisdictionKey: "US:TX:CITY:FORT_WORTH:GENERAL",
        sources: [
          {
            url: "https://www.fortworthtexas.gov/departments/development-services/permits/sign",
            verdict: "VERIFIED",
            status: 200,
            sha256: "b".repeat(64),
          },
          {
            url: "https://codelibrary.amlegal.com/codes/ftworth/latest/ftworth_tx/0-0-0-38831",
            verdict: "UNREACHABLE",
            status: 403,
            sha256: null,
          },
        ],
      },
      {
        jurisdictionKey: "US:UT:CITY:SANDY:GENERAL",
        sources: [
          {
            url: "https://sandy.utah.gov/signs",
            verdict: "VERIFIED",
            status: 200,
            sha256: "c".repeat(64),
          },
          {
            url: "https://library.municode.com/ut/sandy/codes/city_code?nodeId=COOR_TIT21LADECO_CH21-26SIOUAD",
            verdict: "UNREACHABLE",
            status: 403,
            sha256: null,
          },
        ],
      },
      {
        jurisdictionKey: "US:UT:CITY:SANDY:FREEWAY_PYLON",
        sources: [
          {
            url: "https://sandy.utah.gov/signs",
            verdict: "VERIFIED",
            status: 200,
            sha256: "c".repeat(64),
          },
          {
            url: "https://library.municode.com/ut/sandy/codes/city_code?nodeId=COOR_TIT21LADECO_CH21-26SIOUAD",
            verdict: "UNREACHABLE",
            status: 403,
            sha256: null,
          },
        ],
      },
    ],
  };
}

test("filters Census places to active incorporated places and strips LSAD suffix", () => {
  const rows = parseGazetteer(gazetteerText);
  assert.equal(rows.length, 4);
  assert.equal(rows[0].jurisdictionKey, "US:CA:CITY:FONTANA:GENERAL");
  assert.equal(jurisdictionKey("TX", "Fort Worth city"), "US:TX:CITY:FORT_WORTH:GENERAL");
  assert.equal(
    censusJurisdictionKey("US:UT:CITY:SANDY:FREEWAY_PYLON"),
    "US:UT:CITY:SANDY:GENERAL",
  );
});

test("officiality accepts government domains and city-specific code hosts only", () => {
  assert.deepEqual(
    officialityFor(
      { hostClass: "GOV", expectedHost: "www.fontanaca.gov" },
      "US:CA:FONTANA:GENERAL",
    ),
    { isOfficial: true, basis: "GOV_DOMAIN" },
  );
  assert.deepEqual(
    officialityFor(
      { hostClass: "AUTHORIZED_CODE_HOST", expectedHost: "fontana.legistar.com" },
      "US:CA:FONTANA:GENERAL",
    ),
    { isOfficial: true, basis: "CITY_CODE_HOST" },
  );
  assert.deepEqual(
    officialityFor(
      { hostClass: "AUTHORIZED_CODE_HOST", expectedHost: "codelibrary.amlegal.com" },
      "US:TX:CITY:FORT_WORTH:GENERAL",
    ),
    { isOfficial: false, basis: null },
  );
});

test("extracts three fields separately only when official and accessible conditions both hold", () => {
  const report = verification();
  const result = buildImport({
    gazetteerText,
    verification: report,
    verifiedAt: report.verifiedAt,
  });
  assert.equal(result.counts.jurisdictions, 4);
  assert.equal(result.counts.withSources, 3);
  assert.equal(result.counts.extractedCandidates, 4);
  const fontana = result.extractedCandidates.find(
    (entry) => entry.jurisdictionKey === "US:CA:FONTANA:GENERAL",
  );
  assert.ok(fontana.payload.summary.maxArea.value);
  assert.equal(fontana.sourceSha256, null);
  assert.ok(fontana.qualifyingSources.length >= 1);
  assert.ok(
    fontana.qualifyingSources.every((url) =>
      result.sourcesByJurisdiction
        .get("US:CA:CITY:FONTANA:GENERAL")
        .some(
          (source) =>
            source.url === url && source.isOfficial && source.isAccessible,
        ),
    ),
  );
  const sandy = result.extractedCandidates.find(
    (entry) => entry.jurisdictionKey === "US:UT:CITY:SANDY:FREEWAY_PYLON",
  );
  assert.ok(sandy);
  assert.equal(sandy.payload.summary.maxArea.value, "Up to 200 sq ft");
  assert.equal(sandy.payload.summary.height.value, "25 ft");
  assert.equal(sandy.payload.summary.permit.value, "Permit required");
  assert.ok(
    sandy.qualifyingSources.includes("https://sandy.utah.gov/signs"),
  );
  assert.ok(
    !result.extractedCandidates.some((entry) =>
      entry.payload.limitations.some((line) => line.includes("$75")),
    ),
  );
  assert.ok(
    result.jurisdictions.every(
      (entry) => !Object.hasOwn(entry, "fieldsPayload"),
    ),
  );
  assert.ok(
    !result.extractedCandidates.some(
      (entry) => entry.jurisdictionKey === "US:TX:CITY:AUSTIN:GENERAL",
    ),
  );
});

test("SQL is insert-only, idempotent and encodes JSON payloads as bytes", () => {
  const report = verification();
  const sql = renderSql(
    buildImport({
      gazetteerText,
      verification: report,
      verifiedAt: report.verifiedAt,
    }),
  );
  assert.match(sql, /on conflict \(jurisdiction_key, census_geoid\) do nothing/);
  assert.match(sql, /on conflict \(jurisdiction_id, url\) do nothing/);
  assert.match(sql, /convert_from\(decode\('[0-9a-f]+', 'hex'\), 'UTF8'\)::jsonb/);
  assert.doesNotMatch(sql, /fields_payload/);
  assert.equal(sha256Json({ a: 1 }), sha256Json({ a: 1 }));
});
