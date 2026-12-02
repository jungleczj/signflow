import { describe, expect, it, vi } from "vitest";
import {
  ARCHIVE_SCHEMA_UNAVAILABLE,
  readArchivedLocalSignCodes,
  type ArchiveReadDependencies,
} from "./archive-read";
import type { LocalSignCodesResult } from "./index";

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
  status: "STATE_REFERENCE",
  reviewedAt: "2026-11-22",
  sources: [],
  guidance: [],
  maxArea: "Rule",
  permit: "Rule",
  height: "Rule",
  summary: {
    applicability: "Official sign requirements for this location",
    maxArea: { value: "No fixed area cap in cited source", condition: "source" },
    permit: { value: "Permit conditions in cited official source", condition: "source" },
    height: { value: "No fixed height cap in cited source", condition: "source" },
  },
  scope: "STATE_REFERENCE_ONLY",
  limitations: [],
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
const liveCodes: LocalSignCodesResult = {
  stateCode: "CA",
  stateName: "California",
  jurisdictionText: "Fontana, CA",
  status: "MUNICIPAL_REFERENCE",
  reviewedAt: "2026-11-30",
  sources: [{ title: "Live official source", url: "https://official.example/sign" }],
  guidance: ["Area: live excerpt", "Permit: live excerpt", "Height: live excerpt"],
  maxArea: "500 sq ft — source",
  permit: "Permit required — source",
  height: "4 ft — source",
  summary: {
    applicability: "Fontana live official-source parse",
    maxArea: { value: "500 sq ft", condition: "source" },
    permit: { value: "Permit required", condition: "source" },
    height: { value: "4 ft", condition: "source" },
  },
  scope: "MUNICIPAL_CONDITIONAL",
  limitations: ["Live parsed; confirm before use."],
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
  it("reads the published city snapshot before any live check", async () => {
    const deps = dependencies({
      readMunicipalSources: vi.fn(() => {
        throw new Error("SHOULD_NOT_RUN");
      }),
    });
    const response = await readArchivedLocalSignCodes(request(), "11", deps);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      availability: "PUBLISHED",
      jurisdictionKey: "US:CA:CITY:FONTANA:GENERAL",
      codes: { summary: { permit: { value: "Permit conditions in cited official source" } } },
      archive: { sourceSha256: null },
    });
    expect(deps.readPublished).toHaveBeenCalledWith(
      "11",
      "US:CA:CITY:FONTANA:GENERAL",
    );
  });

  it("parses live official sources when the city snapshot is missing", async () => {
    const readPublished = vi.fn(async (_project: string, _key: string) => null);
    const readMunicipalSources = vi.fn(async () => [
      "https://official.example/sign",
    ]);
    const liveParse = vi.fn(async () => liveCodes);
    const deps = dependencies({ readPublished, readMunicipalSources, liveParse });
    const response = await readArchivedLocalSignCodes(request(), "11", deps);
    expect(response.status).toBe(200);
    expect(readPublished.mock.calls.map(([, key]) => key)).toEqual([
      "US:CA:CITY:FONTANA:GENERAL",
    ]);
    expect(readMunicipalSources).toHaveBeenCalledWith(
      "11",
      "US:CA:CITY:FONTANA:GENERAL",
    );
    expect(liveParse).toHaveBeenCalledWith("US:CA:CITY:FONTANA:GENERAL", [
      "https://official.example/sign",
    ]);
    expect(await response.json()).toMatchObject({
      availability: "LIVE_CITY_PARSE",
      jurisdictionKey: "US:CA:CITY:FONTANA:GENERAL",
      codes: { summary: { maxArea: { value: "500 sq ft" } } },
    });
  });

  it("falls back to the state snapshot when live parsing finds nothing", async () => {
    const stateEnvelope = {
      ...envelope,
      ruleScope: "STATE",
      primarySourceUrl: "https://dot.ca.gov/signs",
      primarySourceAccessible: true,
      primarySourceHttpStatus: 200,
      primarySourceCheckedAt: "2026-11-30T02:03:30.068Z",
      payload: { ...payload, stateCode: "CA", stateName: "California" },
    };
    const readPublished = vi.fn(async (_project: string, key: string) =>
      key === "US:CA:STATE" ? stateEnvelope : null,
    );
    const deps = dependencies({
      readPublished,
      readMunicipalSources: vi.fn(async () => []),
      liveParse: vi.fn(async () => null),
    });
    const response = await readArchivedLocalSignCodes(request(), "11", deps);
    const body = await response.json();
    expect(body).toMatchObject({
      availability: "STATE_REFERENCE_FALLBACK",
      jurisdictionKey: "US:CA:STATE",
      codes: { jurisdictionText: "Fontana, CA" },
      archive: {
        ruleScope: "STATE",
        primarySourceUrl: "https://dot.ca.gov/signs",
        primarySourceAccessible: true,
        primarySourceHttpStatus: 200,
        primarySourceCheckedAt: "2026-11-30T02:03:30.068Z",
      },
    });
    expect(readPublished.mock.calls.map(([, key]) => key)).toEqual([
      "US:CA:CITY:FONTANA:GENERAL",
      "US:CA:STATE",
    ]);
  });

  it("does not load codes when neither the city nor the state has values", async () => {
    const deps = dependencies({
      readPublished: vi.fn(async () => null),
      readMunicipalSources: vi.fn(async () => []),
      liveParse: vi.fn(async () => null),
    });
    const response = await readArchivedLocalSignCodes(request(), "11", deps);
    expect(await response.json()).toMatchObject({
      codes: null,
      availability: "NO_SIGN_CODE_FOUND",
      jurisdictionKey: "US:CA:CITY:FONTANA:GENERAL",
    });
  });

  it("still parses live sources when the archive RPC is unavailable", async () => {
    const deps = dependencies({
      readPublished: vi.fn(async () => ARCHIVE_SCHEMA_UNAVAILABLE),
      readMunicipalSources: vi.fn(async () => ["https://official.example/sign"]),
      liveParse: vi.fn(async () => liveCodes),
    });
    const response = await readArchivedLocalSignCodes(request(), "11", deps);
    expect(await response.json()).toMatchObject({
      availability: "LIVE_CITY_PARSE",
      codes: { summary: { permit: { value: "Permit required" } } },
    });
  });

  it("keeps punctuation in a city name from collapsing the city key", async () => {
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
        readMunicipalSources: vi.fn(async () => []),
        liveParse: vi.fn(async () => null),
      }),
    );
    expect(await result.json()).toMatchObject({
      codes: null,
      availability: "NO_SIGN_CODE_FOUND",
      jurisdictionKey: "US:MO:CITY:ST_LOUIS:GENERAL",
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

  it("does not turn an arbitrary archive failure into a value", async () => {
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

  it("requires one known sign site before selecting snapshots", async () => {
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
});
