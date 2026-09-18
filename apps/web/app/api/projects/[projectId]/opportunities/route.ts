import { handleProjectOpportunityLink } from "../../../../../src/lib/projects/project-http";
import { createProjectServerDependencies } from "../../../../../src/lib/projects/server-project-dependencies";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: Readonly<{ params: Promise<{ projectId: string }> }>,
): Promise<Response> {
  const { projectId } = await context.params;
  return handleProjectOpportunityLink(
    request,
    projectId,
    "link",
    await createProjectServerDependencies(),
  );
}

export async function DELETE(
  request: Request,
  context: Readonly<{ params: Promise<{ projectId: string }> }>,
): Promise<Response> {
  const { projectId } = await context.params;
  return handleProjectOpportunityLink(
    request,
    projectId,
    "unlink",
    await createProjectServerDependencies(),
  );
}
