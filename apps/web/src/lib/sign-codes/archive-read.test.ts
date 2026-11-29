import { describe, expect, it, vi } from "vitest";
import {
  ARCHIVE_SCHEMA_UNAVAILABLE,
  readArchivedLocalSignCodes,
  type ArchiveReadDependencies,
} from "./archive-read";

const org = "12";
const row = { organization_id: org };
const workspace = {
  project: { ...row, id: 11 },
  sites: [
    { ...row, id: 13, city: "Fontana", region: "CA", country_code: "US" },
  ],
  signs: [{ ...row, id: 31, placements: [] }],
  contacts: [],
  surveyors: [],
  maps: [],
  opportunity_links: [],
  stage_events: [],
};
const payload = {
  stateCode: "CA",
  stateName: "California",
  jurisdictionText: "Fontana, CA",
  status: "MUNICIPAL_REFERENCE",
  reviewedAt: "2026-11-22",
  sources: [],
  guidance: [],
  maxArea: "Rule",
  permit: "Rule",
  height: "Rule",
  scope: "MUNICIPAL_CONDITIONAL",
  limitations: [],
  summary: {
    applicability: "Commercial wall signs",
    maxArea: { value: "1 sq ft / frontage ft", condition: "conditional" },
    permit: { value: "$105 + $71", condition: "extra fees" },
    height: { value: "At/below eave line", condition: "letter-height" },
  },
};
const envelope = {
  payload,
  sourceSha256: null,
  payloadSha256: "b",
  reviewedAt: "2026-11-22T00:00:00Z",
  nextReviewAt: "2026-12-22T00:00:00Z",
  publishedAt: "2026-11-22T00:00:00Z",
  snapshotId: "1",
};
function dependencies(overrides: Partial<ArchiveReadDependencies> = {}) {
  return {
    verifiedActorUserId: vi.fn(async () => "actor"),
    findActiveMembership: vi.fn(async () => ({
      organizationId: org,
      actorUserId: "actor",
      role: "owner",
    })),
    loadProject: vi.fn(async () => workspace),
    readPublished: vi.fn(async () => envelope),
    ...overrides,
  };
}
const request = (search = "signId=31&signType=Channel+Letters") =>
  new Request(`http://localhost/api/projects/11/local-sign-codes?${search}`);

