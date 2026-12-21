import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import { createAustinCertificatesOfOccupancyConnector } from "./austin-certificates-of-occupancy";
import { createAustinConstructionPermitsConnector } from "./austin-construction-permits";
import { createAustinSignPermitsConnector } from "./austin-sign-permits";
import type { HttpClient, SourceConnector, SourceRecord } from "./contract";
import { createSourceConnectorRegistry } from "./registry";
import { createTexasSalesTaxAustinConnector } from "./texas-sales-tax-austin";

const evidenceRoot = new URL(
  "../../../.scratch/phase-0-validation/evidence/",
  import.meta.url,
);

const cases = [
  {
    key: "austin.sign_banner_permits",
    fixture: "austin-sign-permits.samples.json",
    create: createAustinSignPermitsConnector,
    raw: {
      permit_id: "13710077",
      permit_number: "2026-066206 SB",
      permit_location_name: "5001 NUCKOLS CROSSING ROAD",
      permit_description: "ONE NEW SET OF ILLUMINATED CHANNEL LETTERS",
      permit_in_date: "2026-05-26T12:29:35",
      permit_status: "Internet Pending",
      permit_work_type: "Awning",
      city: "AUSTIN",
      state: "TX",
      zip_code: "78744",
      latitude: "30.19538687",
      longitude: "-97.73695084",
    },
    expectedData: {
      permitNumber: "2026-066206 SB",
      addressLine1: "5001 NUCKOLS CROSSING ROAD",
      description: "ONE NEW SET OF ILLUMINATED CHANNEL LETTERS",
      inDate: "2026-05-26T12:29:35",
      status: "Internet Pending",
      workType: "Awning",
      city: "AUSTIN",
      state: "TX",
      zip: "78744",
      latitude: "30.19538687",
      longitude: "-97.73695084",
    },
    expectedId: "13710077",
    expectedSourceUrl:
      "https://data.austintexas.gov/resource/8wgz-z8nv.json?permit_id=13710077",
    expectedOrder: "permit_in_date asc,permit_id asc",
    expectedWhere: "permit_id is not null",
    expectedCursorWhere:
      "permit_in_date > '2026-05-21T15:08:31' or (permit_in_date = '2026-05-21T15:08:31' and permit_id > '13708562')",
  },
  {
    key: "austin.construction_permits.commercial",
    fixture: "austin-construction-permits.samples.json",
    create: createAustinConstructionPermitsConnector,
    raw: {
      project_id: "13730818",
      masterpermitnum: "13730812",
      permittype: "MP",
      permit_type_desc: "Mechanical Permit",
      permit_number: "2026-084655 MP",
      issue_date: "2026-08-28",
      permit_class: "C-1001 Commercial Finish Out",
      work_class: "Remodel",
      permit_location: "1100 S LAMAR BLVD STE 210",
      description: "Interior remodel for a coffee tenant",
      original_city: "AUSTIN",
      original_state: "TX",
      original_zip: "78704",
    },
    expectedData: {
      projectId: "13730818",
      masterPermitNumber: "13730812",
      permitTypeCode: "MP",
      permitTypeDescription: "Mechanical Permit",
      permitNumber: "2026-084655 MP",
      issueDate: "2026-08-28",
      permitClass: "C-1001 Commercial Finish Out",
      workClass: "Remodel",
      addressLine1: "1100 S LAMAR BLVD STE 210",
      description: "Interior remodel for a coffee tenant",
      city: "AUSTIN",
      state: "TX",
      zip: "78704",
    },
    expectedId: "13730818",
    expectedSourceUrl:
      "https://data.austintexas.gov/resource/3syk-w9eu.json?project_id=13730818",
    expectedOrder: "issue_date asc,project_id asc",
    expectedWhere:
      "project_id is not null AND permit_class_mapped='Commercial'",
    expectedCursorWhere:
      "issue_date > '2026-08-28' or (issue_date = '2026-08-28' and project_id > '13749433')",
    expectedRequestedFields: [
      "project_id",
      "masterpermitnum",
      "permittype",
      "permit_type_desc",
    ],
  },
  {
    key: "austin.certificates_of_occupancy",
    fixture: "austin-certificates-of-occupancy.samples.json",
    create: createAustinCertificatesOfOccupancyConnector,
    raw: {
      project_id: "13757840",
      masterpermitnum: "13706310",
      permittype: "BP",
      permit_type_desc: "Building Permit",
      permit_number: "2026-108035 BP",
      issue_date: "2026-08-28",
      permit_class: "C-1001 Commercial Finish Out",
      work_class: "Remodel",
      permit_location: "2201 E 6TH ST STE 101",
      description: "Certificate of occupancy for retail tenant",
      original_city: "AUSTIN",
      original_state: "TX",
      original_zip: "78702",
    },
    expectedData: {
      projectId: "13757840",
      masterPermitNumber: "13706310",
      permitTypeCode: "BP",
      permitTypeDescription: "Building Permit",
      permitNumber: "2026-108035 BP",
      issueDate: "2026-08-28",
      permitClass: "C-1001 Commercial Finish Out",
      workClass: "Remodel",
      addressLine1: "2201 E 6TH ST STE 101",
      description: "Certificate of occupancy for retail tenant",
      city: "AUSTIN",
      state: "TX",
      zip: "78702",
    },
    expectedId: "13757840",
    expectedSourceUrl:
      "https://data.austintexas.gov/resource/f9mz-m6dy.json?project_id=13757840",
    expectedOrder: "issue_date asc,project_id asc",
    expectedWhere:
      "project_id is not null AND permit_class_mapped='Commercial'",
    expectedCursorWhere:
      "issue_date > '2026-08-28' or (issue_date = '2026-08-28' and project_id > '13727984')",
    expectedRequestedFields: [
      "project_id",
      "masterpermitnum",
      "permittype",
      "permit_type_desc",
    ],
  },
  {
    key: "texas.sales_tax_locations.austin",
    fixture: "texas-sales-tax-austin.samples.json",
    create: createTexasSalesTaxAustinConnector,
    raw: {
      tp_number: "32103696269",
      loc_number: "2",
      loc_name: "X ROLLING RUBBER LLC",
      first_sale_date: "2026-06-01",
      address_number: "1401",
      address_text: "E 5TH ST",
      loc_city: "AUSTIN",
      loc_state: "TX",
      loc_zip: "78728",
      naics: "441320",
    },
    expectedData: {
      name: "X ROLLING RUBBER LLC",
      firstSaleDate: "2026-06-01",
      addressNumber: "1401",
      addressText: "E 5TH ST",
      city: "AUSTIN",
      state: "TX",
      zip: "78728",
      naics: "441320",
    },
    expectedId: "32103696269:2",
    expectedSourceUrl:
      "https://data.texas.gov/resource/3kx8-uryv.json?tp_number=32103696269&loc_number=2",
    expectedOrder: "first_sale_date asc,tp_number asc,loc_number asc",
    expectedWhere:
      "loc_city='AUSTIN' AND tp_number is not null AND loc_number is not null",
    expectedCursorWhere:
      "first_sale_date > '2023-12-31' or (first_sale_date = '2023-12-31' and tp_number > '32099330105') or (first_sale_date = '2023-12-31' and tp_number = '32099330105' and loc_number > '1')",
  },
] as const;

