import { handleRenderAssetUpload } from "../../../../../src/lib/projects/render-asset-upload";
import { createRenderAssetServerDependencies } from "../../../../../src/lib/projects/server-project-dependencies";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  return handleRenderAssetUpload(
    request,
    await createRenderAssetServerDependencies(),
  );
}
