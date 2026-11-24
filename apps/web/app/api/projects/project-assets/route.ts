import { handleProjectAssetUpload } from "../../../../src/lib/projects/project-assets";
import { createProjectAssetServerDependencies } from "../../../../src/lib/projects/server-project-dependencies";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request): Promise<Response> {
  return handleProjectAssetUpload(
    request,
    await createProjectAssetServerDependencies(),
  );
}