describe("archived Local Sign Codes", () => {
  it("reads only the published Fontana wall snapshot after project authorization", async () => {
    const deps = dependencies();
    const response = await readArchivedLocalSignCodes(request(), "11", deps);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      availability: "PUBLISHED",
      codes: { summary: { permit: { value: "$105 + $71" } } },
      archive: { sourceSha256: null },
    });
    expect(deps.readPublished).toHaveBeenCalledWith(
      "11",
      "US:CA:FONTANA:COMMERCIAL_WALL",
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("reads the project-level general snapshot without a sign", async () => {
    const deps = dependencies({
      loadProject: async () => ({ ...workspace, signs: [] }),
    });
    const response = await readArchivedLocalSignCodes(request(""), "11", deps);
    expect(response.status).toBe(200);
    expect(deps.readPublished).toHaveBeenCalledWith(
      "11",
      "US:CA:FONTANA:GENERAL",
    );
  });

  it("reads a scoped commercial-wall reference for the Fontana project card", async () => {
    const readPublished = vi.fn(async () => null);
    const deps = dependencies({ readPublished });
    const response = await readArchivedLocalSignCodes(
      request("referenceType=COMMERCIAL_WALL"),
      "11",
      deps,
    );
    expect(readPublished).toHaveBeenCalledWith(
      "11",
      "US:CA:FONTANA:COMMERCIAL_WALL",
    );
    expect(await response.json()).toMatchObject({
      availability: "CURATED_REFERENCE_FALLBACK",
      codes: {
        summary: {
          applicability: "Commercial wall signs · Confirm zone / sign program",
          maxArea: { value: "1 sq ft / frontage ft" },
          permit: { value: "$105 + $71" },
          height: { value: "At/below eave line" },
        },
      },
    });
  });

  it("does not apply the wall reference without a sign or outside Fontana", async () => {
    const emptyRead = vi.fn(async () => null);
    await readArchivedLocalSignCodes(
      request("referenceType=COMMERCIAL_WALL"),
      "11",
      dependencies({
        loadProject: async () => ({ ...workspace, signs: [] }),
        readPublished: emptyRead,
      }),
    );
    expect(emptyRead).toHaveBeenCalledWith("11", "US:CA:FONTANA:GENERAL");

    const austinRead = vi.fn(async () => null);
    await readArchivedLocalSignCodes(
      request("referenceType=COMMERCIAL_WALL"),
      "11",
      dependencies({
        loadProject: async () => ({
          ...workspace,
          sites: [{ ...workspace.sites[0], city: "Austin", region: "TX" }],
        }),
        readPublished: austinRead,
      }),
    );
    expect(austinRead).toHaveBeenCalledWith("11", "US:TX:CITY:AUSTIN:GENERAL");
  });

  it("tries the city archive before a state-only fallback", async () => {
    const readPublished = vi.fn(async (_project: string, key: string) =>
      key === "US:TX:STATE"
        ? {
            ...envelope,
            payload: { ...payload, stateCode: "TX", stateName: "Texas" },
          }
        : null,
    );
    const deps = dependencies({
      loadProject: async () => ({
        ...workspace,
        sites: [{ ...workspace.sites[0], city: "Austin", region: "TX" }],
      }),
      readPublished,
    });
    const result = await readArchivedLocalSignCodes(request(""), "11", deps);
    expect(await result.json()).toMatchObject({
      availability: "STATE_REFERENCE_FALLBACK",
      jurisdictionKey: "US:TX:STATE",
      discoveryKey: "US:TX:CITY:AUSTIN:GENERAL",
      codes: { jurisdictionText: "Austin, TX" },
    });
    expect(readPublished.mock.calls.map(([, key]) => key)).toEqual([
      "US:TX:CITY:AUSTIN:GENERAL",
      "US:TX:STATE",
    ]);
  });

  it("keeps punctuation in a city name from collapsing discovery to state only", async () => {
    const readPublished = vi.fn(async () => null);
    const result = await readArchivedLocalSignCodes(
      request(""),
      "11",
      dependencies({
        loadProject: async () => ({
          ...workspace,
          sites: [{ ...workspace.sites[0], city: "St. Louis", region: "MO" }],
        }),
        readPublished,
      }),
    );
    expect(await result.json()).toMatchObject({
      discoveryKey: "US:MO:CITY:ST_LOUIS:GENERAL",
    });
    expect(readPublished.mock.calls[0]).toEqual([
      "11",
      "US:MO:CITY:ST_LOUIS:GENERAL",
    ]);
  });

  it("does not read archive for another project's sign or without identity", async () => {
    const deps = dependencies();
    expect(
      (await readArchivedLocalSignCodes(request("signId=99"), "11", deps))
        .status,
    ).toBe(404);
    expect(deps.readPublished).not.toHaveBeenCalled();
    const unauthenticated = dependencies({
      verifiedActorUserId: async () => null,
    });
    expect(
      (await readArchivedLocalSignCodes(request(), "11", unauthenticated))
        .status,
    ).toBe(401);
  });

  it("rejects a cross-tenant project projection before archive access", async () => {
    const deps = dependencies({
      loadProject: async () => ({
        ...workspace,
        project: { ...workspace.project, organization_id: "other" },
      }),
    });
    const response = await readArchivedLocalSignCodes(request(), "11", deps);
    expect(response.status).toBe(503);
    expect(deps.readPublished).not.toHaveBeenCalled();
  });

  it("serves a dated vetted Fontana reference and queues discovery on a published-snapshot miss", async () => {
    const deps = dependencies({ readPublished: async () => null });
    const response = await readArchivedLocalSignCodes(request(), "11", deps);
    expect(await response.json()).toMatchObject({
      availability: "CURATED_REFERENCE_FALLBACK",
      discoveryKey: "US:CA:FONTANA:COMMERCIAL_WALL",
      codes: {
        status: "MUNICIPAL_REFERENCE",
        summary: { maxArea: { value: "1 sq ft / frontage ft" } },
      },
    });
  });

  it("does not invent city numeric limits for an uncatalogued city on a miss", async () => {
    const deps = dependencies({
      loadProject: async () => ({
        ...workspace,
        sites: [{ ...workspace.sites[0], city: "Austin", region: "TX" }],
      }),
      readPublished: async () => null,
    });
    const response = await readArchivedLocalSignCodes(request(""), "11", deps);
    expect(await response.json()).toMatchObject({
      availability: "CURATED_REFERENCE_FALLBACK",
      discoveryKey: "US:TX:CITY:AUSTIN:GENERAL",
      codes: {
        scope: "STATE_REFERENCE_ONLY",
        summary: {
          maxArea: { value: "Local review required" },
          permit: { value: "Local review required" },
          height: { value: "Local review required" },
        },
      },
    });
  });

  it("uses dated curated references only when the archive RPC is not installed", async () => {
    const deps = dependencies({
      readPublished: async () => ARCHIVE_SCHEMA_UNAVAILABLE,
    });
    const response = await readArchivedLocalSignCodes(request(), "11", deps);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      availability: "CURATED_REFERENCE_FALLBACK",
      codes: {
        jurisdictionText: "Fontana, CA",
        status: "MUNICIPAL_REFERENCE",
        summary: { maxArea: { value: expect.any(String) } },
      },
    });
  });

  it("does not turn an arbitrary archive failure into a curated value", async () => {
    const response = await readArchivedLocalSignCodes(
      request(),
      "11",
      dependencies({
        readPublished: async () => {
          throw new Error("DB connection lost");
        },
      }),
    );
    expect(response.status).toBe(503);
  });

  it("requires one known sign site before selecting state snapshots", async () => {
    const deps = dependencies({
      loadProject: async () => ({ ...workspace, sites: [] }),
    });
    const response = await readArchivedLocalSignCodes(request(), "11", deps);
    expect(await response.json()).toMatchObject({
      availability: "SIGN_LOCATION_REQUIRED",
      codes: null,
    });
    expect(deps.readPublished).not.toHaveBeenCalled();
  });

  it("returns Fort Worth's curated three fields when its archive is empty", async () => {
    const emptyRead = vi.fn(async () => null);
    const deps = dependencies({
      loadProject: async () => ({
        ...workspace,
        sites: [
          { ...row, id: 13, city: "Fort Worth", region: "TX", country_code: "US" },
        ],
      }),
      readPublished: emptyRead,
    });
    const response = await readArchivedLocalSignCodes(request(), "11", deps);
    expect(response.status).toBe(200);
    expect(emptyRead).toHaveBeenCalledWith("11", "US:TX:CITY:FORT_WORTH:GENERAL");
    expect(await response.json()).toMatchObject({
      availability: "CURATED_REFERENCE_FALLBACK",
      discoveryKey: "US:TX:CITY:FORT_WORTH:GENERAL",
      codes: {
        jurisdictionText: "Fort Worth, TX",
        status: "MUNICIPAL_REFERENCE",
        scope: "MUNICIPAL_CONDITIONAL",
        summary: {
          maxArea: { value: "10% facade; cap 500 sq ft" },
          permit: { value: "$33 + area/height/electrical" },
          height: { value: "Roof: max 4 ft above roof" },
        },
      },
    });
  });
});
