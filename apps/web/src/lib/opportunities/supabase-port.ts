import type {
  ActiveMembershipRow,
  OpportunityApiRow,
  OpportunityEvidenceApiRow,
  SourceHealthApiRow,
} from "./read-model";
import type {
  OpportunityQueryPort,
  OpportunityWorkspaceCursor,
} from "./query-service";

type QueryError = Readonly<{ message: string }>;
type QueryResult = Readonly<{ data: unknown; error: QueryError | null }>;
type RpcResult = Readonly<{ data: unknown; error: QueryError | null }>;

export interface SupabaseQueryBuilderLike extends PromiseLike<QueryResult> {
  select(columns: string): SupabaseQueryBuilderLike;
  eq(column: string, value: unknown): SupabaseQueryBuilderLike;
  in(column: string, values: readonly string[]): SupabaseQueryBuilderLike;
  order(column: string): SupabaseQueryBuilderLike;
  limit(value: number): SupabaseQueryBuilderLike;
  maybeSingle(): PromiseLike<QueryResult>;
}

export type SupabaseDataApiClientLike = Readonly<{
  from(table: string): SupabaseQueryBuilderLike;
  rpc(
    functionName: string,
    arguments_: Readonly<Record<string, unknown>>,
  ): PromiseLike<RpcResult>;
}>;

export class OpportunityQueryFailedError extends Error {
  readonly code = "OPPORTUNITY_QUERY_FAILED";

  constructor(
    readonly resource: string,
    message: string,
  ) {
    super(`${resource}: ${message}`);
    this.name = "OpportunityQueryFailedError";
  }
}

type WorkspaceProjection = Readonly<{
  organization: ActiveMembershipRow;
  opportunities: readonly OpportunityApiRow[];
  evidence: readonly OpportunityEvidenceApiRow[];
  sourceHealth: readonly SourceHealthApiRow[];
  nextCursor: OpportunityWorkspaceCursor | null;
}>;

type WorkspaceCacheEntry = Readonly<{
  expiresAt: number;
  value: Promise<WorkspaceProjection>;
}>;

const workspaceCache = new Map<string, WorkspaceCacheEntry>();

export function createSupabaseOpportunityQueryPort(
  client: SupabaseDataApiClientLike,
  options: Readonly<{
    cacheNamespace?: string;
    cacheTtlMs?: number;
    now?: () => number;
  }> = {},
): OpportunityQueryPort {
  const cacheNamespace = options.cacheNamespace ?? "opportunity-workspace";
  const cacheTtlMs = options.cacheTtlMs ?? 30_000;
  const now = options.now ?? Date.now;
  return {
    async loadWorkspace(actorUserId, limit, cursor = null) {
      const cacheKey = `${cacheNamespace}:${actorUserId}:${limit}:${cursor?.createdAt ?? "first"}:${cursor?.id ?? "first"}`;
      const cached = workspaceCache.get(cacheKey);
      if (cached && cached.expiresAt > now()) return cached.value;

      const value = loadWorkspaceRpc(client, actorUserId, limit, cursor).catch(
        (error) => {
          if (workspaceCache.get(cacheKey)?.value === value) {
            workspaceCache.delete(cacheKey);
          }
          throw error;
        },
      );
      workspaceCache.set(cacheKey, {
        expiresAt: now() + cacheTtlMs,
        value,
      });
      return value;
    },
    async findActiveMembership(actorUserId) {
      const result = await client
        .from("active_memberships")
        .select("*")
        .eq("user_id", actorUserId)
        .eq("status", "active")
        .order("organization_id")
        .limit(1)
        .maybeSingle();
      return oneOrNull<ActiveMembershipRow>("active_memberships", result);
    },

    async listOpportunities(organizationId, limit) {
      const result = await client
        .from("opportunities")
        .select("*")
        .eq("organization_id", organizationId)
        .order("updated_at")
        .limit(limit);
      return rows<OpportunityApiRow>("opportunities", result);
    },

    async loadDiscoveryEvidence(organizationId, opportunityIds) {
      const result = await client
        .from("opportunity_evidence")
        .select(
          "organization_id,opportunity_id,signal_id,signal_type,business_name,source_key,source_provider,source_record_id,source_url,observed_at,effective_at,raw_hash,license_decision,license_url,address_line_1,city,state,postal_code,latitude,longitude,evidence,linked_at",
        )
        .eq("organization_id", organizationId)
        .in("opportunity_id", opportunityIds)
        .order("observed_at");
      return rows<OpportunityEvidenceApiRow>("opportunity_evidence", result);
    },
    async listEvidence(organizationId, opportunityIds) {
      const result = await client
        .from("opportunity_evidence")
        .select(
          "organization_id,opportunity_id,signal_id,source_key,source_provider,source_record_id,source_url,observed_at,raw_hash,license_decision,license_url",
        )
        .eq("organization_id", organizationId)
        .in("opportunity_id", opportunityIds)
        .order("observed_at");
      return rows<OpportunityEvidenceApiRow>("opportunity_evidence", result);
    },

    async listSourceHealth(organizationId) {
      const result = await client
        .from("source_health")
        .select("*")
        .eq("organization_id", organizationId)
        .order("source_key");
      return rows<SourceHealthApiRow>("source_health", result);
    },
  };
}

