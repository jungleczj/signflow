export type TenantContext = Readonly<{
  organizationId: string;
  actorUserId: string;
  traceId: string;
}>;

export type OrganizationRole =
  | "owner"
  | "admin"
  | "sales"
  | "estimator"
  | "designer"
  | "surveyor"
  | "viewer";

export type ActiveMembership = Readonly<{
  organizationId: string;
  actorUserId: string;
  role: OrganizationRole;
}>;

export type ActiveMembershipRecord = ActiveMembership &
  Readonly<{ status: "active" | "disabled" }>;

export type ActiveMembershipGateway = Readonly<{
  getVerifiedActorUserId: () => Promise<string | null>;
  findActiveMembership: (
    input: Readonly<{
      organizationId: string;
      actorUserId: string;
    }>,
  ) => Promise<ActiveMembershipRecord | null>;
}>;

type SupabaseMembershipRow = Readonly<{
  organization_id: string | number;
  user_id: string;
  role: OrganizationRole;
  status: "active" | "disabled";
}>;

export class ActiveMembershipRequiredError extends Error {
  readonly code = "ACTIVE_MEMBERSHIP_REQUIRED";

  constructor(readonly traceId: string) {
    super("An active organization membership is required.");
    this.name = "ActiveMembershipRequiredError";
  }
}

export async function requireActiveMembership(
  context: TenantContext,
  gateway?: ActiveMembershipGateway,
): Promise<ActiveMembership> {
  const resolvedGateway = gateway ?? (await createSupabaseMembershipGateway());
  const verifiedActorUserId = await resolvedGateway.getVerifiedActorUserId();
  if (verifiedActorUserId !== context.actorUserId) {
    throw new ActiveMembershipRequiredError(context.traceId);
  }

  const membership = await resolvedGateway.findActiveMembership({
    organizationId: context.organizationId,
    actorUserId: verifiedActorUserId,
  });
  if (
    membership?.status !== "active" ||
    membership.organizationId !== context.organizationId ||
    membership.actorUserId !== verifiedActorUserId
  ) {
    throw new ActiveMembershipRequiredError(context.traceId);
  }

  return {
    organizationId: membership.organizationId,
    actorUserId: membership.actorUserId,
    role: membership.role,
  };
}

async function createSupabaseMembershipGateway(): Promise<ActiveMembershipGateway> {
  const supabase = await createServerSupabaseClient();

  return {
    async getVerifiedActorUserId() {
      const { data, error } = await supabase.auth.getClaims();
      if (error) {
        throw error;
      }
      return typeof data?.claims?.sub === "string" ? data.claims.sub : null;
    },
    async findActiveMembership({ organizationId, actorUserId }) {
      const { data, error } = await supabase
        .from("active_memberships")
        .select("organization_id, user_id, role, status")
        .eq("organization_id", organizationId)
        .eq("user_id", actorUserId)
        .eq("status", "active")
        .maybeSingle();
      if (error) {
        throw error;
      }
      if (!data) {
        return null;
      }

      const membership = data as SupabaseMembershipRow;
      return {
        organizationId: String(membership.organization_id),
        actorUserId: membership.user_id,
        role: membership.role,
        status: membership.status,
      };
    },
  };
}
import { createServerSupabaseClient } from "../supabase/server";
