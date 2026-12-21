import { redirect } from "next/navigation";
import { readServerWorkspaceSession } from "../../../src/lib/auth/server-workspace-access";
import { displayRole } from "../../../src/lib/auth/role-capabilities";
import { projectMockupsOverviewHref } from "../project-ui-model";
import { ProjectWorkspaceScreen } from "./project-workspace";

export default async function ProjectWorkspacePage({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ stage?: string | string[] }>;
}>) {
  const [{ projectId }, query] = await Promise.all([params, searchParams]);
  if (query.stage === "mockups") {
    redirect(projectMockupsOverviewHref(projectId));
  }

  const session = await readServerWorkspaceSession();
  return (
    <ProjectWorkspaceScreen
      key={projectId}
      projectId={projectId}
      access={session.access}
      accountIdentity={session.account}
      roleLabel={displayRole(session.role)}
    />
  );
}
