import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cookies: vi.fn(),
  createServerSupabaseClient: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("../supabase/server", () => ({
  createServerSupabaseClient: mocks.createServerSupabaseClient,
}));

import { readServerWorkspaceSessionContext } from "./server-workspace-access";

describe("readServerWorkspaceSessionContext account presentation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.cookies.mockResolvedValue({
      getAll: () => [{ name: "sb-project-auth-token", value: "session" }],
    });
  });

  it("uses the verified Google user's name when JWT claims omit it", async () => {
    const getUser = vi.fn().mockResolvedValue({
      data: {
        user: {
          id: "user-1",
          email: "owner@example.com",
          user_metadata: { full_name: "Alex Owner" },
        },
      },
      error: null,
    });
    mocks.createServerSupabaseClient.mockResolvedValue({
      auth: {
        getClaims: vi.fn().mockResolvedValue({
          data: { claims: { sub: "user-1", email: "owner@example.com" } },
          error: null,
        }),
        getUser,
      },
    });

    const result = await readServerWorkspaceSessionContext();

    expect(result.session.account).toEqual({
      email: "owner@example.com",
      name: "Alex Owner",
    });
    expect(result.identity?.actorUserId).toBe("user-1");
    expect(getUser).toHaveBeenCalledOnce();
  });

  it("uses the verified user when claims cannot be read", async () => {
    mocks.createServerSupabaseClient.mockResolvedValue({
      auth: {
        getClaims: vi.fn().mockResolvedValue({ data: null, error: new Error("claims unavailable") }),
        getUser: vi.fn().mockResolvedValue({
          data: {
            user: {
              id: "user-1",
              email: "owner@example.com",
              user_metadata: { name: "Alex Owner" },
            },
          },
          error: null,
        }),
      },
    });

    const result = await readServerWorkspaceSessionContext();

    expect(result.session.account?.name).toBe("Alex Owner");
    expect(result.identity?.actorUserId).toBe("user-1");
  });

  it("does not show a different user's name when verified identities differ", async () => {
    mocks.createServerSupabaseClient.mockResolvedValue({
      auth: {
        getClaims: vi.fn().mockResolvedValue({
          data: { claims: { sub: "user-1", email: "owner@example.com" } },
          error: null,
        }),
        getUser: vi.fn().mockResolvedValue({
          data: {
            user: {
              id: "user-2",
              email: "other@example.com",
              user_metadata: { full_name: "Other User" },
            },
          },
          error: null,
        }),
      },
    });

    const result = await readServerWorkspaceSessionContext();

    expect(result.session.account).toEqual({ email: "owner@example.com", name: null });
    expect(result.identity?.actorUserId).toBe("user-1");
  });

  it("keeps a verified claim identity if profile lookup fails", async () => {
    mocks.createServerSupabaseClient.mockResolvedValue({
      auth: {
        getClaims: vi.fn().mockResolvedValue({
          data: { claims: { sub: "user-1", email: "owner@example.com" } },
          error: null,
        }),
        getUser: vi.fn().mockRejectedValue(new Error("Auth service unavailable")),
      },
    });

    const result = await readServerWorkspaceSessionContext();

    expect(result.session.account).toEqual({ email: "owner@example.com", name: null });
    expect(result.identity?.actorUserId).toBe("user-1");
  });

  it("keeps the existing claim name without another Auth request", async () => {
    const getUser = vi.fn();
    mocks.createServerSupabaseClient.mockResolvedValue({
      auth: {
        getClaims: vi.fn().mockResolvedValue({
          data: {
            claims: {
              sub: "user-1",
              email: "owner@example.com",
              user_metadata: { full_name: "Alex Owner" },
            },
          },
          error: null,
        }),
        getUser,
      },
    });

    const result = await readServerWorkspaceSessionContext();

    expect(result.session.account?.name).toBe("Alex Owner");
    expect(getUser).not.toHaveBeenCalled();
  });

  function mockMembershipLookup(
    result: { role: string } | null,
    error: Error | null = null,
  ) {
    let chain: Record<string, ReturnType<typeof vi.fn>>;
    chain = {
      select: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      order: vi.fn(() => chain),
      limit: vi.fn(() => chain),
      maybeSingle: vi.fn().mockResolvedValue({ data: result, error }),
    };
    mocks.createServerSupabaseClient.mockResolvedValue({
      auth: {
        getClaims: vi.fn().mockResolvedValue({
          data: {
            claims: {
              sub: "user-1",
              email: "owner@example.com",
              user_metadata: { full_name: "Alex Owner" },
            },
          },
          error: null,
        }),
      },
      from: vi.fn(() => chain),
    });
  }

  it("resolves a verified membership to MEMBER instead of Checking workspace", async () => {
    mockMembershipLookup({ role: "owner" });

    const result = await readServerWorkspaceSessionContext();

    expect(result.session.access).toBe("MEMBER");
    expect(result.session.role).toBe("owner");
  });

  it("resolves a signed-in user without membership to SIGNED_IN_NO_WORKSPACE", async () => {
    mockMembershipLookup(null);

    const result = await readServerWorkspaceSessionContext();

    expect(result.session.access).toBe("SIGNED_IN_NO_WORKSPACE");
  });

  it("keeps SESSION_PENDING when membership lookup fails", async () => {
    mockMembershipLookup(null, new Error("membership unavailable"));

    const result = await readServerWorkspaceSessionContext();

    expect(result.session.access).toBe("SESSION_PENDING");
  });
});
