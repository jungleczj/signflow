import { describe, expect, it } from "vitest";

import { readSupabaseServerSecretConfig } from "./server-secret-config";

describe("server-only Supabase configuration", () => {
  it("accepts only a secret key and never a browser publishable key", () => {
    expect(
      readSupabaseServerSecretConfig({
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_SECRET_KEY: "sb_secret_server-only",
      }),
    ).toEqual({
      url: "https://example.supabase.co",
      secretKey: "sb_secret_server-only",
    });

    expect(() =>
      readSupabaseServerSecretConfig({
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_SECRET_KEY: "sb_publishable_browser",
      }),
    ).toThrow("SUPABASE_SECRET_KEY_INVALID");
  });
});
