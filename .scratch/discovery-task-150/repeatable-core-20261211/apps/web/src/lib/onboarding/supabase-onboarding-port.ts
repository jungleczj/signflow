import type { OrganizationBootstrapCommand } from "./onboarding-http";

type RpcResult = Readonly<{
  data: unknown;
  error: Readonly<{ message: string }> | null;
}>;

export type SupabaseOnboardingClientLike = Readonly<{
  rpc(
    functionName: string,
    arguments_: Readonly<Record<string, unknown>>,
  ): PromiseLike<RpcResult>;
}>;

export function createSupabaseOrganizationBootstrapPort(
  client: SupabaseOnboardingClientLike,
) {
  return async (command: OrganizationBootstrapCommand) => {
    const result = await client.rpc("bootstrap_organization", {
      p_actor_user_id: command.actorUserId,
      p_name: command.name,
      p_slug: command.slug,
      p_timezone: command.timezone,
      p_idempotency_key: command.idempotencyKey,
      p_command_hash: command.commandHash,
      p_trace_id: command.traceId,
    });
    const rows = Array.isArray(result.data) ? result.data : [];
    const row = rows[0];
    if (result.error || !isBootstrapRow(row) || rows.length !== 1) {
      throw new Error("ORGANIZATION_BOOTSTRAP_RPC_FAILED");
    }
    return Object.freeze({
      organizationId: String(row.organization_id),
      organizationName: row.organization_name,
      replayed: row.replayed,
    });
  };
}

function isBootstrapRow(value: unknown): value is Readonly<{
  organization_id: string | number;
  organization_name: string;
  replayed: boolean;
}> {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    (typeof row.organization_id === "string" ||
      typeof row.organization_id === "number") &&
    typeof row.organization_name === "string" &&
    row.organization_name.length > 0 &&
    typeof row.replayed === "boolean"
  );
}
