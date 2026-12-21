import { describe, expect, it, vi } from "vitest";

import type { FetchPageInput, SourceRecord } from "@signflow/source-connectors";

import {
  loadPublicOpportunityBatch,
  publicOpportunitySourceKeys,
} from "./public-opportunity-service";

const signalRecord = sourceRecord({
  sourceKey: "austin.sign_banner_permits",
  sourceRecordId: "13710051",
  sourceUrl:
    "https://data.austintexas.gov/resource/8wgz-z8nv.json?permit_id=13710051",
  data: {
    permitNumber: "2026-066184 SB",
    inDate: "2026-05-26T12:09:20",
    status: "Internet Pending",
    workType: "Projecting",
    zip: "78751",
    addressLine1: "5501 N Lamar Blvd",
    description: "Electric Ave Tattoo",
    city: "Austin",
    state: "TX",
    latitude: "30.32316452",
    longitude: "-97.72758391",
  },
});

describe("loadPublicOpportunityBatch", () => {
  it("enforces the event cutoff after normalization rather than trusting the source query lower bound", async () => {
    const base = signPermitRecord({
      sourceRecordId: "base",
      addressLine1: "100 Example St",
      description: "Example Store",
    });
    const old = {
      ...base,
      sourceRecordId: "boundary-old",
      data: { ...base.data, inDate: "2026-08-14T00:00:00Z" },
    };
    const recent = {
      ...base,
      sourceRecordId: "boundary-recent",
      data: { ...base.data, inDate: "2026-09-13T00:00:00Z" },
    };
    const result = await loadPublicOpportunityBatch(
      {
        cursor: null,
        limit: 500,
        completeCandidates: true,
        traceId: "cutoff",
        signal: new AbortController().signal,
      },
      {
        now: () => new Date("2026-09-14T02:00:00Z"),
        fetchPage: async (source) => ({
          records: source === "austin.sign_banner_permits" ? [old, recent] : [],
          quarantined: [],
        }),
      },
    );
    expect(
      result.items.flatMap((item) => item.evidence.map((e) => e.recordId)),
    ).toEqual(["boundary-recent"]);
  });
  it("retains all qualified candidates across a raw collection page when explicitly collecting a catalog", async () => {
    const records = Array.from({ length: 60 }, (_, index) =>
      signPermitRecord({
        sourceRecordId: `catalog-${index}`,
        addressLine1: `${1000 + index} Congress Ave`,
        description: `Business ${index}`,
      }),
    );
    const result = await loadPublicOpportunityBatch(
      {
        cursor: null,
        limit: 50,
        completeCandidates: true,
        traceId: "catalog",
        signal: new AbortController().signal,
      },
      {
        now: () => new Date("2026-09-14T02:00:00Z"),
        fetchPage: async (sourceKey) => ({
          records: sourceKey === "austin.sign_banner_permits" ? records : [],
          quarantined: [],
        }),
      },
    );
    expect(result.items).toHaveLength(60);
  });
  it("reads all four public sources and returns real provenance without a tenant", async () => {
    const fetchPage = vi.fn(async (sourceKey: string) => ({
      records: sourceKey === signalRecord.sourceKey ? [signalRecord] : [],
      quarantined: [],
    }));

    const result = await loadPublicOpportunityBatch(
      {
        cursor: null,
        limit: 500,
        traceId: "public-trace",
        signal: new AbortController().signal,
      },
      {
        now: () => new Date("2026-09-14T02:00:00.000Z"),
        fetchPage,
      },
    );

    expect(new Set(fetchPage.mock.calls.map(([key]) => key))).toEqual(
      new Set(publicOpportunitySourceKeys),
    );
    expect(result).toMatchObject({
      sourceCount: 4,
      completedSources: 4,
      degradedSources: [],
      quarantined: 0,
      nextCursor: null,
    });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      organizationId: "public",
      address: "5501 N Lamar Blvd, Austin, TX 78751",
      signal: "Sign permit",
      score: 0,
      bucket: "ARCHIVE",
      latitude: 30.32316452,
      longitude: -97.72758391,
      sourceCount: 1,
    });
    expect(result.items[0]?.id).toMatch(/^public-site:[a-f0-9]+$/);
    expect(result.items[0]?.evidence[0]).toMatchObject({
      recordId: "13710051",
      sourceKey: "austin.sign_banner_permits",
      publishedAt: "2026-05-26T12:09:20.000Z",
      applicationDecision: "Pending review",
      recordStatus: "Internet Pending",
      permitNumber: "2026-066184 SB",
      apiUrl: signalRecord.sourceUrl,
      license: "PUBLIC_DOMAIN",
    });
    expect(result.items[0]?.evidence[0]?.url).toContain(
      "8wgz-z8nv/data_preview?q=13710051",
    );
  });

  it("preserves all four qualified sources while keeping stable project and business intent boundaries", async () => {
    const construction = sourceRecord({
      sourceKey: "austin.construction_permits.commercial",
      sourceRecordId: "construction-1",
      sourceUrl:
        "https://data.austintexas.gov/resource/3syk-w9eu.json?project_id=construction-1",
      data: {
        masterPermitNumber: "MASTER-ELECTRIC-AVE",
        permitNumber: "BP-1",
        issueDate: "2026-08-18T12:00:00.000Z",
        permitClass: "Commercial",
        workClass: "Tenant Finish Out",
        description: "Retail tenant improvement for Electric Ave Tattoo",
        addressLine1: "5501 N Lamar Blvd",
        city: "Austin",
        state: "TX",
        zip: "78751",
      },
    });
    const occupancy = sourceRecord({
      sourceKey: "austin.certificates_of_occupancy",
      sourceRecordId: "co-1",
      sourceUrl:
        "https://data.austintexas.gov/resource/f9mz-m6dy.json?project_id=co-1",
      data: {
        masterPermitNumber: "MASTER-ELECTRIC-AVE",
        permitNumber: "CO-1",
        issueDate: "2026-08-30T12:00:00.000Z",
        permitClass: "Commercial",
        workClass: "Certificate of Occupancy",
        description: "Electric Ave Tattoo",
        addressLine1: "5501 N Lamar Blvd",
        city: "Austin",
        state: "TX",
        zip: "78751",
      },
    });
    const unrelated = sourceRecord({
      sourceKey: "austin.construction_permits.commercial",
      sourceRecordId: "construction-2",
      sourceUrl:
        "https://data.austintexas.gov/resource/3syk-w9eu.json?project_id=construction-2",
      data: {
        permitNumber: "BP-2",
        issueDate: "2026-08-20T12:00:00.000Z",
        permitClass: "Commercial",
        workClass: "Plumbing",
        description: "Replace water heater",
        addressLine1: "900 Utility Rd",
        city: "Austin",
        state: "TX",
        zip: "78701",
      },
    });
    const salesTax = sourceRecord({
      sourceKey: "texas.sales_tax_locations.austin",
      sourceRecordId: "tax-1:1",
      sourceUrl:
        "https://data.texas.gov/resource/3kx8-uryv.json?tp_number=tax-1&loc_number=1",
      data: {
        name: "Electric Ave Tattoo",
        firstSaleDate: "2026-08-10",
        addressNumber: "5501",
        addressText: "N Lamar Blvd",
        city: "Austin",
        state: "TX",
        zip: "78751",
        naics: "812199",
      },
    });

    const recordsBySource = new Map<string, readonly SourceRecord[]>([
      [signalRecord.sourceKey, [signalRecord]],
      [construction.sourceKey, [construction, unrelated]],
      [occupancy.sourceKey, [occupancy]],
      [salesTax.sourceKey, [salesTax]],
    ]);
    const result = await loadPublicOpportunityBatch(
      {
        cursor: null,
        limit: 500,
        traceId: "qualification-trace",
        signal: new AbortController().signal,
      },
      {
        now: () => new Date("2026-09-14T02:00:00.000Z"),
        fetchPage: async (sourceKey) => ({
          records: recordsBySource.get(sourceKey) ?? [],
          quarantined: [],
        }),
      },
    );

    expect(result).toMatchObject({
      rawRecords: 5,
      qualifiedRecords: 4,
      filteredRecords: 1,
    });
    expect(result.items).toHaveLength(2);
    const evidenceGroups = result.items
      .map(({ evidence }) => evidence.map(({ recordId }) => recordId).sort())
      .sort((left, right) => left[0]!.localeCompare(right[0]!));
    expect(evidenceGroups).toEqual(
      [
        ["13710051", "tax-1:1"],
        ["co-1", "construction-1"],
      ].sort((left, right) => left[0]!.localeCompare(right[0]!)),
    );
    expect(result.items.every(({ sourceCount }) => sourceCount === 2)).toBe(
      true,
    );
    expect(result.items.flatMap(({ evidence }) => evidence)).toHaveLength(4);
  });

  it("keeps different master permits at 6801 River Place in separate opportunities", async () => {
    const first = constructionRecord({
      sourceRecordId: "river-place-2026-001",
      masterPermitNumber: "2026-001234 MP",
      projectId: "2026-001234 PR",
      addressLine1: "6801 River Place Blvd",
      description: "Restaurant tenant finish out for River Place Cafe",
    });
    const second = constructionRecord({
      sourceRecordId: "river-place-2026-002",
      masterPermitNumber: "2026-005678 MP",
      projectId: "2026-005678 PR",
      addressLine1: "6801 River Place Blvd",
      description: "Retail remodel for River Place Market",
    });

    const result = await loadRecords([first, second], "river-place-trace");

    expect(result.items).toHaveLength(2);
    expect(
      result.items.map((item) => item.evidence.map(({ recordId }) => recordId)),
    ).toEqual([["river-place-2026-001"], ["river-place-2026-002"]]);
    expect(new Set(result.items.map(({ id }) => id))).toHaveProperty("size", 2);
  });

  it("keeps the same master permit at different sites in separate opportunities", async () => {
    const first = constructionRecord({
      sourceRecordId: "same-master-site-one",
      masterPermitNumber: "2026-SAME-MP",
      addressLine1: "101 First St",
      description: "Tenant finish out for First Site",
    });
    const second = constructionRecord({
      sourceRecordId: "same-master-site-two",
      masterPermitNumber: "2026-SAME-MP",
      addressLine1: "202 Second St",
      description: "Tenant finish out for Second Site",
    });

    const result = await loadRecords([first, second], "same-master-trace");

    expect(result.items).toHaveLength(2);
    expect(new Set(result.items.map(({ id }) => id))).toHaveProperty("size", 2);
  });

  it("does not merge the 1201 W 38th boiler-room project into the ASC Women's Ambulance sign", async () => {
    const sign = signPermitRecord({
      sourceRecordId: "asc-sign",
      addressLine1: "1201 W 38th St",
      description: "ASC Women's Ambulance",
    });
    const boilerRoom = constructionRecord({
      sourceRecordId: "boiler-room",
      masterPermitNumber: "2026-BOILER-MP",
      projectId: "2026-BOILER-PR",
      addressLine1: "1201 W 38th St",
      description: "Commercial remodel of existing boiler room",
    });

    const result = await loadRecords([sign, boilerRoom], "w-38th-trace");

    expect(result.items).toHaveLength(2);
    expect(
      result.items.some(
        ({ evidence }) =>
          evidence.some(({ recordId }) => recordId === "asc-sign") &&
          evidence.some(({ recordId }) => recordId === "boiler-room"),
      ),
    ).toBe(false);
  });

  it("does not mix the 400 Lavaca sign with an unrelated mechanical subproject", async () => {
    const sign = signPermitRecord({
      sourceRecordId: "lavaca-sign",
      addressLine1: "400 Lavaca St",
      description: "Lavaca Street Bar",
    });
    const mechanicalChild = constructionRecord({
      sourceRecordId: "lavaca-mechanical-child",
      masterPermitNumber: "2026-LAVACA-MECH-MP",
      projectId: "2026-LAVACA-MECH-PR",
      addressLine1: "400 Lavaca St",
      description: "Restaurant remodel for Lavaca Street Bar",
    });

    const result = await loadRecords([sign, mechanicalChild], "lavaca-trace");

    expect(result.items).toHaveLength(2);
    expect(result.items.every(({ evidence }) => evidence.length === 1)).toBe(
      true,
    );
  });

  it("groups derived records under one stable master-permit intent while retaining every evidence item", async () => {
    const parent = constructionRecord({
      sourceRecordId: "master-parent",
      masterPermitNumber: "2026-SHARED-MP",
      projectId: "2026-PARENT-PR",
      addressLine1: "700 Congress Ave",
      description: "Restaurant tenant finish out for Congress Cafe",
    });
    const derived = constructionRecord({
      sourceRecordId: "master-derived",
      masterPermitNumber: "2026-SHARED-MP",
      projectId: "2026-DERIVED-PR",
      addressLine1: "700 Congress Ave",
      description: "Restaurant remodel for Congress Cafe",
    });

    const first = await loadRecords([parent], "master-page-one");
    const second = await loadRecords([derived], "master-page-two");
    const together = await loadRecords(
      [parent, derived],
      "master-together-trace",
    );

    expect(first.items[0]?.id).toBe(second.items[0]?.id);
    expect(together.items).toHaveLength(1);
    expect(together.items[0]?.evidence.map(({ recordId }) => recordId)).toEqual(
      ["master-parent", "master-derived"],
    );
    expect(together.items[0]?.score).toBe(first.items[0]?.score);
    expect(together.items[0]?.scoreBreakdown?.intent).toBe(
      first.items[0]?.scoreBreakdown?.intent,
    );
    expect(together.items[0]?.scoreBreakdown?.corroboration).toBe(2);
  });

  it("falls back to project id when master is absent and attaches CO only to the matching primary project", async () => {
    const matchingProject = constructionRecord({
      sourceRecordId: "project-primary",
      projectId: "2026-SHARED-PROJECT",
      addressLine1: "800 Congress Ave",
      description: "Tenant finish out for Project Cafe",
    });
    const differentProject = constructionRecord({
      sourceRecordId: "project-other",
      projectId: "2026-OTHER-PROJECT",
      addressLine1: "800 Congress Ave",
      description: "Retail remodel for Other Tenant",
    });
    const matchingDerivedProject = constructionRecord({
      sourceRecordId: "project-derived",
      projectId: "2026-SHARED-PROJECT",
      addressLine1: "800 Congress Ave",
      description: "Restaurant remodel for Project Cafe",
    });
    const matchingOccupancy = sourceRecord({
      sourceKey: "austin.certificates_of_occupancy",
      sourceRecordId: "project-co",
      sourceUrl:
        "https://data.austintexas.gov/resource/f9mz-m6dy.json?project_id=project-co",
      data: {
        projectId: "2026-SHARED-PROJECT",
        permitNumber: "CO-PROJECT",
        issueDate: "2026-08-30T12:00:00.000Z",
        permitClass: "Commercial",
        workClass: "Certificate of Occupancy",
        addressLine1: "800 Congress Ave",
        city: "Austin",
        state: "TX",
        zip: "78701",
      },
    });

    const firstPage = await loadRecords(
      [matchingProject],
      "project-fallback-page-one",
    );
    const secondPage = await loadRecords(
      [matchingDerivedProject],
      "project-fallback-page-two",
    );
    const result = await loadRecords(
      [
        matchingProject,
        matchingDerivedProject,
        differentProject,
        matchingOccupancy,
      ],
      "project-fallback-trace",
    );

    expect(firstPage.items[0]?.id).toBe(secondPage.items[0]?.id);
    expect(result.items).toHaveLength(2);
    const matching = result.items.find(({ evidence }) =>
      evidence.some(({ recordId }) => recordId === "project-primary"),
    );
    expect(matching?.evidence.map(({ recordId }) => recordId)).toEqual([
      "project-primary",
      "project-derived",
      "project-co",
    ]);
    expect(result.qualifiedRecords).toBe(4);
  });

  it("does not count a mirrored source row as a second evidence item or corroborating source", async () => {
    const construction = constructionRecord({
      sourceRecordId: "13774130",
      projectId: "13774130",
      addressLine1: "2159 S Lamar Blvd",
      description: "Commercial tenant finish out",
    });
    const mirroredOccupancy = sourceRecord({
      sourceKey: "austin.certificates_of_occupancy",
      sourceRecordId: "13774130",
      sourceUrl:
        "https://data.austintexas.gov/resource/f9mz-m6dy.json?project_id=13774130",
      data: construction.data,
    });

    const single = await loadRecords([construction], "single-evidence-trace");
    const mirrored = await loadRecords(
      [construction, mirroredOccupancy],
      "mirrored-evidence-trace",
    );

    expect(mirrored.items).toHaveLength(1);
    expect(mirrored.items[0]?.evidence).toHaveLength(1);
    expect(mirrored.items[0]?.sourceCount).toBe(1);
    expect(mirrored.items[0]?.scoreBreakdown?.corroboration).toBe(
      single.items[0]?.scoreBreakdown?.corroboration,
    );
    expect(mirrored.items[0]?.score).toBe(single.items[0]?.score);
  });

  it("merges sign and tax records only when the same site has the same strong business identity", async () => {
    const sign = signPermitRecord({
      sourceRecordId: "identity-sign",
      addressLine1: "901 Congress Ave",
      description: "Identity Coffee LLC",
    });
    const tax = sourceRecord({
      sourceKey: "texas.sales_tax_locations.austin",
      sourceRecordId: "identity-tax:1",
      sourceUrl:
        "https://data.texas.gov/resource/3kx8-uryv.json?tp_number=identity-tax&loc_number=1",
      data: {
        name: "Identity Coffee",
        firstSaleDate: "2026-08-10",
        addressNumber: "901",
        addressText: "Congress Ave",
        city: "Austin",
        state: "TX",
        zip: "78701",
        naics: "722515",
      },
    });

    const result = await loadRecords([sign, tax], "business-identity-trace");

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.sourceCount).toBe(2);
    expect(result.items[0]?.evidence.map(({ recordId }) => recordId)).toEqual([
      "identity-sign",
      "identity-tax:1",
    ]);
  });

  it("does not let an unrelated tax registration create a standalone opportunity", async () => {
    const sign = signPermitRecord({
      sourceRecordId: "different-sign",
      addressLine1: "902 Congress Ave",
      description: "Alpha Coffee",
    });
    const tax = sourceRecord({
      sourceKey: "texas.sales_tax_locations.austin",
      sourceRecordId: "different-tax:1",
      sourceUrl:
        "https://data.texas.gov/resource/3kx8-uryv.json?tp_number=different-tax&loc_number=1",
      data: {
        name: "Beta Market",
        firstSaleDate: "2026-08-10",
        addressNumber: "902",
        addressText: "Congress Ave",
        city: "Austin",
        state: "TX",
        zip: "78701",
        naics: "445110",
      },
    });

    const result = await loadRecords([sign, tax], "different-business-trace");

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.evidence.map(({ recordId }) => recordId)).toEqual([
      "different-sign",
    ]);
    expect(result.filteredRecords).toBe(1);
  });

  it("keeps sales-tax locations as corroboration instead of standalone queue items", async () => {
    const suite100 = salesTaxRecord({
      sourceRecordId: "suite-tax:100",
      name: "Suite Coffee",
      unit: "100",
    });
    const suite200 = salesTaxRecord({
      sourceRecordId: "suite-tax:200",
      name: "Suite Coffee",
      unit: "200",
    });

    const result = await loadRecords(
      [suite100, suite200],
      "suite-boundary-trace",
    );

    expect(result.items).toEqual([]);
    expect(result.filteredRecords).toBe(2);
  });

  it("starts from a bounded 30-day discovery window instead of scanning 180 days", async () => {
    const fetchPage = vi.fn(
      async (_sourceKey: string, _input: FetchPageInput) => ({
        records: [],
        quarantined: [],
      }),
    );
    await loadPublicOpportunityBatch(
      {
        cursor: null,
        limit: 50,
        traceId: "window-trace",
        signal: new AbortController().signal,
      },
      {
        now: () => new Date("2026-09-14T02:00:00.000Z"),
        fetchPage,
      },
    );

    expect(fetchPage.mock.calls[0]?.[1]).toMatchObject({
      direction: "desc",
      since: "2026-08-15T02:00:00.000Z",
    });
    expect(fetchPage.mock.calls[0]?.[1].cursor).toBeUndefined();
  });

  it("returns at most the requested ranked shortlist", async () => {
    const records = Array.from({ length: 60 }, (_, index) =>
      signPermitRecord({
        sourceRecordId: `ranked-${index}`,
        addressLine1: `${1000 + index} Congress Ave`,
        description: `Business ${index}`,
      }),
    );
    const result = await loadPublicOpportunityBatch(
      {
        cursor: null,
        limit: 50,
        traceId: "ranked-shortlist",
        signal: new AbortController().signal,
      },
      {
        now: () => new Date("2026-09-14T02:00:00.000Z"),
        fetchPage: async (sourceKey) => ({
          records: sourceKey === "austin.sign_banner_permits" ? records : [],
          quarantined: [],
        }),
      },
    );

    expect(result.items).toHaveLength(50);
    expect(
      result.items.every(
        (item, index) =>
          index === 0 ||
          (result.items[index - 1]?.score ?? -1) >= (item.score ?? -1),
      ),
    ).toBe(true);
  });

  it("does not merge project records when the site is missing even if the master permit matches", async () => {
    const first = constructionRecord({
      sourceRecordId: "missing-site-one",
      masterPermitNumber: "2026-NO-SITE-MP",
      addressLine1: "",
      description: "Restaurant tenant finish out for Unknown Site One",
    });
    const second = constructionRecord({
      sourceRecordId: "missing-site-two",
      masterPermitNumber: "2026-NO-SITE-MP",
      addressLine1: "",
      description: "Restaurant tenant finish out for Unknown Site Two",
    });

    const result = await loadRecords([first, second], "missing-site-trace");

    expect(result.items).toHaveLength(2);
    expect(result.items.every(({ evidence }) => evidence.length === 1)).toBe(
      true,
    );
  });

  it("does not treat a generic sign-work description as a strong business identity", async () => {
    const first = signPermitRecord({
      sourceRecordId: "generic-sign-one",
      addressLine1: "1001 Congress Ave",
      description: "Install wall sign",
    });
    const second = signPermitRecord({
      sourceRecordId: "generic-sign-two",
      addressLine1: "1001 Congress Ave",
      description: "Install wall sign",
    });

    const result = await loadRecords([first, second], "generic-sign-trace");

    expect(result.items).toHaveLength(2);
    expect(result.items.every(({ evidence }) => evidence.length === 1)).toBe(
      true,
    );
  });

  it("falls back to source record identity for construction records without a project relation", async () => {
    const first = constructionRecord({
      sourceRecordId: "no-project-one",
      addressLine1: "1100 Congress Ave",
      description: "Restaurant tenant finish out for First Tenant",
    });
    const second = constructionRecord({
      sourceRecordId: "no-project-two",
      addressLine1: "1100 Congress Ave",
      description: "Retail remodel for Second Tenant",
    });

    const result = await loadRecords([first, second], "no-project-trace");

    expect(result.items).toHaveLength(2);
    expect(result.items.every(({ evidence }) => evidence.length === 1)).toBe(
      true,
    );
  });

  it("does not publish a certificate of occupancy as a standalone opportunity", async () => {
    const occupancy = sourceRecord({
      sourceKey: "austin.certificates_of_occupancy",
      sourceRecordId: "co-only",
      sourceUrl:
        "https://data.austintexas.gov/resource/f9mz-m6dy.json?project_id=co-only",
      data: {
        permitNumber: "CO-ONLY",
        issueDate: "2026-09-01T12:00:00.000Z",
        permitClass: "Commercial",
        workClass: "Certificate of Occupancy",
        addressLine1: "100 Main St",
        city: "Austin",
        state: "TX",
        zip: "78701",
      },
    });
    const result = await loadPublicOpportunityBatch(
      {
        cursor: null,
        limit: 500,
        traceId: "co-only-trace",
        signal: new AbortController().signal,
      },
      {
        now: () => new Date("2026-09-14T02:00:00.000Z"),
        fetchPage: async (sourceKey) => ({
          records: sourceKey === occupancy.sourceKey ? [occupancy] : [],
          quarantined: [],
        }),
      },
    );

    expect(result.items).toEqual([]);
    expect(result).toMatchObject({
      rawRecords: 1,
      qualifiedRecords: 0,
      filteredRecords: 1,
    });
  });

  it("continues only unfinished sources and preserves degraded source state", async () => {
    const firstFetch = vi.fn(async (sourceKey: string) => {
      if (sourceKey === "austin.sign_banner_permits") {
        return {
          records: [signalRecord, { ...signalRecord, sourceRecordId: "2" }],
          quarantined: [],
          nextCursor: "sign-page-2",
        };
      }
      if (sourceKey === "austin.certificates_of_occupancy") {
        throw new Error("SOURCE_RETRY_EXHAUSTED");
      }
      return { records: [], quarantined: [] };
    });
    const first = await loadPublicOpportunityBatch(
      {
        cursor: null,
        limit: 2,
        traceId: "trace-1",
        signal: new AbortController().signal,
      },
      {
        now: () => new Date("2026-09-14T02:00:00.000Z"),
        fetchPage: firstFetch,
      },
    );

    expect(first.nextCursor).toEqual(expect.any(String));
    expect(first.degradedSources).toEqual(["austin.certificates_of_occupancy"]);
    expect(first.completedSources).toBe(2);

    const secondFetch = vi.fn(async () => ({
      records: [],
      quarantined: [],
    }));
    const second = await loadPublicOpportunityBatch(
      {
        cursor: first.nextCursor,
        limit: 2,
        traceId: "trace-2",
        signal: new AbortController().signal,
      },
      {
        now: () => new Date("2026-09-14T02:00:00.000Z"),
        fetchPage: secondFetch,
      },
    );

    expect(secondFetch).toHaveBeenCalledTimes(1);
    expect(secondFetch).toHaveBeenCalledWith(
      "austin.sign_banner_permits",
      expect.objectContaining({ cursor: "sign-page-2", limit: 2 }),
    );
    expect(second.nextCursor).toBeNull();
    expect(second.completedSources).toBe(3);
    expect(second.degradedSources).toEqual([
      "austin.certificates_of_occupancy",
    ]);
  });

  it("rejects malformed cursors and bounded input violations", async () => {
    const dependencies = {
      now: () => new Date("2026-09-14T02:00:00.000Z"),
      fetchPage: vi.fn(),
    };
    await expect(
      loadPublicOpportunityBatch(
        {
          cursor: "not-a-cursor",
          limit: 500,
          traceId: "trace",
          signal: new AbortController().signal,
        },
        dependencies,
      ),
    ).rejects.toThrow("PUBLIC_OPPORTUNITY_CURSOR_INVALID");
    await expect(
      loadPublicOpportunityBatch(
        {
          cursor: null,
          limit: 501,
          traceId: "trace",
          signal: new AbortController().signal,
        },
        dependencies,
      ),
    ).rejects.toThrow("PUBLIC_OPPORTUNITY_LIMIT_INVALID");
  });
});

