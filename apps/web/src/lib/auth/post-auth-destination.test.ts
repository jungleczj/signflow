import { describe, expect, it } from "vitest";

import { resolvePostAuthDestination } from "./post-auth-destination";

describe("resolvePostAuthDestination", () => {
  it("sends an existing member to the requested internal workspace route", () => {
    expect(
      resolvePostAuthDestination({
        requestedPath: "/opportunities?view=list",
      }),
    ).toBe("/opportunities?view=list");
  });

  it("returns a newly authenticated user without a workspace to the requested page", () => {
    expect(
      resolvePostAuthDestination({
        requestedPath: "/opportunities",
      }),
    ).toBe("/opportunities");
  });

  it("uses Opportunities when a newly authenticated user has no requested page", () => {
    expect(
      resolvePostAuthDestination({
        requestedPath: null,
      }),
    ).toBe("/opportunities");
  });

  it("rejects an external redirect even for an existing member", () => {
    expect(
      resolvePostAuthDestination({
        requestedPath: "https://malicious.example",
      }),
    ).toBe("/opportunities");
  });
});
