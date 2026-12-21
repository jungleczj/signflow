import { describe, expect, it, vi } from "vitest";

import {
  adoptDiscoveryLead,
  DiscoveryAdoptionError,
} from "./discovery-adoption";
import type { OpportunityRecord } from "./read-model";

function archiveRecord(): OpportunityRecord {
  return {
    id: "discovery:2",
    organizationId: "7",
    businessName: "Muse Coffee",
    address: "1212 E 7th St, Austin, TX 78702",
    signal: "Tenant improvement",
    signalDate: "2026-11-10",
    distance: null,
    score: 59,
    bucket: "REVIEW",
    scorePolicyVersion: "phase1-v2",
    scoreBreakdown: null,
    sourceCount: 1,
    assigneeUserId: null,
    nextAction: null,
    nextActionDueAt: null,
    stage: "REVIEW",
    version: 1,
    latitude: null,
    longitude: null,
    evidence: [],
    discovery: {
      readOnly: true,
      leadKey: "US:TX:AUSTIN:PR:13803182",
    },
  } as OpportunityRecord;
}

describe("adoptDiscoveryLead", () => {
  it("preserves the actual confirmed stage on a repeated adoption instead of restarting review", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({
        result: {
          opportunityId: "42",
          businessName: "Fixture Cafe",
          version: 3,
          stage: "CONFIRMED",
          replayed: true,
          projectIntentKey: "project-opportunity:v3:7:actor-a:42",
        },
      }),
    );
    expect(await adoptDiscoveryLead(archiveRecord(), fetcher)).toMatchObject({
      opportunityId: "42",
      stage: "CONFIRMED",
      version: 3,
      replayed: true,
    });
  });
  it("returns the durable opportunity ID from a successful adoption", async () => {
    const fetcher = vi.fn(async () =>
      Response.json(
        {
          result: {
            opportunityId: "42",
            businessName: "Muse Coffee",
            version: 1,
            stage: "NEW",
            replayed: false,
            projectIntentKey: "project-opportunity:v3:7:actor-a:42",
          },
          traceId: "trace-adopt",
        },
        { status: 200 },
      ),
    );

    const result = await adoptDiscoveryLead(archiveRecord(), fetcher);

    expect(result).toEqual({
      opportunityId: "42",
      businessName: "Muse Coffee",
      version: 1,
      stage: "NEW",
      replayed: false,
      projectIntentKey: "project-opportunity:v3:7:actor-a:42",
    });
    expect(fetcher).toHaveBeenCalledWith(
      "/api/opportunities/adopt",
      expect.objectContaining({ method: "POST", credentials: "same-origin" }),
    );
  });

  it("rejects a failed adoption with the server code and trace", async () => {
    const fetcher = vi.fn(async () =>
      Response.json(
        { code: "ORGANIZATION_SUPPRESSION_ACTIVE", traceId: "trace-denied" },
        { status: 409, headers: { "x-trace-id": "trace-denied" } },
      ),
    );

    await expect(
      adoptDiscoveryLead(archiveRecord(), fetcher),
    ).rejects.toBeInstanceOf(DiscoveryAdoptionError);
    await expect(
      adoptDiscoveryLead(archiveRecord(), fetcher),
    ).rejects.toMatchObject({
      code: "ORGANIZATION_SUPPRESSION_ACTIVE",
      traceId: "trace-denied",
      status: 409,
    });
  });

  it("requires a registry lead key", async () => {
    const fetcher = vi.fn();
    const record = { ...archiveRecord() } as Record<string, unknown>;
    delete record.discovery;

    await expect(
      adoptDiscoveryLead(record as unknown as OpportunityRecord, fetcher),
    ).rejects.toMatchObject({ code: "DISCOVERY_LEAD_KEY_REQUIRED" });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
