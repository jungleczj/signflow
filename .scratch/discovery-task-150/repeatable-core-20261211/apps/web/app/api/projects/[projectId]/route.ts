import {
  handleProjectDetail,
  handleUpdateProjectDetails,
} from "../../../../src/lib/projects/project-http";
import { createProjectServerDependencies } from "../../../../src/lib/projects/server-project-dependencies";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: Readonly<{ params: Promise<{ projectId: string }> }>,
): Promise<Response> {
  const { projectId } = await context.params;
  return handleProjectDetail(
    request,
    projectId,
    await createProjectServerDependencies(),
  );
}

export async function PATCH(
  request: Request,
  context: Readonly<{ params: Promise<{ projectId: string }> }>,
): Promise<Response> {
  const { projectId } = await context.params;
  return handleUpdateProjectDetails(
    request,
    projectId,
    await createProjectServerDependencies(),
  );
}
