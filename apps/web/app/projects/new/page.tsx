import { readServerWorkspaceSession } from "../../../src/lib/auth/server-workspace-access";
import { NewProjectForm } from "./new-project-form";

export default async function NewProjectPage() {
  const session = await readServerWorkspaceSession();
  return <NewProjectForm access={session.access} accountIdentity={session.account} />;
}
