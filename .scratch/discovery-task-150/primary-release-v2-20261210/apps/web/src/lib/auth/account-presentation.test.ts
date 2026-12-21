import { describe, expect, it } from "vitest";

import { accountIdentityFromClaims } from "./account-presentation";

describe("accountIdentityFromClaims", () => {
  it("uses the verified email and Google display name for the signed-in account", () => {
    expect(
      accountIdentityFromClaims({
        email: "owner@example.com",
        user_metadata: { full_name: "Alex Owner" },
      }),
    ).toEqual({ email: "owner@example.com", name: "Alex Owner" });
  });

  it("does not invent an account identity when claims are incomplete", () => {
    expect(accountIdentityFromClaims({ user_metadata: { full_name: "Alex Owner" } })).toBeNull();
  });
});