describe.each(cases)("$key frozen source contract", (sourceCase) => {
  it("returns exactly 20 unique, minimized records with complete provenance", async () => {
    const fixture = await readFixture(sourceCase.fixture);
    const http = createFakeHttp([{ status: 200, body: fixture }]);
    const connector = sourceCase.create({
      http,
      observedAt: "2026-08-31T03:29:44.000Z",
      sleep: noSleep,
      random: () => 0,
    });

    const page = await connector.fetchPage({
      limit: 20,
      signal: new AbortController().signal,
    });

    expect(page.records).toHaveLength(20);
    expect(
      new Set(page.records.map(({ sourceRecordId }) => sourceRecordId)).size,
    ).toBe(20);
    expect(page.records.every(hasCompleteProvenance)).toBe(true);
    expect(page.records.every(hasOnlyApprovedBusinessFields)).toBe(true);
    const firstRecord = page.records[0]!;
    expect(firstRecord.rawEnvelope).toEqual(fixture[0]);
    expect(firstRecord.responseHeaders).toEqual({ etag: '"fixture-v1"' });
    expect(firstRecord.rawHash).toBe(
      `sha256:${createHash("sha256").update(stableJson(firstRecord.rawEnvelope)).digest("hex")}`,
    );
    expect(Object.isFrozen(firstRecord.rawEnvelope)).toBe(true);
    expect(Object.isFrozen(firstRecord.rawEnvelope.observed)).toBe(true);
    expect(http.calls).toHaveLength(1);
    expect(http.calls[0]).toContain("%24select=");
  });

  it("uses a stable cursor and produces zero overlap between adjacent pages", async () => {
    const fixture = await readFixture(sourceCase.fixture);
    const http = createFakeHttp([
      { status: 200, body: fixture.slice(0, 10) },
      { status: 200, body: fixture.slice(10, 20) },
    ]);
    const connector = sourceCase.create({
      http,
      observedAt: "2026-08-31T03:29:44.000Z",
      sleep: noSleep,
      random: () => 0,
    });

    const first = await fetch(connector, undefined, 10);
    const second = await fetch(connector, first.nextCursor, 10);
    const firstIds = new Set(
      first.records.map(({ sourceRecordId }) => sourceRecordId),
    );

    expect(first.nextCursor).toBeTruthy();
    expect(
      second.records.some(({ sourceRecordId }) => firstIds.has(sourceRecordId)),
    ).toBe(false);
    const secondRequest = new URL(http.calls[1]!);
    expect(secondRequest.searchParams.get("$where")).toBe(
      `(${sourceCase.expectedWhere}) and (${sourceCase.expectedCursorWhere})`,
    );
  });

  it("maps the minimized live Socrata field shape and deterministic order", async () => {
    const http = createFakeHttp([{ status: 200, body: [sourceCase.raw] }]);
    const connector = sourceCase.create({
      http,
      observedAt: "2026-08-31T03:29:44.000Z",
      sleep: noSleep,
      random: () => 0,
    });

    const page = await fetch(connector, undefined, 1);
    const requestUrl = new URL(http.calls[0]!);

    expect(page.quarantined).toHaveLength(0);
    expect(page.records[0]).toMatchObject({
      sourceRecordId: sourceCase.expectedId,
      sourceUrl: sourceCase.expectedSourceUrl,
      data: sourceCase.expectedData,
    });
    expect(requestUrl.searchParams.get("$order")).toBe(
      sourceCase.expectedOrder,
    );
    expect(requestUrl.searchParams.get("$where")).toBe(
      sourceCase.expectedWhere,
    );
    if ("expectedRequestedFields" in sourceCase) {
      const selectedFields = new Set(
        requestUrl.searchParams.get("$select")?.split(",") ?? [],
      );
      expect(
        sourceCase.expectedRequestedFields.every((field) =>
          selectedFields.has(field),
        ),
      ).toBe(true);
    }
  });
});

