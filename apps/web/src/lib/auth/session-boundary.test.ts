import { describe, expect, it } from "vitest";

import {
  guardSessionBoundary,
  type SessionClaimsGateway,
} from "./session-boundary";

describe("guardSessionBoundary", () => {
  it("keeps the Opportunity workspace as the direct unauthenticated entry while data remains API-protected", async () => {
    const gateway: SessionClaimsGateway = {
      getVerifiedUserId: async () => null,
    };

    await expect(
      guardSessionBoundary(
        { pathname: "/opportunities", search: "?view=list&selected=41" },
        gateway,
      ),
    ).resolves.toEqual({ kind: "next" });
  });

  it("keeps every demo workspace route directly accessible without a login redirect", async () => {
    const gateway: SessionClaimsGateway = {
      getVerifiedUserId: async () => null,
    };

    for (const pathname of [
      "/opportunities",
      "/projects",
      "/survey",
      "/mockup",
      "/pricing",
      "/proposal",
      "/signature",
      "/handoff",
    ]) {
      await expect(
        guardSessionBoundary({ pathname, search: "" }, gateway),
      ).resolves.toEqual({ kind: "next" });
    }
  });

  it("allows a verified session through to the protected workspace", async () => {
    let claimLookups = 0;
    const gateway: SessionClaimsGateway = {
      async getVerifiedUserId() {
        claimLookups += 1;
        return "user-7";
      },
    };

    await expect(
      guardSessionBoundary({ pathname: "/opportunities", search: "" }, gateway),
    ).resolves.toEqual({ kind: "next" });
    expect(claimLookups).toBe(1);
  });

  it("refreshes session claims but does not block the login page", async () => {
    let claimLookups = 0;
    const gateway: SessionClaimsGateway = {
      async getVerifiedUserId() {
        claimLookups += 1;
        return null;
      },
    };

    await expect(
      guardSessionBoundary({ pathname: "/login", search: "" }, gateway),
    ).resolves.toEqual({ kind: "next" });
    expect(claimLookups).toBe(1);
  });
});