async function loadWorkspaceRpc(
  client: SupabaseDataApiClientLike,
  actorUserId: string,
  limit: number,
  cursor: OpportunityWorkspaceCursor | null,
): Promise<WorkspaceProjection> {
  const result = await client.rpc("opportunity_workspace_page", {
    p_actor_user_id: actorUserId,
    p_limit: limit,
    p_after_created_at: cursor?.createdAt ?? null,
    p_after_id: cursor?.id ?? null,
  });
  throwOnError("opportunity_workspace_page", result.error);
  const rows = Array.isArray(result.data) ? result.data : [];
  const row = rows[0];
  if (rows.length !== 1 || !isWorkspaceRpcRow(row)) {
    throw new OpportunityQueryFailedError(
      "opportunity_workspace_page",
      "invalid response",
    );
  }
  return Object.freeze({
    organization: row.membership as ActiveMembershipRow,
    opportunities: row.opportunities as OpportunityApiRow[],
    evidence: row.evidence as OpportunityEvidenceApiRow[],
    sourceHealth: row.source_health as SourceHealthApiRow[],
    nextCursor: readCursor(row.next_cursor),
  });
}

function isWorkspaceRpcRow(value: unknown): value is Readonly<{
  membership: Record<string, unknown>;
  opportunities: unknown[];
  evidence: unknown[];
  source_health: unknown[];
  next_cursor: unknown;
}> {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.membership === "object" &&
    row.membership !== null &&
    !Array.isArray(row.membership) &&
    Array.isArray(row.opportunities) &&
    Array.isArray(row.evidence) &&
    Array.isArray(row.source_health) &&
    (row.next_cursor === null || isCursor(row.next_cursor))
  );
}

function readCursor(value: unknown): OpportunityWorkspaceCursor | null {
  return isCursor(value)
    ? Object.freeze({ createdAt: value.createdAt, id: value.id })
    : null;
}

function isCursor(
  value: unknown,
): value is Readonly<{ createdAt: string; id: string }> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const cursor = value as Record<string, unknown>;
  return typeof cursor.createdAt === "string" && typeof cursor.id === "string";
}

function rows<T>(resource: string, result: QueryResult): readonly T[] {
  throwOnError(resource, result.error);
  return Array.isArray(result.data) ? (result.data as T[]) : [];
}

function oneOrNull<T>(resource: string, result: QueryResult): T | null {
  throwOnError(resource, result.error);
  return result.data === null ? null : (result.data as T);
}

function throwOnError(resource: string, error: QueryError | null): void {
  if (error) throw new OpportunityQueryFailedError(resource, error.message);
}