describe("Socrata resilience and registry policy", () => {
  it.each([1, 2, 3])(
    "recovers after %i retryable failures without exceeding the retry bound",
    async (failureCount) => {
      const fixture = await readFixture("austin-sign-permits.samples.json");
      const http = createFakeHttp([
        ...Array.from({ length: failureCount }, () => ({
          status: 503,
          body: {},
        })),
        { status: 200, body: [fixture[0]!] },
      ]);
      const connector = createAustinSignPermitsConnector({
        http,
        observedAt: "2026-08-31T03:29:44.000Z",
        sleep: noSleep,
        random: () => 0,
      });

      const page = await fetch(connector, undefined, 1);

      expect(page.records).toHaveLength(1);
      expect(http.calls).toHaveLength(failureCount + 1);
    },
  );

  it("aborts a request at the configured timeout boundary", async () => {
    const request = vi.fn(
      async (_url: string, init: { signal: AbortSignal }) =>
        new Promise<never>((_resolve, reject) => {
          init.signal.addEventListener(
            "abort",
            () => reject(init.signal.reason),
            { once: true },
          );
        }),
    );
    const connector = createAustinSignPermitsConnector({
      http: { request },
      observedAt: "2026-08-31T03:29:44.000Z",
      sleep: noSleep,
      random: () => 0,
      requestTimeoutMilliseconds: 5,
    });

    await expect(fetch(connector, undefined, 1)).rejects.toMatchObject({
      name: "TimeoutError",
    });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it.each([429, 500, 503])(
    "bounds retries for HTTP %i at three retries",
    async (status) => {
      const http = createFakeHttp([
        { status, body: {} },
        { status, body: {} },
        { status, body: {} },
        { status, body: {} },
      ]);
      const connector = createAustinSignPermitsConnector({
        http,
        observedAt: "2026-08-31T03:29:44.000Z",
        sleep: noSleep,
        random: () => 0,
      });

      await expect(fetch(connector, undefined, 20)).rejects.toThrow(
        "SOURCE_RETRY_EXHAUSTED",
      );
      expect(http.calls).toHaveLength(4);
    },
  );

  it("quarantines schema drift instead of silently accepting the page", async () => {
    const fixture = await readFixture("austin-sign-permits.samples.json");
    const drifted = fixture.map((record, index) => {
      const observed = record.observed as Record<string, unknown>;
      return index === 0
        ? { ...record, observed: { zip: observed.zip } }
        : record;
    });
    const connector = createAustinSignPermitsConnector({
      http: createFakeHttp([{ status: 200, body: drifted }]),
      observedAt: "2026-08-31T03:29:44.000Z",
      sleep: noSleep,
      random: () => 0,
    });

    const page = await fetch(connector, undefined, 20);

    expect(page.records).toHaveLength(19);
    expect(page.quarantined).toEqual([
      expect.objectContaining({
        reason: "SCHEMA_DRIFT",
        sourceKey: "austin.sign_banner_permits",
        rawHash: expect.stringMatching(/^sha256:/),
        rawEnvelope: drifted[0],
      }),
    ]);
  });

  it("keeps validated optional business fields and rejects malformed optional values", async () => {
    const valid = {
      permit_id: "13710077",
      permit_number: "2026-066206 SB",
      permit_in_date: "2026-05-26T12:29:35",
      permit_status: "Internet Pending",
      permit_work_type: "Awning",
      zip_code: "78744",
      permit_location_name: "5001 NUCKOLS CROSSING ROAD",
      latitude: "30.19538687",
      longitude: "-97.73695084",
    };
    const connector = createAustinSignPermitsConnector({
      http: createFakeHttp([
        {
          status: 200,
          body: [valid, { ...valid, permit_id: "bad", latitude: "north" }],
        },
      ]),
      observedAt: "2026-08-31T03:29:44.000Z",
      sleep: noSleep,
      random: () => 0,
    });

    const page = await fetch(connector, undefined, 2);

    expect(page.records).toHaveLength(1);
    expect(page.records[0]?.data).toMatchObject({
      addressLine1: "5001 NUCKOLS CROSSING ROAD",
      latitude: "30.19538687",
      longitude: "-97.73695084",
    });
    expect(page.quarantined).toHaveLength(1);
  });

  it.each([
    { permitNumber: { nested: true } },
    { permitNumber: ["wrong"] },
    { permitNumber: 12345 },
    { inDate: "not-a-date" },
    { inDate: "2026-02-30" },
    { zip: "not-a-zip" },
  ])("quarantines wrong field types and formats: %j", async (override) => {
    const fixture = await readFixture("austin-sign-permits.samples.json");
    const first = fixture[0]!;
    const connector = createAustinSignPermitsConnector({
      http: createFakeHttp([
        {
          status: 200,
          body: [
            {
              ...first,
              observed: {
                ...(first.observed as Record<string, unknown>),
                ...override,
              },
            },
          ],
        },
      ]),
      observedAt: "2026-08-31T03:29:44.000Z",
      sleep: noSleep,
      random: () => 0,
    });

    const page = await fetch(connector, undefined, 1);

    expect(page.records).toHaveLength(0);
    expect(page.quarantined).toHaveLength(1);
  });

  it.each(["texas.tabc.pending_original_applications", "google.places"])(
    "makes zero HTTP requests for disabled source %s",
    async (sourceKey) => {
      const http = createFakeHttp([]);
      const registry = createSourceConnectorRegistry({
        http,
        observedAt: "2026-08-31T03:29:44.000Z",
        sleep: noSleep,
        random: () => 0,
      });

      expect(() => registry.requireEnabled(sourceKey)).toThrow(
        "SOURCE_DISABLED",
      );
      expect(http.calls).toHaveLength(0);
    },
  );
});

async function fetch(
  connector: SourceConnector,
  cursor: string | undefined,
  limit: number,
) {
  return connector.fetchPage({
    cursor,
    limit,
    signal: new AbortController().signal,
  });
}

async function readFixture(name: string): Promise<Record<string, unknown>[]> {
  return JSON.parse(
    await readFile(new URL(name, evidenceRoot), "utf8"),
  ) as Record<string, unknown>[];
}

function hasCompleteProvenance(record: SourceRecord): boolean {
  return Boolean(
    record.sourceKey &&
      record.sourceRecordId &&
      record.sourceUrl &&
      record.observedAt &&
      record.rawHash &&
      record.licenseDecision,
  );
}

function hasOnlyApprovedBusinessFields(record: SourceRecord): boolean {
  const forbidden = new Set([
    "applicant",
    "applicantName",
    "contractor",
    "contractorName",
    "email",
    "phone",
    "owner",
    "ownerName",
  ]);
  return Object.keys(record.data).every((field) => !forbidden.has(field));
}

function createFakeHttp(
  responses: { status: number; body: unknown }[],
): HttpClient & {
  calls: string[];
} {
  const calls: string[] = [];
  const request = vi.fn(async (url: string) => {
    calls.push(url);
    const response = responses.shift();
    if (!response) {
      throw new Error("UNEXPECTED_HTTP_CALL");
    }
    return { ...response, headers: { etag: '"fixture-v1"' } };
  });
  return { calls, request };
}

async function noSleep(): Promise<void> {}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(",")}]`;
  }
  if (typeof value === "object" && value !== null) {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}
