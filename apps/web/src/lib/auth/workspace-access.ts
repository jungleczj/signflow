export type WorkspaceAccess =
  | "PUBLIC"
  | "SESSION_PENDING"
  | "SIGNED_IN_NO_WORKSPACE"
  | "MEMBER";

export type WorkspaceAccessGateway = Readonly<{
  hasSessionCredential: () => Promise<boolean>;
}>;

export async function resolveWorkspaceAccess(
  gateway: WorkspaceAccessGateway,
): Promise<WorkspaceAccess> {
  return (await gateway.hasSessionCredential())
    ? "SESSION_PENDING"
    : "PUBLIC";
}
