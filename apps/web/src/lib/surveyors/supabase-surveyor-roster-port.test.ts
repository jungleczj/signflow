import { describe, expect, it, vi } from "vitest";

import { SurveyorRosterDatabaseError } from "./surveyor-roster-http";
import { createSupabaseSurveyorRosterPort } from "./supabase-surveyor-roster-port";

describe("createSupabaseSurveyorRosterPort", () => {
  it("loads and validates roster entries", async () => {
    const rpc = vi.fn(async () => ({
      data: [{ id: "8", email: "field@example.com", status: "active", version: 1 }],
      error: null,
    }));
    const port = createSupabaseSurveyorRosterPort({ rpc });

    await expect(port.list("user-a")).resolves.toEqual([
      { id: "8", email: "field@example.com", status: "active", version: 1 },
    ]);
    expect(rpc).toHaveBeenCalledWith("organization_surveyors", {
      p_actor_user_id: "user-a",
    });
  });

  it("calls add with exact server-owned arguments", async () => {
    const rpc = vi.fn(async () => ({
      data: [{ surveyor_id: 8, resulting_version: 1, replayed: false }],
      error: null,
    }));
    const port = createSupabaseSurveyorRosterPort({ rpc });

    await expect(port.add({
      organizationId: "7",
      actorUserId: "user-a",
      email: "field@example.com",
      idempotencyKey: "key-a",
      commandHash: "hash-a",
      traceId: "trace-a",
    })).resolves.toEqual({ surveyorId: "8", version: 1, replayed: false });
    expect(rpc).toHaveBeenCalledWith("add_organization_surveyor", {
      p_organization_id: "7",
      p_actor_user_id: "user-a",
      p_email: "field@example.com",
      p_idempotency_key: "key-a",
      p_command_hash: "hash-a",
      p_trace_id: "trace-a",
    });
  });

  it("calls status mutation and preserves database failures", async () => {
    const rpc = vi.fn(async () => ({
      data: null,
      error: { code: "40001", message: "VERSION_CONFLICT" },
    }));
    const port = createSupabaseSurveyorRosterPort({ rpc });

    await expect(port.setStatus({
      organizationId: "7",
      actorUserId: "user-a",
      surveyorId: "8",
      expectedVersion: 2,
      status: "disabled",
      idempotencyKey: "key-b",
      commandHash: "hash-b",
      traceId: "trace-b",
    })).rejects.toMatchObject({
      databaseCode: "40001",
      databaseMessage: "VERSION_CONFLICT",
    } satisfies Partial<SurveyorRosterDatabaseError>);
    expect(rpc).toHaveBeenCalledWith("set_organization_surveyor_status", {
      p_organization_id: "7",
      p_actor_user_id: "user-a",
      p_surveyor_id: "8",
      p_expected_version: 2,
      p_status: "disabled",
      p_idempotency_key: "key-b",
      p_command_hash: "hash-b",
      p_trace_id: "trace-b",
    });
  });
});
