import {
  assembleOpportunityWorkspace,
  type ActiveMembershipRow,
  type OpportunityApiRow,
  type OpportunityEvidenceApiRow,
  type OpportunityWorkspaceReadModel,
  type SourceHealthApiRow,
} from "./read-model";

export type OpportunityWorkspaceCursor = Readonly<{
  createdAt: string;
  id: string;
}>;

export interface OpportunityQueryPort {
  loadWorkspace?(
    actorUserId: string,
    limit: number,
    cursor?: OpportunityWorkspaceCursor | null,
  ): Promise<
    Readonly<{
      organization: ActiveMembershipRow;
      opportunities: readonly OpportunityApiRow[];
      evidence: readonly OpportunityEvidenceApiRow[];
      sourceHealth: readonly SourceHealthApiRow[];
      nextCursor?: OpportunityWorkspaceCursor | null;
    }>
  >;
  findActiveMembership(
    actorUserId: string,
  ): Promise<ActiveMembershipRow | null>;
  listOpportunities(
    organizationId: string,
    limit: number,
  ): Promise<readonly OpportunityApiRow[]>;
  loadDiscoveryEvidence?(
    organizationId: string,
    opportunityIds: readonly string[],
  ): Promise<readonly OpportunityEvidenceApiRow[]>;
  listEvidence(
    organizationId: string,
    opportunityIds: readonly string[],
  ): Promise<readonly OpportunityEvidenceApiRow[]>;
  listSourceHealth(
    organizationId: string,
  ): Promise<readonly SourceHealthApiRow[]>;
}

export class OpportunityAccessDeniedError extends Error {
  readonly code = "OPPORTUNITY_ACCESS_DENIED";

  constructor() {
    super("An active organization membership is required.");
    this.name = "OpportunityAccessDeniedError";
  }
}

export class OpportunityProjectionIntegrityError extends Error {
  readonly code = "OPPORTUNITY_PROJECTION_INTEGRITY_FAILED";

  constructor(resource: string, organizationId: string) {
    super(`${resource} returned a row outside organization ${organizationId}`);
    this.name = "OpportunityProjectionIntegrityError";
  }
}

export type OpportunityWorkspaceState =
  | "READY"
  | "EMPTY"
  | "SOURCE_DISABLED"
  | "SOURCE_DEGRADED";

export async function loadOpportunityWorkspace(
  port: OpportunityQueryPort,
  actorUserId: string,
  limit: number,
  cursor: OpportunityWorkspaceCursor | null = null,
): Promise<
  Readonly<{
    state: OpportunityWorkspaceState;
    workspace: OpportunityWorkspaceReadModel;
    nextCursor: OpportunityWorkspaceCursor | null;
  }>
> {
  if (port.loadWorkspace) {
    const projection = await port.loadWorkspace(actorUserId, limit, cursor);
    if (projection.organization.user_id !== actorUserId) {
      throw new OpportunityAccessDeniedError();
    }
    const organizationId = String(projection.organization.organization_id);
    assertOrganizationRows(
      "opportunities",
      organizationId,
      projection.opportunities,
    );
    assertOrganizationRows("evidence", organizationId, projection.evidence);
    assertOrganizationRows(
      "source_health",
      organizationId,
      projection.sourceHealth,
    );
    const opportunityIds = new Set(
      projection.opportunities.map(({ id }) => String(id)),
    );
    if (
      projection.evidence.some(
        ({ opportunity_id }) => !opportunityIds.has(String(opportunity_id)),
      )
    ) {
      throw new OpportunityProjectionIntegrityError("evidence", organizationId);
    }
    const workspace = assembleOpportunityWorkspace({
      organization: projection.organization,
      opportunities: projection.opportunities,
      evidence: projection.evidence,
      sourceHealth: projection.sourceHealth,
    });
    return Object.freeze({
      state: deriveState(projection.opportunities, projection.sourceHealth),
      workspace,
      nextCursor: projection.nextCursor ?? null,
    });
  }

  const organization = await port.findActiveMembership(actorUserId);
  if (!organization || organization.user_id !== actorUserId) {
    throw new OpportunityAccessDeniedError();
  }

  const organizationId = String(organization.organization_id);
  const [opportunities, sourceHealth] = await Promise.all([
    port.listOpportunities(organizationId, limit),
    port.listSourceHealth(organizationId),
  ]);
  assertOrganizationRows("opportunities", organizationId, opportunities);
  assertOrganizationRows("source_health", organizationId, sourceHealth);
  const opportunityIds = opportunities.map(({ id }) => String(id));
  const evidence = opportunityIds.length
    ? await port.listEvidence(organizationId, opportunityIds)
    : [];
  assertOrganizationRows("evidence", organizationId, evidence);
  if (
    evidence.some(
      ({ opportunity_id }) => !opportunityIds.includes(String(opportunity_id)),
    )
  ) {
    throw new OpportunityProjectionIntegrityError("evidence", organizationId);
  }
  const workspace = assembleOpportunityWorkspace({
    organization,
    opportunities,
    evidence,
    sourceHealth,
  });

  return Object.freeze({
    state: deriveState(opportunities, sourceHealth),
    workspace,
    nextCursor: null,
  });
}

function assertOrganizationRows(
  resource: string,
  organizationId: string,
  rows: readonly Readonly<{ organization_id: number | string }>[],
): void {
  if (rows.some((row) => String(row.organization_id) !== organizationId)) {
    throw new OpportunityProjectionIntegrityError(resource, organizationId);
  }
}

function deriveState(
  opportunities: readonly OpportunityApiRow[],
  sourceHealth: readonly SourceHealthApiRow[],
): OpportunityWorkspaceState {
  if (
    sourceHealth.length > 0 &&
    sourceHealth.every(({ source_status }) => source_status !== "enabled")
  ) {
    return "SOURCE_DISABLED";
  }
  if (
    sourceHealth.some(
      ({ status, source_status }) =>
        source_status === "enabled" &&
        (status === "DEGRADED" || status === "QUARANTINED"),
    )
  ) {
    return "SOURCE_DEGRADED";
  }
  return opportunities.length ? "READY" : "EMPTY";
}
