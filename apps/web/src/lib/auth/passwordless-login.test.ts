import { describe, expect, it } from "vitest";

import {
  buildOAuthCallbackUrl,
  requestEmailMagicLink,
  startGoogleSignIn,
  type MagicLinkGateway,
  type OAuthGateway,
} from "./passwordless-login";

describe("requestEmailMagicLink", () => {
  it("sends a trimmed email through the passwordless signup-or-signin flow", async () => {
    const submissions: unknown[] = [];
    const gateway: MagicLinkGateway = {
      async signInWithOtp(credentials) {
        submissions.push(credentials);
        return { error: null };
      },
    };

    await expect(
      requestEmailMagicLink(
        {
          email: " owner@northstar.example ",
          redirectTo: "http://127.0.0.1:3018",
        },
        gateway,
      ),
    ).resolves.toEqual({ ok: true, email: "owner@northstar.example" });
    expect(submissions).toEqual([
      {
        email: "owner@northstar.example",
        options: {
          emailRedirectTo: "http://127.0.0.1:3018",
          shouldCreateUser: true,
        },
      },
    ]);
  });

  it("rejects an invalid email before contacting Supabase", async () => {
    let calls = 0;
    const gateway: MagicLinkGateway = {
      async signInWithOtp() {
        calls += 1;
        return { error: null };
      },
    };

    await expect(
      requestEmailMagicLink(
        { email: "not-an-email", redirectTo: "http://127.0.0.1:3018" },
        gateway,
      ),
    ).resolves.toEqual({
      ok: false,
      message: "Enter a valid email address.",
    });
    expect(calls).toBe(0);
  });

  it("does not reveal whether an account exists when delivery fails", async () => {
    const gateway: MagicLinkGateway = {
      async signInWithOtp() {
        return { error: new Error("User not found") };
      },
    };

    await expect(
      requestEmailMagicLink(
        {
          email: "unknown@example.com",
          redirectTo: "http://127.0.0.1:3018",
        },
        gateway,
      ),
    ).resolves.toEqual({
      ok: false,
      message: "We couldn't send the sign-in link. Please try again.",
    });
  });
});

describe("startGoogleSignIn", () => {
  it("starts Google PKCE without navigating the embedded frame", async () => {
    const submissions: unknown[] = [];
    const gateway: OAuthGateway = {
      async signInWithOAuth(credentials) {
        submissions.push(credentials);
        return {
          data: { url: "https://example.supabase.co/auth/v1/authorize" },
          error: null,
        };
      },
    };

    await expect(
      startGoogleSignIn(
        {
          redirectTo:
            "http://127.0.0.1:3018/auth/callback?next=%2Fopportunities",
        },
        gateway,
      ),
    ).resolves.toEqual({
      ok: true,
      url: "https://example.supabase.co/auth/v1/authorize",
    });
    expect(submissions).toEqual([
      {
        provider: "google",
        options: {
          redirectTo:
            "http://127.0.0.1:3018/auth/callback?next=%2Fopportunities",
          skipBrowserRedirect: true,
        },
      },
    ]);
  });

  it("fails safely when Supabase does not return an authorization URL", async () => {
    const gateway: OAuthGateway = {
      async signInWithOAuth() {
        return { data: { url: null }, error: null };
      },
    };

    await expect(
      startGoogleSignIn(
        { redirectTo: "http://127.0.0.1:3018/auth/callback" },
        gateway,
      ),
    ).resolves.toEqual({
      ok: false,
      message: "Google sign-in is unavailable. Please try email instead.",
    });
  });
});

describe("buildOAuthCallbackUrl", () => {
  it("keeps only a relative post-authentication destination", () => {
    expect(
      buildOAuthCallbackUrl("http://127.0.0.1:3018", "/opportunities?view=map"),
    ).toBe(
      "http://127.0.0.1:3018/auth/callback?next=%2Fopportunities%3Fview%3Dmap",
    );
    expect(
      buildOAuthCallbackUrl(
        "http://127.0.0.1:3018",
        "https://malicious.example",
      ),
    ).toBe("http://127.0.0.1:3018/auth/callback?next=%2Fopportunities");
  });
});
