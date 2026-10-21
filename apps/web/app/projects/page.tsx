import { readServerWorkspaceSession } from "../../src/lib/auth/server-workspace-access";
import { ProjectList } from "./project-list";

export default async function ProjectsPage() {
  const session = await readServerWorkspaceSession();
  return <ProjectList access={session.access} accountIdentity={session.account} />;
}
