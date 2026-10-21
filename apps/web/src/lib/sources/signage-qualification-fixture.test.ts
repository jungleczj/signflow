import { readFile } from "node:fs/promises";

import type { RawEvidenceRecord } from "@signflow/opportunity-core";
import { qualifySignageLead } from "@signflow/vertical-signage";
import { describe, expect, it } from "vitest";

type Expected = Readonly<{
  role: "PRIMARY" | "CORROBORATING" | "EXCLUDED";
  reason:
    | "DIRECT_SIGN_PERMIT"
    | "SIGNAGE_RELEVANT_CONSTRUCTION"
    | "NON_SIGNAGE_CONSTRUCTION"
    | "OCCUPANCY_CORROBORATION_ONLY"
    | "TARGET_CONSUMER_NAICS"
    | "NON_TARGET_NAICS";
}>;

const direct: Expected = {
  role: "PRIMARY",
  reason: "DIRECT_SIGN_PERMIT",
};
const construction: Expected = {
  role: "PRIMARY",
  reason: "SIGNAGE_RELEVANT_CONSTRUCTION",
};
const nonSignageConstruction: Expected = {
  role: "EXCLUDED",
  reason: "NON_SIGNAGE_CONSTRUCTION",
};
const occupancy: Expected = {
  role: "CORROBORATING",
  reason: "OCCUPANCY_CORROBORATION_ONLY",
};
const targetTax: Expected = {
  role: "CORROBORATING",
  reason: "TARGET_CONSUMER_NAICS",
};
const nonTargetTax: Expected = {
  role: "EXCLUDED",
  reason: "NON_TARGET_NAICS",
};

const cases = [
  {
    sourceKey: "austin.sign_banner_permits",
    fixture: "austin-sign-permits.samples.json",
    expected: expectedMap(
      [
        "13710077",
        "13710051",
        "13709936",
        "13709898",
        "13709832",
        "13709732",
        "13709731",
        "13709103",
        "13708573",
        "13708562",
        "13708555",
        "13708543",
        "13708343",
        "13708340",
        "13708313",
        "13708293",
        "13708201",
        "13708153",
        "13707736",
        "13706963",
      ],
      direct,
    ),
  },
  {
    sourceKey: "austin.certificates_of_occupancy",
    fixture: "austin-certificates-of-occupancy.samples.json",
    expected: expectedMap(
      [
        "13757840",
        "13763359",
        "13749433",
        "13762864",
        "13762793",
        "13742212",
        "13752129",
        "13742213",
        "13762760",
        "13727984",
        "13762109",
        "13761646",
        "13762352",
        "13759722",
        "13762350",
        "13760833",
        "13724808",
        "13759082",
        "13759724",
        "13759550",
      ],
      occupancy,
    ),
  },
  {
    sourceKey: "austin.construction_permits.commercial",
    fixture: "austin-construction-permits.samples.json",
    expected: new Map([
      ...expectedEntries(
        ["13757840", "13763359", "13752129"],
        construction,
      ),
      ["13762950", direct] as const,
      ...expectedEntries(
        [
          "13749324",
          "13749433",
          "13730818",
          "13753849",
          "13741333",
          "13760076",
          "13614133",
          "13751226",
          "13762793",
          "13751280",
          "13754217",
          "13761963",
          "13711250",
          "13727984",
          "13664796",
          "13761637",
        ],
        nonSignageConstruction,
      ),
    ]),
  },
  {
    sourceKey: "texas.sales_tax_locations.austin",
    fixture: "texas-sales-tax-austin.samples.json",
    expected: new Map([
      ...expectedEntries(
        [
          "32103696269:2",
          "32099476973:1",
          "32099399134:1",
          "32099380977:1",
          "32099311170:1",
          "32099299474:1",
          "32099278833:1",
          "32099233549:2",
          "32098971305:1",
          "32099061221:1",
          "32099092119:2",
        ],
        targetTax,
      ),
      ...expectedEntries(
        [
          "32099432893:1",
          "32099402680:2",
          "32099330733:1",
          "32099330725:1",
          "32099381868:2",
          "32099330105:1",
          "32099297627:1",
          "32098969317:1",
          "32098989208:1",
        ],
        nonTargetTax,
      ),
    ]),
  },
] as const;

describe("four-source frozen signage qualification contract", () => {
  it.each(cases)(
    "matches all 20 independent labels for $sourceKey",
    async (sourceCase) => {
      const records = await readFixture(sourceCase.fixture);
      expect(records).toHaveLength(20);
      expect([...sourceCase.expected.keys()].sort()).toEqual(
        records.map(({ sourceRecordId }) => sourceRecordId).sort(),
      );

      const results = records.map(({ sourceRecordId, observed }) => ({
        sourceRecordId,
        actual: qualifySignageLead(
          rawRecord(sourceCase.sourceKey, sourceRecordId, observed),
        ),
        expected: sourceCase.expected.get(sourceRecordId),
      }));
      expect(
        results.filter(({ actual, expected }) => !same(actual, expected)),
      ).toEqual([]);
    },
  );
});

function expectedMap(ids: readonly string[], expected: Expected) {
  return new Map(expectedEntries(ids, expected));
}

function expectedEntries(ids: readonly string[], expected: Expected) {
  return ids.map((id) => [id, expected] as const);
}

async function readFixture(name: string) {
  const value = JSON.parse(
    await readFile(
      new URL(
        `../../../../../.scratch/phase-0-validation/evidence/${name}`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const records = value as Array<{
    sourceRecordId: string;
    observed: Readonly<Record<string, unknown>>;
  }>;
  if (name !== "austin-construction-permits.samples.json") return records;
  const relationships = JSON.parse(
    await readFile(
      new URL(
        "../../../../../.scratch/phase-1-opportunity-discovery/austin-construction-permit-relationship-overrides.json",
        import.meta.url,
      ),
      "utf8",
    ),
  ) as Array<Readonly<Record<string, string>>>;
  const byId = new Map(
    relationships.map((relationship) => [
      relationship.sourceRecordId,
      relationship,
    ]),
  );
  expect(byId.size).toBe(20);
  expect([...byId.keys()].sort()).toEqual(
    records.map(({ sourceRecordId }) => sourceRecordId).sort(),
  );
  return records.map((record) => ({
    ...record,
    observed: Object.freeze({
      ...record.observed,
      ...byId.get(record.sourceRecordId),
    }),
  }));
}

function rawRecord(
  sourceKey: string,
  sourceRecordId: string,
  data: Readonly<Record<string, unknown>>,
): RawEvidenceRecord {
  return {
    sourceKey,
    sourceRecordId,
    sourceUrl: `https://example.test/${sourceRecordId}`,
    observedAt: "2026-08-31T03:29:44.000Z",
    rawHash: `sha256:${"a".repeat(64)}`,
    rawEnvelope: data,
    responseHeaders: {},
    licenseDecision: "PUBLIC_DOMAIN",
    data,
  };
}

function same(
  left: Readonly<{ role: string; reason: string }>,
  right: Expected | undefined,
) {
  return left.role === right?.role && left.reason === right.reason;
}
