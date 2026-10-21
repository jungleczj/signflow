import { handleProjectMapAssetUpload } from "../../../../src/lib/projects/project-map-assets";
import { createProjectMapAssetServerDependencies } from "../../../../src/lib/projects/server-project-dependencies";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  return handleProjectMapAssetUpload(
    request,
    await createProjectMapAssetServerDependencies(),
  );
}
