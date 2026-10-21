import { describe, expect, it, vi } from "vitest";

import { createSupabaseSourcePort } from "./supabase-source-port";

describe("createSupabaseSourcePort", () => {
  it("loads only the server-authorized source sync state and preserves cursors", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [
        {
          source_definition_id: 7,
          source_key: "austin.sign_banner_permits",
          current_cursor: "cursor-7",
          source_status: "enabled",
          health_status: "HEALTHY",
        },
      ],
      error: null,
    });
    const port = createSupabaseSourcePort({ rpc });

    await expect(
      port.loadSourceStates({ organizationId: "42", actorUserId: "actor-1" }),
    ).resolves.toEqual([
      {
        sourceDefinitionId: "7",
        sourceKey: "austin.sign_banner_permits",
        currentCursor: "cursor-7",
      },
    ]);
    expect(rpc).toHaveBeenCalledWith("source_sync_state", {
      p_organization_id: "42",
      p_actor_user_id: "actor-1",
    });
  });

  it("executes ingestion through the authenticated API RPC", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [
        {
          logical_signals: 3,
          opportunities_created: 2,
          quarantined_count: 1,
          replayed: false,
        },
      ],
      error: null,
    });
    const port = createSupabaseSourcePort({ rpc });

    await expect(
      port.executeIngestion("private.ingest_and_materialize_source_page", {
        p_trace_id: "trace",
      }),
    ).resolves.toEqual([
      {
        logical_signals: 3,
        opportunities_created: 2,
        quarantined_count: 1,
        replayed: false,
      },
    ]);
    expect(rpc).toHaveBeenCalledWith("ingest_source_page", {
      p_trace_id: "trace",
    });
  });

  it("records a source failure through the authenticated API RPC", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    const port = createSupabaseSourcePort({ rpc });

    await expect(
      port.recordSourceFailure({
        organizationId: "42",
        actorUserId: "10000000-0000-4000-8000-000000000001",
        sourceDefinitionId: "7",
        sourceKey: "austin.sign_banner_permits",
        errorCode: "TimeoutError",
        traceId: "trace-root:1",
      }),
    ).resolves.toBeUndefined();
    expect(rpc).toHaveBeenCalledWith("record_source_sync_failure", {
      p_organization_id: "42",
      p_actor_user_id: "10000000-0000-4000-8000-000000000001",
      p_source_definition_id: "7",
      p_source_key: "austin.sign_banner_permits",
      p_error_code: "TimeoutError",
      p_trace_id: "trace-root:1",
    });
  });

  it("turns source failure RPC errors into an actionable failure", async () => {
    const port = createSupabaseSourcePort({
      rpc: async () => ({ data: null, error: { message: "denied" } }),
    });

    await expect(
      port.recordSourceFailure({
        organizationId: "42",
        actorUserId: "10000000-0000-4000-8000-000000000001",
        sourceDefinitionId: "7",
        sourceKey: "austin.sign_banner_permits",
        errorCode: "TimeoutError",
        traceId: "trace-root:1",
      }),
    ).rejects.toThrow("SOURCE_SYNC_FAILURE_RECORD_FAILED");
  });

  it("turns RPC errors and malformed state into actionable failures", async () => {
    const failing = createSupabaseSourcePort({
      rpc: async () => ({ data: null, error: { message: "denied" } }),
    });
    await expect(
      failing.loadSourceStates({
        organizationId: "42",
        actorUserId: "actor-1",
      }),
    ).rejects.toThrow("SOURCE_SYNC_STATE_FAILED");

    const malformed = createSupabaseSourcePort({
      rpc: async () => ({ data: [{}], error: null }),
    });
    await expect(
      malformed.loadSourceStates({
        organizationId: "42",
        actorUserId: "actor-1",
      }),
    ).rejects.toThrow("SOURCE_SYNC_STATE_INVALID");
  });
});
