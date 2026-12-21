import { handleProjectAssetRead } from "../../../../../../src/lib/projects/project-asset-read";
import { createProjectAssetReadServerDependencies } from "../../../../../../src/lib/projects/server-project-dependencies";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: Readonly<{ params: Promise<{ projectId: string; assetHash: string }> }>,
): Promise<Response> {
  const { projectId, assetHash } = await context.params;
  return handleProjectAssetRead(
    request,
    projectId,
    assetHash,
    await createProjectAssetReadServerDependencies(),
  );
}
