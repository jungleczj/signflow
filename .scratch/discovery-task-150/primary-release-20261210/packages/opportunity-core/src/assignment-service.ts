import { sha256 } from "./hash";

type CommandBase = Readonly<{
  organizationId: string;
  opportunityId: string;
  actorUserId: string;
  expectedVersion: number;
  idempotencyKey: string;
  traceId: string;
}>;

export type AssignOpportunityCommand = CommandBase &
  Readonly<{ assigneeUserId: string }>;
export type SetNextActionCommand = CommandBase &
  Readonly<{ action: string; dueAt: string }>;
export type OpportunityOperationCommand =
  | AssignOpportunityCommand
  | SetNextActionCommand;
export type OpportunityOperationResult =
  | Readonly<{ status: "APPLIED"; version: number; replayed: boolean }>
  | Readonly<{
      status: "REJECTED";
      replayed: false;
      reason: "SUPPRESSED" | "IDEMPOTENCY_CONFLICT" | "VERSION_CONFLICT";
    }>;

export interface OpportunityOperationsPorts {
  isSuppressed(organizationId: string, opportunityId: string): Promise<boolean>;
  commit(
    command: OpportunityOperationCommand,
    fingerprint: string,
  ): Promise<
    | Readonly<{ status: "COMMITTED"; version: number }>
    | Readonly<{ status: "REPLAY"; version: number }>
    | Readonly<{ status: "CONFLICT" }>
    | Readonly<{ status: "VERSION_CONFLICT" }>
  >;
}

export async function assignOpportunity(
  command: AssignOpportunityCommand,
  ports: OpportunityOperationsPorts,
): Promise<OpportunityOperationResult> {
  validateBase(command);
  required(command.assigneeUserId, "ASSIGNEE_USER_ID_REQUIRED");
  return apply(command, ports);
}

export async function setNextAction(
  command: SetNextActionCommand,
  ports: OpportunityOperationsPorts,
): Promise<OpportunityOperationResult> {
  validateBase(command);
  required(command.action, "NEXT_ACTION_REQUIRED");
  if (!command.dueAt.endsWith("Z") || Number.isNaN(Date.parse(command.dueAt))) {
    throw new Error("NEXT_ACTION_DUE_AT_INVALID");
  }
  return apply(command, ports);
}

async function apply(
  command: OpportunityOperationCommand,
  ports: OpportunityOperationsPorts,
): Promise<OpportunityOperationResult> {
  if (await ports.isSuppressed(command.organizationId, command.opportunityId)) {
    return { status: "REJECTED", replayed: false, reason: "SUPPRESSED" };
  }
  const result = await ports.commit(command, sha256(command));
  if (result.status === "CONFLICT") {
    return {
      status: "REJECTED",
      replayed: false,
      reason: "IDEMPOTENCY_CONFLICT",
    };
  }
  if (result.status === "VERSION_CONFLICT") {
    return { status: "REJECTED", replayed: false, reason: "VERSION_CONFLICT" };
  }
  return {
    status: "APPLIED",
    version: result.version,
    replayed: result.status === "REPLAY",
  };
}

function validateBase(command: CommandBase): void {
  required(command.organizationId, "ORGANIZATION_ID_REQUIRED");
  required(command.opportunityId, "OPPORTUNITY_ID_REQUIRED");
  required(command.actorUserId, "ACTOR_USER_ID_REQUIRED");
  required(command.idempotencyKey, "IDEMPOTENCY_KEY_REQUIRED");
  required(command.traceId, "TRACE_ID_REQUIRED");
  if (
    !Number.isSafeInteger(command.expectedVersion) ||
    command.expectedVersion < 1
  ) {
    throw new Error("EXPECTED_VERSION_INVALID");
  }
}

function required(value: string, error: string): void {
  if (!value.trim()) throw new Error(error);
}
