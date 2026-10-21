import { describe, expect, it } from "vitest";

import { applicationAccountPresentation } from "./application-shell";

describe("applicationAccountPresentation", () => {
  it("does not claim membership while the tenant API is checking the session", () => {
    expect(
      applicationAccountPresentation("SESSION_PENDING", "/projects", {
        email: "owner@example.com",
        name: "Alex Owner",
      }),
    ).toEqual({
      avatar: "AO",
      label: "Alex Owner",
      email: "owner@example.com",
      detail: "Checking workspace",
      action: null,
    });
  });

  it("offers workspace creation to a signed-in user without blocking browsing", () => {
    expect(
      applicationAccountPresentation(
        "SIGNED_IN_NO_WORKSPACE",
        "/opportunities",
        { email: "owner@example.com", name: null },
      ),
    ).toEqual({
      avatar: "O",
      label: "owner@example.com",
      email: "owner@example.com",
      detail: "No workspace yet",
      action: { href: "/onboarding", label: "Create workspace" },
    });
  });

  it("offers sign-in only to a public visitor", () => {
    expect(applicationAccountPresentation("PUBLIC", "/projects", null)).toEqual({
      avatar: "P",
      label: "Public visitor",
      email: null,
      detail: "Live public data",
      action: { href: "/login?next=%2Fprojects", label: "Sign in" },
    });
  });

  it("does not show an account action to an active member", () => {
    expect(applicationAccountPresentation("MEMBER", "/projects", {
      email: "owner@example.com",
      name: "Alex Owner",
    }, "owner")).toEqual({
      avatar: "AO",
      label: "Alex Owner",
      email: "owner@example.com",
      detail: "Owner",
      action: null,
    });
  });
});
