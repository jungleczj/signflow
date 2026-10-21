import { readServerWorkspaceSession } from "../../../src/lib/auth/server-workspace-access";
import { ProjectWorkspaceScreen } from "./project-workspace";

export default async function ProjectWorkspacePage({
  params,
}: Readonly<{ params: Promise<{ projectId: string }> }>) {
  const [{ projectId }, session] = await Promise.all([
    params,
    readServerWorkspaceSession(),
  ]);
  return (
    <ProjectWorkspaceScreen
      projectId={projectId}
      access={session.access}
      accountIdentity={session.account}
    />
  );
}
