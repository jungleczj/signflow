import { describe, expect, it, vi } from "vitest";

import { handleSourceSync } from "./sync-http";

const request = new Request("https://signflow.test/api/sources/sync", {
  method: "POST",
});

describe("handleSourceSync", () => {
  it("routes explicit recent mode once with authenticated context and bounded latest-first budget", async () => {
    const sync = vi.fn(),
      recentSync = vi.fn().mockResolvedValue({
        hasMoreSources: 1,
        traceId: "recent",
        windowDays: 30,
        failedSources: 0,
      });
    const response = await handleSourceSync(
      new Request("https://signflow.test/api/sources/sync?mode=recent", {
        method: "POST",
      }),
      {
        verifiedActorUserId: async () => "actor",
        findActiveOrganizationId: async () => "7",
        sync,
        recentSync,
        traceId: () => "recent",
      },
    );
    expect(sync).not.toHaveBeenCalled();
    expect(recentSync).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: "actor",
        organizationId: "7",
        limit: 500,
        maxPagesPerSource: 3,
      }),
    );
    expect(response.status).toBe(202);
  });
  it("returns 401 without a verified actor", async () => {
    const response = await handleSourceSync(request, {
      verifiedActorUserId: async () => null,
      findActiveOrganizationId: vi.fn(),
      sync: vi.fn(),
      traceId: () => "trace-auth",
    });

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      code: "AUTHENTICATION_REQUIRED",
      traceId: "trace-auth",
    });
  });

  it("returns 403 when the actor has no active organization", async () => {
    const response = await handleSourceSync(request, {
      verifiedActorUserId: async () => "actor-1",
      findActiveOrganizationId: async () => null,
      sync: vi.fn(),
      traceId: () => "trace-membership",
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      code: "ACTIVE_MEMBERSHIP_REQUIRED",
      traceId: "trace-membership",
    });
  });

  it("runs bounded real source synchronization for the authenticated organization", async () => {
    const sync = vi.fn().mockResolvedValue({
      sourcesRun: 4,
      pagesRun: 4,
      completedSources: 2,
      hasMoreSources: 2,
      logicalSignals: 37,
      opportunitiesCreated: 31,
      quarantined: 2,
      replayedSources: 0,
      traceId: "trace-live",
    });
    const response = await handleSourceSync(request, {
      verifiedActorUserId: async () => "actor-1",
      findActiveOrganizationId: async () => "42",
      sync,
      traceId: () => "trace-live",
    });

    expect(sync).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: "actor-1",
        organizationId: "42",
        limit: 100,
        maxPagesPerSource: 1,
        traceId: "trace-live",
      }),
    );
    expect(response.status).toBe(202);
    expect(response.headers.get("x-trace-id")).toBe("trace-live");
    expect(await response.json()).toEqual({
      sourcesRun: 4,
      pagesRun: 4,
      completedSources: 2,
      hasMoreSources: 2,
      logicalSignals: 37,
      opportunitiesCreated: 31,
      quarantined: 2,
      replayedSources: 0,
      traceId: "trace-live",
    });
  });

  it("returns an actionable trace without exposing upstream details", async () => {
    const response = await handleSourceSync(request, {
      verifiedActorUserId: async () => "actor-1",
      findActiveOrganizationId: async () => "42",
      sync: async () => {
        throw new Error("private upstream payload");
      },
      traceId: () => "trace-failure",
    });

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      code: "SOURCE_SYNC_FAILED",
      traceId: "trace-failure",
    });
  });
});
