import { describe, expect, it } from "vitest";

import { readSupabasePublicConfig } from "./config";

describe("readSupabasePublicConfig", () => {
  it("accepts an HTTPS project URL and a publishable key", () => {
    expect(
      readSupabasePublicConfig({
        NEXT_PUBLIC_SUPABASE_URL: "https://cqgahycxekkmjgowwldo.supabase.co",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test-key",
      }),
    ).toEqual({
      url: "https://cqgahycxekkmjgowwldo.supabase.co",
      publishableKey: "sb_publishable_test-key",
    });
  });

  it("rejects a missing project URL", () => {
    expect(() =>
      readSupabasePublicConfig({
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test-key",
      }),
    ).toThrow("NEXT_PUBLIC_SUPABASE_URL must be configured.");
  });

  it("rejects a secret or service-role key in browser-visible configuration", () => {
    expect(() =>
      readSupabasePublicConfig({
        NEXT_PUBLIC_SUPABASE_URL: "https://cqgahycxekkmjgowwldo.supabase.co",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_not-for-the-browser",
      }),
    ).toThrow("must not contain a secret or service-role key");
  });
});
