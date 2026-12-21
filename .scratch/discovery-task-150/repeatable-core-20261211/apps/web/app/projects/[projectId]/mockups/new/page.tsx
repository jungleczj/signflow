import { readServerWorkspaceSessionContext } from "../../../../../src/lib/auth/server-workspace-access";
import { displayRole } from "../../../../../src/lib/auth/role-capabilities";
import { preloadMockupWorkspace } from "../../../../../src/lib/projects/mockup-http";
import { createMockupServerDependencies } from "../../../../../src/lib/projects/server-project-dependencies";
import { MockupEditor } from "./mockup-editor";

export default async function NewMockupPage({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ signId?: string; photoId?: string }>;
}>) {
  const [{ projectId }, { signId = "", photoId = "" }, { session, identity }] =
    await Promise.all([
      params,
      searchParams,
      readServerWorkspaceSessionContext(),
    ]);
  const initialWorkspace = identity
    ? await createMockupServerDependencies(identity.supabase)
        .then((dependencies) =>
          preloadMockupWorkspace(projectId, signId, {
            ...dependencies,
            verifiedActorUserId: async () => identity.actorUserId,
          }),
        )
        .catch(() => null)
    : null;

  return (
    <MockupEditor
      key={projectId}
      projectId={projectId}
      signId={signId}
      photoId={photoId}
      access={session.access}
      accountIdentity={session.account}
      initialWorkspace={initialWorkspace}
      canGenerateMockups={session.capabilities?.generateMockups ?? true}
      roleLabel={displayRole(session.role)}
    />
  );
}
