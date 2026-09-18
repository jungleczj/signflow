export type ProjectOpportunityLinkAction = "LINK" | "UNLINK";

export type ProjectOpportunityLinkCommand = Readonly<{
  organizationId: string;
  actorUserId: string;
  projectId: string;
  opportunityId: string;
  expectedVersion: number;
  idempotencyKey: string;
  commandHash: string;
  traceId: string;
}>;

export type ProjectOpportunityLinkState = Readonly<{
  opportunityId: string;
  linked: boolean;
}>;

export type ProjectOpportunityLinkResult = Readonly<{
  projectId: string;
  opportunityId: string;
  resultingVersion: number;
  replayed: boolean;
  audit: Readonly<{
    actorUserId: string;
    occurredAt: string;
    before: ProjectOpportunityLinkState;
    after: ProjectOpportunityLinkState;
  }>;
}>;

export type ProjectOpportunityLinkPort = Readonly<{
  linkAtomically: (
    command: ProjectOpportunityLinkCommand,
  ) => Promise<ProjectOpportunityLinkResult>;
  unlinkAtomically: (
    command: ProjectOpportunityLinkCommand,
  ) => Promise<ProjectOpportunityLinkResult>;
}>;

export class ProjectOpportunityLinkError extends Error {
  constructor(
    readonly code:
      | "PROJECT_LINK_COMMAND_INVALID"
      | "PROJECT_LINK_RESULT_INVALID"
      | "PROJECT_IDENTITY_CHANGED",
  ) {
    super(code);
    this.name = "ProjectOpportunityLinkError";
  }
}

export function linkOpportunity(
  command: ProjectOpportunityLinkCommand,
  port: ProjectOpportunityLinkPort,
): Promise<ProjectOpportunityLinkResult> {
  return execute("LINK", command, port.linkAtomically);
}

export function unlinkOpportunity(
  command: ProjectOpportunityLinkCommand,
  port: ProjectOpportunityLinkPort,
): Promise<ProjectOpportunityLinkResult> {
  return execute("UNLINK", command, port.unlinkAtomically);
}

async function execute(
  action: ProjectOpportunityLinkAction,
  command: ProjectOpportunityLinkCommand,
  persist: ProjectOpportunityLinkPort["linkAtomically"],
): Promise<ProjectOpportunityLinkResult> {
  validateCommand(command);
  const result = await persist(command);
  if (result.projectId !== command.projectId) {
    throw new ProjectOpportunityLinkError("PROJECT_IDENTITY_CHANGED");
  }
  const beforeLinked = action === "UNLINK";
  if (
    result.opportunityId !== command.opportunityId ||
    !Number.isSafeInteger(result.resultingVersion) ||
    result.resultingVersion <= command.expectedVersion ||
    result.audit.actorUserId !== command.actorUserId ||
    Number.isNaN(Date.parse(result.audit.occurredAt)) ||
    result.audit.before.opportunityId !== command.opportunityId ||
    result.audit.after.opportunityId !== command.opportunityId ||
    result.audit.before.linked !== beforeLinked ||
    result.audit.after.linked === beforeLinked
  ) {
    throw new ProjectOpportunityLinkError("PROJECT_LINK_RESULT_INVALID");
  }
  return result;
}

function validateCommand(command: ProjectOpportunityLinkCommand): void {
  if (
    !nonBlank(command.organizationId) ||
    !nonBlank(command.actorUserId) ||
    !nonBlank(command.projectId) ||
    !nonBlank(command.opportunityId) ||
    !Number.isSafeInteger(command.expectedVersion) ||
    command.expectedVersion < 1 ||
    !nonBlank(command.idempotencyKey) ||
    !nonBlank(command.commandHash) ||
    !nonBlank(command.traceId)
  ) {
    throw new ProjectOpportunityLinkError("PROJECT_LINK_COMMAND_INVALID");
  }
}

function nonBlank(value: string): boolean {
  return value.trim().length > 0;
}
