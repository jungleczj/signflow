import type { DatabaseFunctionExecutor } from "@signflow/ingest-worker";

import type { SourceSyncState } from "./sync-service";

type RpcResult = Readonly<{
  data: unknown;
  error: Readonly<{ message: string }> | null;
}>;

export type SupabaseRpcClientLike = Readonly<{
  rpc(
    functionName: string,
    arguments_: Readonly<Record<string, unknown>>,
  ): PromiseLike<RpcResult>;
}>;

type SourceSyncStateRow = Readonly<{
  source_definition_id: string | number;
  source_key: string;
  current_cursor: string | null;
  source_status: string;
  health_status: string;
}>;

export function createSupabaseSourcePort(client: SupabaseRpcClientLike) {
  const executeIngestion: DatabaseFunctionExecutor = async (
    _functionName,
    arguments_,
  ) => {
    const result = await client.rpc("ingest_source_page", arguments_);
    if (result.error) throw new Error("SOURCE_INGEST_RPC_FAILED");
    return Array.isArray(result.data) ? result.data : [];
  };

  return Object.freeze({
    async loadSourceStates(
      input: Readonly<{
        organizationId: string;
        actorUserId: string;
      }>,
    ): Promise<readonly SourceSyncState[]> {
      const result = await client.rpc("source_sync_state", {
        p_organization_id: input.organizationId,
        p_actor_user_id: input.actorUserId,
      });
      if (result.error) throw new Error("SOURCE_SYNC_STATE_FAILED");
      if (!Array.isArray(result.data) || !result.data.every(isStateRow)) {
        throw new Error("SOURCE_SYNC_STATE_INVALID");
      }
      return result.data.map((row) =>
        Object.freeze({
          sourceDefinitionId: String(row.source_definition_id),
          sourceKey: row.source_key,
          currentCursor: row.current_cursor,
        }),
      );
    },
    async recordSourceFailure(
      input: Readonly<{
        organizationId: string;
        actorUserId: string;
        sourceDefinitionId: string;
        sourceKey: string;
        errorCode: string;
        traceId: string;
      }>,
    ): Promise<void> {
      const result = await client.rpc("record_source_sync_failure", {
        p_organization_id: input.organizationId,
        p_actor_user_id: input.actorUserId,
        p_source_definition_id: input.sourceDefinitionId,
        p_source_key: input.sourceKey,
        p_error_code: input.errorCode,
        p_trace_id: input.traceId,
      });
      if (result.error) throw new Error("SOURCE_SYNC_FAILURE_RECORD_FAILED");
    },
    executeIngestion,
  });
}

function isStateRow(value: unknown): value is SourceSyncStateRow {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Partial<SourceSyncStateRow>;
  return (
    (typeof row.source_definition_id === "string" ||
      typeof row.source_definition_id === "number") &&
    typeof row.source_key === "string" &&
    row.source_key.length > 0 &&
    (row.current_cursor === null || typeof row.current_cursor === "string") &&
    row.source_status === "enabled" &&
    typeof row.health_status === "string"
  );
}
