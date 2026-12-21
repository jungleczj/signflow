import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

import { createServerSupabaseClient } from "../../../../src/lib/supabase/server";
import { GET } from "./route";

vi.mock("../../../../src/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(),
}));

describe("Google OAuth start", () => {
  it("uses the browser localhost authority instead of the wildcard bind address", async () => {
    const signInWithOAuth = vi.fn().mockResolvedValue({
      data: { url: "https://example.supabase.co/auth/v1/authorize" },
      error: null,
    });
    vi.mocked(createServerSupabaseClient).mockResolvedValue({
      auth: { signInWithOAuth },
    } as unknown as Awaited<ReturnType<typeof createServerSupabaseClient>>);
    await GET(
      new NextRequest(
        "http://[::]:3000/auth/google/start?next=%2Fopportunities",
        { headers: { host: "localhost:3000" } },
      ),
    );
    expect(signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: "http://localhost:3000/auth/callback?next=%2Fopportunities",
        skipBrowserRedirect: true,
      },
    });
  });

  it("starts PKCE on the top-level origin with a safe callback", async () => {
    const signInWithOAuth = vi.fn().mockResolvedValue({
      data: { url: "https://example.supabase.co/auth/v1/authorize" },
      error: null,
    });
    vi.mocked(createServerSupabaseClient).mockResolvedValue({
      auth: { signInWithOAuth },
    } as unknown as Awaited<ReturnType<typeof createServerSupabaseClient>>);

    const response = await GET(
      new NextRequest(
        "http://localhost:3001/auth/google/start?next=%2Fprojects%2F12",
      ),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://example.supabase.co/auth/v1/authorize",
    );
    expect(signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: "http://localhost:3001/auth/callback?next=%2Fprojects%2F12",
        skipBrowserRedirect: true,
      },
    });
  });

  it("does not accept an external next destination", async () => {
    const signInWithOAuth = vi.fn().mockResolvedValue({
      data: { url: null },
      error: new Error("provider error"),
    });
    vi.mocked(createServerSupabaseClient).mockResolvedValue({
      auth: { signInWithOAuth },
    } as unknown as Awaited<ReturnType<typeof createServerSupabaseClient>>);

    const response = await GET(
      new NextRequest(
        "http://localhost:3001/auth/google/start?next=https%3A%2F%2Fevil.example",
      ),
    );

    expect(response.headers.get("location")).toBe(
      "http://localhost:3001/login?next=%2Fopportunities&authError=google",
    );
    expect(signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: "http://localhost:3001/auth/callback?next=%2Fopportunities",
        skipBrowserRedirect: true,
      },
    });
  });
});
