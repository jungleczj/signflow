/**
 * Single source of truth for what each organization role can do.
 *
 * These capabilities mirror the server-side authorization rules that already
 * exist in Supabase RLS and RPCs. They are used to drive UI (hide/disable
 * entry points and show the real role); the server remains the authority and
 * enforces the same rules. The client never decides authorization on its own.
 *
 * Server rules mirrored here:
 *   - member management RPCs (invite/role/remove) + organizations_update:
 *       owner, admin                     (02_authorization.sql, 148_*)
 *   - billing cancellation: owner only   (api/billing/portal-session)
 *   - mockup generation RPCs:
 *       owner, admin, sales, estimator, designer, surveyor  (viewer excluded)
 *   - projects / opportunities / signing: any active member (RLS only)
 */

export const ORGANIZATION_ROLES = [
  "owner",
  "admin",
  "sales",
  "estimator",
  "designer",
  "surveyor",
  "viewer",
] as const;

export type OrganizationRole = (typeof ORGANIZATION_ROLES)[number];

export const CAPABILITY_KEYS = [
  "manageMembers",
  "manageOrganization",
  "manageBilling",
  "generateMockups",
  "createProjects",
  "reviewOpportunities",
  "viewProjects",
] as const;

export type CapabilityKey = (typeof CAPABILITY_KEYS)[number];
export type Capabilities = Readonly<Record<CapabilityKey, boolean>>;

const OWNER_ADMIN: readonly OrganizationRole[] = ["owner", "admin"];
const OWNER_ONLY: readonly OrganizationRole[] = ["owner"];
const NON_VIEWER: readonly OrganizationRole[] = [
  "owner",
  "admin",
  "sales",
  "estimator",
  "designer",
  "surveyor",
];
const ALL_MEMBERS: readonly OrganizationRole[] = ORGANIZATION_ROLES;

const CAPABILITY_ROLES: Readonly<Record<CapabilityKey, readonly OrganizationRole[]>> = {
  manageMembers: OWNER_ADMIN,
  manageOrganization: OWNER_ADMIN,
  manageBilling: OWNER_ONLY,
  generateMockups: NON_VIEWER,
  createProjects: ALL_MEMBERS,
  reviewOpportunities: ALL_MEMBERS,
  viewProjects: ALL_MEMBERS,
};

export function isOrganizationRole(value: unknown): value is OrganizationRole {
  return (
    typeof value === "string" &&
    (ORGANIZATION_ROLES as readonly string[]).includes(value)
  );
}

/** Capabilities for a known role. Unknown roles fall back to viewer (least privilege). */
export function capabilitiesForRole(role: unknown): Capabilities {
  const safeRole = isOrganizationRole(role) ? role : "viewer";
  const result = {} as Record<CapabilityKey, boolean>;
  for (const key of CAPABILITY_KEYS) {
    result[key] = (CAPABILITY_ROLES[key] as readonly string[]).includes(safeRole);
  }
  return result;
}

export function displayRole(role: unknown): string {
  return isOrganizationRole(role)
    ? role.charAt(0).toUpperCase() + role.slice(1)
    : "Member";
}
