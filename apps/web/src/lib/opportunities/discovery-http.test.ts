import { describe, expect, it, vi } from "vitest";
import { handleDiscoveryList } from "./discovery-http";
import type { OpportunityQueryPort } from "./query-service";
import type { OpportunityRecord } from "./read-model";
const port: OpportunityQueryPort = {
  findActiveMembership: async () => null,
  listOpportunities: async () => [],
  listEvidence: async () => [],
  listSourceHealth: async () => [],
};
describe("member discovery HTTP", () => {
  const memberPort: OpportunityQueryPort = {
    ...port,
    findActiveMembership: async () => ({ organization_id: 7, organization_name: "QA Signs", organization_slug: "qa", user_id: "actor", role: "owner", status: "active" }),
    loadWorkspace: async () => ({ organization: { organization_id: 7, organization_name: "QA Signs", organization_slug: "qa", user_id: "actor", role: "owner", status: "active" }, opportunities: [], evidence: [], sourceHealth: [], nextCursor: null }),
    loadDiscoveryEvidence: async () => [],
  };
  const archiveRecord: OpportunityRecord = {
    id: "discovery:9", organizationId: "7", businessName: "QA Cedar Cafe", address: "11 Example St, Austin, TX 78701", signal: "Tenant improvement", signalDate: "2026-12-01T00:00:00Z", distance: null, score: null, bucket: "UNSCORED", scorePolicyVersion: null, scoreBreakdown: null, sourceCount: 1, assigneeUserId: null, nextAction: "Verify public-source candidate", nextActionDueAt: null, stage: "REVIEW", version: 1, latitude: null, longitude: null, evidence: [],
  };
  it("reads the archive only after verified membership and merges its independent record namespace", async () => {
    const readArchive = vi.fn(async () => ({ items: [archiveRecord], state: "ARCHIVED" as const }));
    const response = await handleDiscoveryList({ verifiedActorUserId: async () => "actor", queryPort: memberPort, readArchive, now: () => new Date("2026-12-05T08:00:00Z") });
    expect(response.status).toBe(200);
    expect(readArchive).toHaveBeenCalledWith("7", "2026-12-05T08:00:00.000Z");
    expect(await response.json()).toMatchObject({ items: [{ id: "discovery:9" }], archiveState: "ARCHIVED" });
  });
  it("does not turn archive failure into a successful empty lookup", async () => {
    const response = await handleDiscoveryList({ verifiedActorUserId: async () => "actor", queryPort: memberPort, readArchive: async () => { throw new Error("PRIVATE_CONTACT_PAYLOAD"); } });
    const body = await response.json();
    expect(body).toMatchObject({ state: "SOURCE_DEGRADED", archiveState: "UNAVAILABLE" });
    expect(JSON.stringify(body)).not.toContain("PRIVATE_CONTACT_PAYLOAD");
  });
  it("rejects cross-organization archive projections", async () => {
    const response = await handleDiscoveryList({ verifiedActorUserId: async () => "actor", queryPort: memberPort, readArchive: async () => ({ items: [{ ...archiveRecord, organizationId: "8" }], state: "ARCHIVED" as const }) });
    expect(response.status).toBe(502);
  });
  it("never calls archive reads for unauthenticated or inactive users", async () => {
    const readArchive = vi.fn();
    await handleDiscoveryList({ verifiedActorUserId: async () => null, queryPort: port, readArchive });
    await handleDiscoveryList({ verifiedActorUserId: async () => "actor", queryPort: port, readArchive });
    expect(readArchive).not.toHaveBeenCalled();
  });
  it("denies unauthenticated reads before accessing the tenant", async () => {
    const findActiveMembership = vi.fn();
    const response = await handleDiscoveryList({
      verifiedActorUserId: async () => null,
      queryPort: { ...port, findActiveMembership },
      traceId: () => "trace",
    });
    expect(response.status).toBe(401);
    expect(findActiveMembership).not.toHaveBeenCalled();
  });
  it("denies actors without active membership instead of returning a public fallback", async () => {
    const response = await handleDiscoveryList({
      verifiedActorUserId: async () => "actor",
      queryPort: port,
      traceId: () => "trace",
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      code: "OPPORTUNITY_ACCESS_DENIED",
    });
  });
  it("never exposes provider errors or payloads", async () => {
    const response = await handleDiscoveryList({
      verifiedActorUserId: async () => {
        throw new Error("PRIVATE_SECRET");
      },
      queryPort: port,
      traceId: () => "trace",
    });
    expect(response.status).toBe(502);
    expect(JSON.stringify(await response.json())).not.toContain(
      "PRIVATE_SECRET",
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  describe("archive-only member view", () => {
    const archivePort: OpportunityQueryPort = {
      ...memberPort,
      loadWorkspace: vi.fn(async () => {
        throw new Error("WORKSPACE_SHOULD_NOT_LOAD");
      }),
      loadDiscoveryEvidence: vi.fn(async () => {
        throw new Error("EVIDENCE_SHOULD_NOT_LOAD");
      }),
    };

    it("returns only database archive records and never loads the legacy catalog", async () => {
      vi.clearAllMocks();
      const readArchive = vi.fn(async () => ({
        items: [archiveRecord],
        state: "ARCHIVED" as const,
      }));
      const response = await handleDiscoveryList({
        verifiedActorUserId: async () => "actor",
        queryPort: archivePort,
        readArchive,
        archiveOnly: true,
        now: () => new Date("2026-12-06T01:00:00Z"),
      });
      expect(response.status).toBe(200);
      expect(readArchive).toHaveBeenCalledWith(
        "7",
        "2026-12-06T01:00:00.000Z",
      );
      expect(archivePort.loadWorkspace).not.toHaveBeenCalled();
      expect(archivePort.loadDiscoveryEvidence).not.toHaveBeenCalled();
      expect(await response.json()).toMatchObject({
        state: "READY",
        archiveState: "ARCHIVED",
        items: [{ id: "discovery:9" }],
        sourceHealth: [],
      });
    });

    it("reports archive unavailability without surfacing provider payloads", async () => {
      const response = await handleDiscoveryList({
        verifiedActorUserId: async () => "actor",
        queryPort: archivePort,
        readArchive: async () => {
          throw new Error("PRIVATE_ARCHIVE_PAYLOAD");
        },
        archiveOnly: true,
      });
      const body = await response.json();
      expect(body).toMatchObject({
        state: "SOURCE_DEGRADED",
        archiveState: "UNAVAILABLE",
      });
      expect(JSON.stringify(body)).not.toContain("PRIVATE_ARCHIVE_PAYLOAD");
    });

    it("denies archive reads without an active membership", async () => {
      const readArchive = vi.fn();
      const response = await handleDiscoveryList({
        verifiedActorUserId: async () => "actor",
        queryPort: port,
        readArchive,
        archiveOnly: true,
      });
      expect(response.status).toBe(403);
      expect(readArchive).not.toHaveBeenCalled();
    });
  });
});
