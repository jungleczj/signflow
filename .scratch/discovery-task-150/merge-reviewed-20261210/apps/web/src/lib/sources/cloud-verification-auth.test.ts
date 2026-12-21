import { describe, expect, it } from "vitest";

import { readCloudVerificationAuth } from "./cloud-verification-auth";

describe("readCloudVerificationAuth", () => {
  it("requires an existing user instead of provisioning or mutating Supabase Auth", () => {
    expect(() => readCloudVerificationAuth({})).toThrow(
      "G1_REAL_ENVIRONMENT_REQUIRED:G1_REAL_EMAIL",
    );
    expect(() =>
      readCloudVerificationAuth({ G1_REAL_EMAIL: "owner@example.com" }),
    ).toThrow("G1_REAL_ENVIRONMENT_REQUIRED:G1_REAL_PASSWORD");

    expect(
      readCloudVerificationAuth({
        G1_REAL_EMAIL: " owner@example.com ",
        G1_REAL_PASSWORD: "secret-from-runtime-only",
      }),
    ).toEqual({
      email: "owner@example.com",
      password: "secret-from-runtime-only",
    });
  });
});