function sourceRecord(
  input: Pick<
    SourceRecord,
    "sourceKey" | "sourceRecordId" | "sourceUrl" | "data"
  >,
): SourceRecord {
  return Object.freeze({
    ...input,
    observedAt: "2026-09-14T02:00:00.000Z",
    rawHash: `sha256:${"a".repeat(64)}`,
    rawEnvelope: Object.freeze({}),
    responseHeaders: Object.freeze({}),
    licenseDecision: "PUBLIC_DOMAIN",
  });
}

function constructionRecord(input: {
  sourceRecordId: string;
  masterPermitNumber?: string;
  projectId?: string;
  addressLine1: string;
  description: string;
}): SourceRecord {
  return sourceRecord({
    sourceKey: "austin.construction_permits.commercial",
    sourceRecordId: input.sourceRecordId,
    sourceUrl: `https://data.austintexas.gov/resource/3syk-w9eu.json?project_id=${input.sourceRecordId}`,
    data: {
      ...(input.masterPermitNumber
        ? { masterPermitNumber: input.masterPermitNumber }
        : {}),
      ...(input.projectId ? { projectId: input.projectId } : {}),
      permitNumber: input.sourceRecordId,
      issueDate: "2026-08-18T12:00:00.000Z",
      permitClass: "Commercial",
      workClass: "Tenant Finish Out",
      description: input.description,
      addressLine1: input.addressLine1,
      city: "Austin",
      state: "TX",
      zip: "78701",
    },
  });
}

