import {
  handleDeleteProjectSign,
  handleUpdateProjectSign,
} from "../../../../../../src/lib/projects/project-http";
import { createProjectServerDependencies } from "../../../../../../src/lib/projects/server-project-dependencies";

export const dynamic = "force-dynamic";

type RouteContext = Readonly<{
  params: Promise<{ projectId: string; signId: string }>;
}>;

export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { projectId, signId } = await context.params;
  return handleUpdateProjectSign(
    request,
    projectId,
    signId,
    await createProjectServerDependencies(),
  );
}

export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { projectId, signId } = await context.params;
  return handleDeleteProjectSign(
    request,
    projectId,
    signId,
    await createProjectServerDependencies(),
  );
}
