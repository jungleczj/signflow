import { describe, expect, it, vi } from "vitest";

import { handleOrganizationBootstrap } from "./onboarding-http";

function request(body: unknown) {
  return new Request("https://signflow.test/api/onboarding", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("handleOrganizationBootstrap", () => {
  it("requires verified authentication", async () => {
    const response = await handleOrganizationBootstrap(
      request({ name: "Northstar Signs", timezone: "America/Chicago" }),
      {
        verifiedActorUserId: async () => null,
        bootstrap: vi.fn(),
        traceId: () => "trace-auth",
      },
    );
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      code: "AUTHENTICATION_REQUIRED",
      traceId: "trace-auth",
    });
  });

  it("normalizes a bounded command and creates the source-enabled workspace", async () => {
    const bootstrap = vi.fn().mockResolvedValue({
      organizationId: "42",
      organizationName: "Northstar Signs",
      replayed: false,
    });
    const response = await handleOrganizationBootstrap(
      request({ name: "  Northstar Signs  ", timezone: "America/Chicago" }),
      {
        verifiedActorUserId: async () => "10000000-0000-4000-8000-000000000001",
        bootstrap,
        traceId: () => "trace-bootstrap",
      },
    );

    expect(bootstrap).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: "10000000-0000-4000-8000-000000000001",
        name: "Northstar Signs",
        slug: "northstar-signs-10000000",
        timezone: "America/Chicago",
        idempotencyKey:
          "organization-bootstrap:10000000-0000-4000-8000-000000000001",
        commandHash: expect.stringMatching(/^sha256:[a-f0-9]{64}$/),
        traceId: "trace-bootstrap",
      }),
    );
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      organizationId: "42",
      organizationName: "Northstar Signs",
      replayed: false,
      traceId: "trace-bootstrap",
    });
  });

  it.each([
    [{ name: "", timezone: "America/Chicago" }],
    [{ name: "N", timezone: "America/Chicago" }],
    [{ name: "Northstar", timezone: "bad timezone" }],
  ])("rejects malformed input without calling the database", async (body) => {
    const bootstrap = vi.fn();
    const response = await handleOrganizationBootstrap(request(body), {
      verifiedActorUserId: async () => "actor-1",
      bootstrap,
      traceId: () => "trace-invalid",
    });
    expect(response.status).toBe(400);
    expect(bootstrap).not.toHaveBeenCalled();
  });
});