function signPermitRecord(input: {
  sourceRecordId: string;
  addressLine1: string;
  description: string;
}): SourceRecord {
  return sourceRecord({
    sourceKey: "austin.sign_banner_permits",
    sourceRecordId: input.sourceRecordId,
    sourceUrl: `https://data.austintexas.gov/resource/8wgz-z8nv.json?permit_id=${input.sourceRecordId}`,
    data: {
      permitNumber: input.sourceRecordId,
      inDate: "2026-08-18T12:00:00.000Z",
      status: "Active",
      workType: "Wall",
      description: input.description,
      addressLine1: input.addressLine1,
      city: "Austin",
      state: "TX",
      zip: "78701",
    },
  });
}

function salesTaxRecord(input: {
  sourceRecordId: string;
  name: string;
  unit: string;
}): SourceRecord {
  return sourceRecord({
    sourceKey: "texas.sales_tax_locations.austin",
    sourceRecordId: input.sourceRecordId,
    sourceUrl: `https://data.texas.gov/resource/3kx8-uryv.json?record=${input.sourceRecordId}`,
    data: {
      name: input.name,
      firstSaleDate: "2026-08-10",
      addressNumber: "1000",
      addressText: "Congress Ave",
      unit: input.unit,
      city: "Austin",
      state: "TX",
      zip: "78701",
      naics: "722515",
    },
  });
}

async function loadRecords(records: readonly SourceRecord[], traceId: string) {
  const recordsBySource = new Map<string, SourceRecord[]>();
  for (const record of records) {
    const values = recordsBySource.get(record.sourceKey) ?? [];
    values.push(record);
    recordsBySource.set(record.sourceKey, values);
  }
  return loadPublicOpportunityBatch(
    {
      cursor: null,
      limit: 500,
      traceId,
      signal: new AbortController().signal,
    },
    {
      now: () => new Date("2026-09-14T02:00:00.000Z"),
      fetchPage: async (sourceKey) => ({
        records: recordsBySource.get(sourceKey) ?? [],
        quarantined: [],
      }),
    },
  );
}
