import { handleProjectMapAssetRead } from "../../../../../../../src/lib/projects/project-map-assets";
import { createProjectMapAssetServerDependencies } from "../../../../../../../src/lib/projects/server-project-dependencies";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: Readonly<{
    params: Promise<{ projectId: string; mapId: string }>;
  }>,
): Promise<Response> {
  const { projectId, mapId } = await context.params;
  return handleProjectMapAssetRead(
    request,
    projectId,
    mapId,
    await createProjectMapAssetServerDependencies(),
  );
}
