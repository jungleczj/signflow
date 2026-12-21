import { describe, expect, it } from "vitest";

import { onboardingFailureMessage, createWorkspace } from "./onboarding-client";

describe("workspace creation navigation", () => {
  it("enters the requested Project after bootstrap without requiring a source sync", async () => {
    const requests: string[] = [];
    const request: typeof fetch = async (url) => {
      requests.push(String(url));
      if (url === "/api/onboarding")
        return Response.json(
          { organizationId: "42", replayed: false },
          { status: 201 },
        );
      return Response.json({ code: "SOURCE_SYNC_FAILED" }, { status: 502 });
    };
    expect(
      await createWorkspace(
        {
          name: "Synthetic shop",
          timezone: "UTC",
          next: "/projects/new?discoveryLead=discovery%3A123",
        },
        request,
      ),
    ).toEqual({
      ok: true,
      destination: "/projects/new?discoveryLead=discovery%3A123",
    });
    expect(requests).toEqual(["/api/onboarding"]);
  });
  it("preserves successful idempotent replays and rejects external destinations", async () => {
    expect(
      await createWorkspace(
        {
          name: "Synthetic shop",
          timezone: "UTC",
          next: "https://other.example",
        },
        async () => Response.json({ replayed: true }),
      ),
    ).toEqual({ ok: true, destination: "/opportunities" });
  });
  it("does not navigate when bootstrap rejects the session or the network fails", async () => {
    const input = {
      name: "Synthetic shop",
      timezone: "UTC",
      next: "/opportunities",
    };
    expect(
      await createWorkspace(input, async () =>
        Response.json({ code: "AUTHENTICATION_REQUIRED" }, { status: 401 }),
      ),
    ).toEqual({
      ok: false,
      message: "Your session expired. Sign in, then retry.",
    });
    expect(
      await createWorkspace(input, async () => {
        throw new TypeError("network");
      }),
    ).toMatchObject({ ok: false });
  });
});

describe("onboardingFailureMessage", () => {
  it("asks for sign-in again only when the server rejects the session", () => {
    expect(onboardingFailureMessage(401, "AUTHENTICATION_REQUIRED")).toBe(
      "Your session expired. Sign in, then retry.",
    );
  });

  it("does not blame a valid login for a workspace RPC failure", () => {
    expect(onboardingFailureMessage(502, "ORGANIZATION_BOOTSTRAP_FAILED")).toBe(
      "Workspace could not be created. Your sign-in is still valid; retry in a moment.",
    );
  });

  it("keeps malformed workspace input actionable", () => {
    expect(
      onboardingFailureMessage(400, "ORGANIZATION_BOOTSTRAP_INVALID"),
    ).toBe("Enter a valid sign shop name, then retry.");
  });
});
