import { beforeEach, describe, expect, it, vi } from "vitest";
const { db } = vi.hoisted(() => ({
  db: { auth: { getClaims: vi.fn() }, from: vi.fn(), rpc: vi.fn() },
}));
vi.mock("../../../../src/lib/supabase/server", () => ({
  createServerSupabaseClient: async () => db,
}));
import { POST } from "./route";

function query(data: unknown) {
  const chain = {
    select: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
    maybeSingle: vi.fn(async () => ({ data, error: null })),
  };
  for (const method of [chain.select, chain.eq, chain.order, chain.limit])
    method.mockReturnValue(chain);
  return chain;
}
const request = () =>
  new Request("https://example.test/api/opportunities/adopt", {
    method: "POST",
    body: JSON.stringify({ leadKey: "FIXTURE:LEAD", expectedVersion: 1 }),
  });
describe("archive adoption route", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    db.auth.getClaims.mockResolvedValue({
      data: { claims: { sub: "fixture-actor" } },
      error: null,
    });
    db.from.mockImplementation((name) =>
      query(
        name === "active_memberships"
          ? { organization_id: 7, user_id: "fixture-actor", status: "active" }
          : {
              id: 42,
              organization_id: 7,
              business_name: "Fixture",
              stage: "CONFIRMED",
              version: 3,
            },
      ),
    );
    db.rpc.mockResolvedValue({
      data: [
        {
          opportunity_id: 42,
          business_name: "Fixture",
          resulting_version: 1,
          replayed: true,
        },
      ],
      error: null,
    });
  });
  it("returns current tenant stage and version rather than stale adoption output", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect((await response.json()).result).toMatchObject({
      opportunityId: "42",
      stage: "CONFIRMED",
      version: 3,
      replayed: true,
    });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(db.rpc.mock.calls[0][1]).toMatchObject({ p_organization_id: 7 });
  });
  it("rejects a readback that belongs to another organization or opportunity", async () => {
    db.from.mockImplementation((name) =>
      query(
        name === "active_memberships"
          ? { organization_id: 7, user_id: "fixture-actor", status: "active" }
          : {
              id: 99,
              organization_id: 7,
              business_name: "Fixture",
              stage: "CONFIRMED",
              version: 3,
            },
      ),
    );
    const response = await POST(request());
    expect(response.status).toBe(502);
    expect((await response.json()).code).toBe(
      "ADOPTED_OPPORTUNITY_READBACK_FAILED",
    );
  });
  it("preserves the suppression denial without calling the Project service", async () => {
    db.rpc.mockResolvedValue({
      data: null,
      error: { message: "ORGANIZATION_SUPPRESSION_ACTIVE" },
    });
    const response = await POST(request());
    expect(response.status).toBe(403);
    expect((await response.json()).code).toBe(
      "ORGANIZATION_SUPPRESSION_ACTIVE",
    );
  });
  it("requires authentication before any archive write", async () => {
    db.auth.getClaims.mockResolvedValue({
      data: null,
      error: { message: "UNAUTHORIZED" },
    });
    expect((await POST(request())).status).toBe(401);
    expect(db.rpc).not.toHaveBeenCalled();
  });
});
