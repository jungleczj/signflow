import { sha256 } from "./hash";

export type SuppressEntityCommand = Readonly<{
  organizationId: string;
  entityId: string;
  actorUserId: string;
  reason: string;
  idempotencyKey: string;
  traceId: string;
}>;

export interface SuppressionPorts {
  commit(
    command: SuppressEntityCommand,
    fingerprint: string,
  ): Promise<Readonly<{ status: "COMMITTED" | "REPLAY" | "CONFLICT" }>>;
}

export async function suppressEntity(
  command: SuppressEntityCommand,
  ports: SuppressionPorts,
) {
  for (const [value, error] of [
    [command.organizationId, "ORGANIZATION_ID_REQUIRED"],
    [command.entityId, "ENTITY_ID_REQUIRED"],
    [command.actorUserId, "ACTOR_USER_ID_REQUIRED"],
    [command.reason, "SUPPRESSION_REASON_REQUIRED"],
    [command.idempotencyKey, "IDEMPOTENCY_KEY_REQUIRED"],
    [command.traceId, "TRACE_ID_REQUIRED"],
  ] as const) {
    if (!value.trim()) throw new Error(error);
  }
  const result = await ports.commit(command, sha256(command));
  if (result.status === "CONFLICT") {
    return {
      status: "REJECTED",
      replayed: false,
      reason: "IDEMPOTENCY_CONFLICT",
    } as const;
  }
  return { status: "APPLIED", replayed: result.status === "REPLAY" } as const;
}
