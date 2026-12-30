import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

const refreshedCookie = {
  name: "sb-project-auth-token",
  value: "fresh-session-token",
  options: { path: "/", httpOnly: true, sameSite: "lax" as const },
};

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(
    (
      _url: string,
      _key: string,
      options: Readonly<{
        cookies: Readonly<{
          setAll: (
            cookies: readonly (typeof refreshedCookie)[],
            headers: Readonly<Record<string, string>>,
          ) => void;
        }>;
      }>,
    ) => ({
      auth: {
        async getClaims() {
          options.cookies.setAll([refreshedCookie], {
            "cache-control": "private, no-store",
          });
          return { data: { claims: { sub: "user-7" } }, error: null };
        },
      },
    }),
  ),
}));

vi.mock("./src/lib/supabase/config", () => ({
  readSupabasePublicConfig: () => ({
    url: "https://example.supabase.co",
    publishableKey: "test-publishable-key",
  }),
}));

import { middleware } from "./middleware";
import { createServerClient } from "@supabase/ssr";

describe("authentication middleware refresh propagation", () => {
  it.each([
    "/",
    "/solutions",
    "/guides/storefront-survey",
    "/tools/sign-area-calculator",
    "/robots.txt",
    "/sitemap.xml",
    "/guides/feed.xml",
    "/privacy",
    "/terms",
    "/refund",
    "/seo/analytics.js",
    "/seo/consent.css",
    "/fonts/inter/regular.ttf",
  ])(
    "serves anonymous public GET and HEAD %s without initializing auth",
    async (path) => {
      vi.mocked(createServerClient).mockClear();
      for (const method of ["GET", "HEAD"]) {
        const result = await middleware(
          new NextRequest("http://localhost" + path, { method }),
        );
        expect(result.headers.get("x-middleware-next")).toBe("1");
      }
      expect(createServerClient).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["/projects", "GET", ""],
    ["/api/seo/withdraw", "POST", ""],
    ["/guides", "POST", ""],
    ["/guides/protected/other", "GET", ""],
    ["/guides", "GET", "sb-project-auth-token=stale-session-token"],
  ])("preserves session checks for %s %s", async (path, method, cookie) => {
    vi.mocked(createServerClient).mockClear();
    await middleware(
      new NextRequest("http://localhost" + path, {
        method,
        headers: { cookie },
      }),
    );
    expect(createServerClient).toHaveBeenCalledTimes(1);
  });

  it("forwards a refreshed auth cookie to the same request's route handler", async () => {
    const request = new NextRequest(
      "http://localhost/api/projects/41/survey-photos/301",
      {
        method: "POST",
        headers: {
          cookie: "sb-project-auth-token=stale-session-token",
        },
      },
    );

    const response = await middleware(request);

    expect(response.cookies.get(refreshedCookie.name)?.value).toBe(
      refreshedCookie.value,
    );
    expect(response.headers.get("x-middleware-request-cookie")).toContain(
      `${refreshedCookie.name}=${refreshedCookie.value}`,
    );
    expect(response.headers.get("x-middleware-request-cookie")).not.toContain(
      "stale-session-token",
    );
  });
});
