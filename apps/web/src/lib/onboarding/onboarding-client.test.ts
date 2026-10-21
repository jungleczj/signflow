import { describe, expect, it } from "vitest";

import { onboardingFailureMessage } from "./onboarding-client";

describe("onboardingFailureMessage", () => {
  it("asks for sign-in again only when the server rejects the session", () => {
    expect(
      onboardingFailureMessage(401, "AUTHENTICATION_REQUIRED"),
    ).toBe("Your session expired. Sign in, then retry.");
  });

  it("does not blame a valid login for a workspace RPC failure", () => {
    expect(
      onboardingFailureMessage(502, "ORGANIZATION_BOOTSTRAP_FAILED"),
    ).toBe(
      "Workspace could not be created. Your sign-in is still valid; retry in a moment.",
    );
  });

  it("keeps malformed workspace input actionable", () => {
    expect(
      onboardingFailureMessage(400, "ORGANIZATION_BOOTSTRAP_INVALID"),
    ).toBe("Enter a valid sign shop name, then retry.");
  });
});
