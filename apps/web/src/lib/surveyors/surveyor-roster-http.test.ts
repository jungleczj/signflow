import { describe, expect, it, vi } from "vitest";

import {
  handleAddSurveyor,
  handleSetSurveyorStatus,
  handleSurveyorRosterList,
  type SurveyorRosterHttpDependencies,
} from "./surveyor-roster-http";

function deps(overrides: Partial<SurveyorRosterHttpDependencies> = {}): SurveyorRosterHttpDependencies {
  return {
    verifiedActorUserId: async () => "user-a",
    findActiveMembership: async () => ({
      organizationId: "7",
      actorUserId: "user-a",
      role: "admin",
    }),
    rosterPort: {
      list: vi.fn(async () => []),
      add: vi.fn(async () => ({ surveyorId: "8", version: 1, replayed: false })),
      setStatus: vi.fn(async () => ({
        surveyorId: "8",
        status: "disabled" as const,
        version: 2,
        replayed: false,
      })),
    },
    traceId: () => "trace-roster",
    hashCommand: async () => "hash-roster",
    ...overrides,
  };
}

function request(method: string, body?: unknown, key = "roster-key") {
  return new Request("http://localhost/api/organization/surveyors", {
    method,
    headers: {
      "content-type": "application/json",
      "idempotency-key": key,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe("Surveyor roster HTTP", () => {
  it("requires a verified actor for list", async () => {
    const response = await handleSurveyorRosterList(
      request("GET"),
      deps({ verifiedActorUserId: async () => null }),
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      code: "AUTHENTICATION_REQUIRED",
      traceId: "trace-roster",
    });
  });

  it("lists the verified actor's organization roster", async () => {
    const list = vi.fn(async () => [{
      id: "8",
      email: "field@example.com",
      status: "active" as const,
      version: 1,
    }]);
    const response = await handleSurveyorRosterList(
      request("GET"),
      deps({ rosterPort: { ...deps().rosterPort, list } }),
    );

    expect(response.status).toBe(200);
    expect(list).toHaveBeenCalledWith("user-a");
    await expect(response.json()).resolves.toMatchObject({
      surveyors: [{ id: "8", email: "field@example.com" }],
    });
  });

  it("rejects non-admin add without calling the port", async () => {
    const add = vi.fn();
    const response = await handleAddSurveyor(
      request("POST", { email: "field@example.com" }),
      deps({
        findActiveMembership: async () => ({
          organizationId: "7",
          actorUserId: "user-a",
          role: "sales",
        }),
        rosterPort: { ...deps().rosterPort, add },
      }),
    );

    expect(response.status).toBe(403);
    expect(add).not.toHaveBeenCalled();
  });

  it("normalizes email and supplies server-owned command fields", async () => {
    const add = vi.fn(async () => ({ surveyorId: "8", version: 1, replayed: false }));
    const response = await handleAddSurveyor(
      request("POST", { email: " Field@Example.COM " }),
      deps({ rosterPort: { ...deps().rosterPort, add } }),
    );

    expect(response.status).toBe(201);
    expect(add).toHaveBeenCalledWith({
      organizationId: "7",
      actorUserId: "user-a",
      email: "field@example.com",
      idempotencyKey: "roster-key",
      commandHash: "hash-roster",
      traceId: "trace-roster",
    });
  });

  it("requires expected version and a supported status", async () => {
    const setStatus = vi.fn();
    const response = await handleSetSurveyorStatus(
      request("PATCH", { status: "removed", expectedVersion: 0 }),
      "8",
      deps({ rosterPort: { ...deps().rosterPort, setStatus } }),
    );

    expect(response.status).toBe(400);
    expect(setStatus).not.toHaveBeenCalled();
  });
});
