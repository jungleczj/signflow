import { describe, expect, it } from "vitest";

import { handleOpportunityList } from "./http";
import type { OpportunityQueryPort } from "./query-service";

const emptyPort: OpportunityQueryPort = {
  findActiveMembership: async () => null,
  listOpportunities: async () => [],
  listEvidence: async () => [],
  listSourceHealth: async () => [],
};

describe("handleOpportunityList", () => {
  it("returns 401 with a trace id when no verified actor exists", async () => {
    const response = await handleOpportunityList(
      new Request("https://signflow.test/api/opportunities"),
      {
        verifiedActorUserId: async () => null,
        queryPort: emptyPort,
        traceId: () => "trace-unauthenticated",
      },
    );

    expect(response.status).toBe(401);
    expect(response.headers.get("x-trace-id")).toBe("trace-unauthenticated");
    expect(await response.json()).toMatchObject({
      code: "AUTHENTICATION_REQUIRED",
      traceId: "trace-unauthenticated",
    });
  });

  it("returns 403 instead of leaking whether another tenant has records", async () => {
    const response = await handleOpportunityList(
      new Request("https://signflow.test/api/opportunities"),
      {
        verifiedActorUserId: async () => "user-a",
        queryPort: emptyPort,
        traceId: () => "trace-forbidden",
      },
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      code: "OPPORTUNITY_ACCESS_DENIED",
    });
  });

  it("returns the real adapter state and never accepts a fixture selector", async () => {
    const response = await handleOpportunityList(
      new Request(
        "https://signflow.test/api/opportunities?fixture=g1-500&limit=9999",
      ),
      {
        verifiedActorUserId: async () => "user-a",
        queryPort: {
          ...emptyPort,
          findActiveMembership: async () => ({
            organization_id: 7,
            organization_name: "Northstar Signs",
            organization_slug: "northstar-signs",
            user_id: "user-a",
            role: "owner",
            status: "active",
          }),
        },
        traceId: () => "trace-ready",
      },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toMatchObject({
      state: "EMPTY",
      items: [],
      traceId: "trace-ready",
    });
  });

  it("passes a complete keyset cursor to the real workspace projection", async () => {
    const calls: unknown[] = [];
    const response = await handleOpportunityList(
      new Request(
        "https://signflow.test/api/opportunities?limit=500&afterCreatedAt=2026-09-04T08%3A00%3A00.000Z&afterId=41",
      ),
      {
        verifiedActorUserId: async () => "user-a",
        queryPort: {
          ...emptyPort,
          loadWorkspace: async (actorUserId, limit, cursor) => {
            calls.push({ actorUserId, limit, cursor });
            return {
              organization: {
                organization_id: 7,
                organization_name: "Northstar Signs",
                organization_slug: "northstar-signs",
                user_id: "user-a",
                role: "owner",
                status: "active",
              },
              opportunities: [],
              evidence: [],
              sourceHealth: [],
              nextCursor: {
                createdAt: "2026-09-04T09:00:00.000Z",
                id: "99",
              },
            };
          },
        },
        traceId: () => "trace-page",
      },
    );

    expect(response.status).toBe(200);
    expect(calls).toEqual([
      {
        actorUserId: "user-a",
        limit: 500,
        cursor: { createdAt: "2026-09-04T08:00:00.000Z", id: "41" },
      },
    ]);
    expect(await response.json()).toMatchObject({
      nextCursor: { createdAt: "2026-09-04T09:00:00.000Z", id: "99" },
    });
  });

  it.each([
    "afterCreatedAt=2026-09-04T08%3A00%3A00.000Z",
    "afterId=41",
    "afterCreatedAt=not-a-date&afterId=41",
    "afterCreatedAt=2026-09-04T08%3A00%3A00.000Z&afterId=not-an-id",
  ])("rejects a malformed pagination cursor: %s", async (query) => {
    const response = await handleOpportunityList(
      new Request(`https://signflow.test/api/opportunities?${query}`),
      {
        verifiedActorUserId: async () => "user-a",
        queryPort: emptyPort,
        traceId: () => "trace-invalid-cursor",
      },
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: "OPPORTUNITY_CURSOR_INVALID",
      traceId: "trace-invalid-cursor",
    });
  });
});
