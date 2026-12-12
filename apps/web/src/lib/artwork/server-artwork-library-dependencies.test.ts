import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { createServerSupabaseClient } = vi.hoisted(() => ({
  createServerSupabaseClient: vi.fn(),
}));

vi.mock("../supabase/server", () => ({ createServerSupabaseClient }));

import { createArtworkLibraryServerDependencies } from "./server-artwork-library-dependencies";

function mockSupabase({ claims, user, membership, projectError = null }: {
  claims?: { sub?: string } | null;
  user?: { id: string } | null;
  membership?: { organization_id: string | number } | null;
  projectError?: unknown;
}) {
  const maybeSingle = vi.fn().mockResolvedValue({ data: membership });
  const limit = vi.fn(() => ({ maybeSingle }));
  const eqUser = vi.fn(() => ({ limit }));
  const select = vi.fn(() => ({ eq: eqUser }));
  const from = vi.fn(() => ({ select }));
  const getClaims = vi.fn().mockResolvedValue({ data: { claims }, error: null });
  const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
  const rpc = vi.fn().mockResolvedValue({ data: {}, error: projectError });
  createServerSupabaseClient.mockResolvedValue({ auth: { getClaims, getUser }, from, rpc });
  return { from, getClaims, getUser, maybeSingle, rpc };
}

describe("createArtworkLibraryServerDependencies", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("authenticates from verified claims without requiring an app-schema membership table", async () => {
    const { from } = mockSupabase({
      claims: { sub: "owner-user-id" },
      membership: { organization_id: 24 },
    });

    const dependencies = await createArtworkLibraryServerDependencies();

    expect(await dependencies.verifiedActorUserId()).toBe("owner-user-id");
    expect(await dependencies.activeOrganizationId()).toBe("24");
    expect(from).toHaveBeenCalledTimes(1);
    expect(from).toHaveBeenCalledWith("active_memberships");
  });

  it("falls back to the verified Auth user when claims are stale", async () => {
    const { getUser } = mockSupabase({
      claims: null,
      user: { id: "owner-user-id" },
      membership: { organization_id: "24" },
    });

    const dependencies = await createArtworkLibraryServerDependencies();

    expect(await dependencies.verifiedActorUserId()).toBe("owner-user-id");
    expect(getUser).toHaveBeenCalledTimes(1);
  });

  it("checks project association through the exposed RPC instead of app.projects", async () => {
    const { rpc } = mockSupabase({
      claims: { sub: "owner-user-id" },
      membership: { organization_id: 24 },
    });

    const dependencies = await createArtworkLibraryServerDependencies();

    expect(await dependencies.projectExists(BigInt(42))).toBe(true);
    expect(rpc).toHaveBeenCalledWith("project_workspace", {
      p_actor_user_id: "owner-user-id",
      p_project_id: 42,
    });
  });

  it("rejects project association when the projection RPC fails", async () => {
    mockSupabase({
      claims: { sub: "owner-user-id" },
      membership: { organization_id: 24 },
      projectError: new Error("ACTIVE_MEMBERSHIP_REQUIRED"),
    });

    const dependencies = await createArtworkLibraryServerDependencies();

    expect(await dependencies.projectExists(BigInt(42))).toBe(false);
  });

  it("still rejects when neither claims nor Auth user identify a caller", async () => {
    mockSupabase({ claims: null, user: null });

    const dependencies = await createArtworkLibraryServerDependencies();

    expect(await dependencies.verifiedActorUserId()).toBeNull();
  });
});
