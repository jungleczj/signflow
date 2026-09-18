import { cookies } from "next/headers";

import { shouldStartOpportunityPreview } from "../../opportunities/preview-session";
import { ProjectWorkspaceScreen } from "./project-workspace";

export default async function ProjectWorkspacePage({
  params,
}: Readonly<{ params: Promise<{ projectId: string }> }>) {
  const [{ projectId }, cookieStore] = await Promise.all([params, cookies()]);
  return (
    <ProjectWorkspaceScreen
      projectId={projectId}
      preview={shouldStartOpportunityPreview(cookieStore.getAll())}
    />
  );
}
