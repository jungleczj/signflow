import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { createServerSupabaseClient } = vi.hoisted(() => ({
  createServerSupabaseClient: vi.fn(),
}));

vi.mock("../supabase/server", () => ({ createServerSupabaseClient }));

import { createArtworkLibraryServerDependencies } from "./server-artwork-library-dependencies";

function mockSupabase({ claims, user, membership }: {
  claims?: { sub?: string } | null;
  user?: { id: string } | null;
  membership?: { organization_id: string | number } | null;
}) {
  const maybeSingle = vi.fn().mockResolvedValue({ data: membership });
  const limit = vi.fn(() => ({ maybeSingle }));
  const eqUser = vi.fn(() => ({ limit }));
  const select = vi.fn(() => ({ eq: eqUser }));
  const from = vi.fn(() => ({ select }));
  const getClaims = vi.fn().mockResolvedValue({ data: { claims }, error: null });
  const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
  createServerSupabaseClient.mockResolvedValue({ auth: { getClaims, getUser }, from });
  return { from, getClaims, getUser, maybeSingle };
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

  it("still rejects when neither claims nor Auth user identify a caller", async () => {
    mockSupabase({ claims: null, user: null });

    const dependencies = await createArtworkLibraryServerDependencies();

    expect(await dependencies.verifiedActorUserId()).toBeNull();
  });
});
