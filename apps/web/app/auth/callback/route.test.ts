import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { createServerSupabaseClient } from "../../../src/lib/supabase/server";
import { GET } from "./route";

vi.mock("../../../src/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(),
}));

describe("callback destination after code exchange", () => {
  it.each([
    [
      "http://[::]:3000",
      "localhost:3000",
      "/projects/new",
      "http://localhost:3000/projects/new",
    ],
    [
      "https://signflow.cn",
      "signflow.cn",
      "/opportunities",
      "https://signflow.cn/opportunities",
    ],
    [
      "http://[::]:3000",
      "localhost:3000",
      "https://evil.example",
      "http://localhost:3000/opportunities",
    ],
  ])(
    "returns to the safe browser destination on %s",
    async (origin, host, next, expected) => {
      const exchangeCodeForSession = vi.fn().mockResolvedValue({ error: null });
      vi.mocked(createServerSupabaseClient).mockResolvedValue({
        auth: { exchangeCodeForSession },
      } as unknown as Awaited<ReturnType<typeof createServerSupabaseClient>>);
      const response = await GET(
        new NextRequest(
          `${origin}/auth/callback?code=synthetic-code&next=${encodeURIComponent(next)}`,
          { headers: { host } },
        ),
      );
      expect(exchangeCodeForSession).toHaveBeenCalledWith("synthetic-code");
      expect(response.headers.get("location")).toBe(expected);
    },
  );
  it("keeps a missing-code failure on the browser's local sign-in origin", async () => {
    const response = await GET(
      new NextRequest("http://[::]:3000/auth/callback", {
        headers: { host: "localhost:3000" },
      }),
    );
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/login?authError=google-no-code",
    );
  });
});
