import { handleUpsertProjectSignPlacement } from "../../../../../../../src/lib/projects/project-http";
import { createProjectServerDependencies } from "../../../../../../../src/lib/projects/server-project-dependencies";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: Readonly<{ params: Promise<{ projectId: string; signId: string }> }>,
): Promise<Response> {
  const { projectId, signId } = await context.params;
  return handleUpsertProjectSignPlacement(
    request,
    projectId,
    signId,
    await createProjectServerDependencies(),
  );
}
