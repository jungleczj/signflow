import type {
  ActiveOpportunityMembership,
  OpportunityCommandDependencies,
  OpportunityDetail,
  OpportunityOperationRpcResult,
  OpportunityReviewRpcResult,
} from "./command-http";

type ApiError = Readonly<{ message: string }>;
type ApiResult = Readonly<{ data: unknown; error: ApiError | null }>;

export interface SupabaseCommandQueryLike {
  select(columns: string): SupabaseCommandQueryLike;
  eq(column: string, value: unknown): SupabaseCommandQueryLike;
  limit(value: number): SupabaseCommandQueryLike;
  maybeSingle(): PromiseLike<ApiResult>;
}

export type SupabaseCommandClientLike = Readonly<{
  from(table: string): SupabaseCommandQueryLike;
  rpc(
    name: string,
    args: Readonly<Record<string, unknown>>,
  ): PromiseLike<ApiResult>;
}>;

type CommandPort = Pick<
  OpportunityCommandDependencies,
  | "findActiveMembership"
  | "loadDetail"
  | "executeReview"
  | "executeAssign"
  | "executeNextAction"
  | "executeSuppress"
>;

export function createSupabaseOpportunityCommandPort(
  client: SupabaseCommandClientLike,
): CommandPort {
  return {
    async findActiveMembership(actorUserId) {
      const result = await client
        .from("active_memberships")
        .select("*")
        .eq("user_id", actorUserId)
        .eq("status", "active")
        .limit(1)
        .maybeSingle();
      const row = oneOrNull<{
        organization_id: string | number;
        user_id: string;
        role: string;
      }>("active_memberships", result);
      if (!row) return null;
      return {
        organizationId: String(row.organization_id),
        actorUserId: row.user_id,
        role: row.role,
      } satisfies ActiveOpportunityMembership;
    },

    async loadDetail(input) {
      const result = await client
        .from("opportunities")
        .select("*")
        .eq("organization_id", input.organizationId)
        .eq("id", input.opportunityId)
        .limit(1)
        .maybeSingle();
      const row = oneOrNull<Record<string, unknown>>("opportunities", result);
      if (!row) return null;
      return {
        ...row,
        id: String(row.id),
        organizationId: String(row.organization_id),
        version: Number(row.version),
      } satisfies OpportunityDetail;
    },

    async executeReview(input) {
      const result = await client.rpc("review_opportunity", {
        p_organization_id: input.organizationId,
        p_opportunity_id: input.opportunityId,
        p_action: input.action,
        p_expected_version: input.expectedVersion,
        p_merge_target_opportunity_id: input.mergeTargetOpportunityId,
        p_reason: input.reason,
        p_idempotency_key: input.idempotencyKey,
        p_command_hash: input.commandHash,
        p_trace_id: input.traceId,
      });
      const row = first<{
        resulting_stage: string;
        resulting_version: number | string;
        replayed: boolean;
      }>("review_opportunity", result);
      return {
        resultingStage: row.resulting_stage,
        resultingVersion: Number(row.resulting_version),
        replayed: row.replayed,
      } satisfies OpportunityReviewRpcResult;
    },

    async executeAssign(input) {
      return operationResult(
        "assign_opportunity",
        await client.rpc("assign_opportunity", {
          p_organization_id: input.organizationId,
          p_opportunity_id: input.opportunityId,
          p_expected_version: input.expectedVersion,
          p_assignee_user_id: input.assigneeUserId,
          p_idempotency_key: input.idempotencyKey,
          p_command_hash: input.commandHash,
          p_trace_id: input.traceId,
        }),
      );
    },

    async executeNextAction(input) {
      return operationResult(
        "set_opportunity_next_action",
        await client.rpc("set_opportunity_next_action", {
          p_organization_id: input.organizationId,
          p_opportunity_id: input.opportunityId,
          p_expected_version: input.expectedVersion,
          p_next_action: input.nextAction,
          p_next_action_due_at: input.nextActionDueAt,
          p_idempotency_key: input.idempotencyKey,
          p_command_hash: input.commandHash,
          p_trace_id: input.traceId,
        }),
      );
    },

    async executeSuppress(input) {
      return operationResult(
        "suppress_opportunity",
        await client.rpc("suppress_opportunity", {
          p_organization_id: input.organizationId,
          p_opportunity_id: input.opportunityId,
          p_expected_version: input.expectedVersion,
          p_reason: input.reason,
          p_idempotency_key: input.idempotencyKey,
          p_command_hash: input.commandHash,
          p_trace_id: input.traceId,
        }),
      );
    },
  };
}

function operationResult(
  resource: string,
  result: ApiResult,
): OpportunityOperationRpcResult {
  const row = first<{ resulting_version: number | string; replayed: boolean }>(
    resource,
    result,
  );
  return {
    resultingVersion: Number(row.resulting_version),
    replayed: row.replayed,
  };
}

function first<T>(resource: string, result: ApiResult): T {
  throwOnError(resource, result.error);
  if (!Array.isArray(result.data) || !result.data[0])
    throw new Error(`${resource}: empty result`);
  return result.data[0] as T;
}
function oneOrNull<T>(resource: string, result: ApiResult): T | null {
  throwOnError(resource, result.error);
  return result.data === null ? null : (result.data as T);
}
function throwOnError(resource: string, error: ApiError | null): void {
  if (error) throw new Error(`${resource}: ${error.message}`);
}
