import { createCleanupSessionServerDependencies } from "../../../../../../src/lib/projects/server-project-dependencies";
import {
  cleanupPreviewAvailable,
  createGeminiCleanupPreviewRefiner,
  createGeminiCleanupPreviewRunner,
} from "../../../../../../src/lib/projects/cleanup-preview";
import { handleCleanupPreview } from "../../../../../../src/lib/projects/cleanup-preview-http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

type Context = { params: Promise<{ projectId: string }> };

export async function POST(request: Request, context: Context) {
  const { projectId } = await context.params;
  const session = await createCleanupSessionServerDependencies();
  const available = cleanupPreviewAvailable(process.env);
  const runPreview = available
    ? createGeminiCleanupPreviewRunner(process.env)
    : async () => {
        throw new Error("CLEANUP_PREVIEW_DISABLED");
      };
  const runRefine = available
    ? createGeminiCleanupPreviewRefiner(process.env)
    : async () => {
        throw new Error("CLEANUP_PREVIEW_DISABLED");
      };
  return handleCleanupPreview(request, projectId, {
    previewAvailable: available,
    verifiedActorUserId: session.verifiedActorUserId,
    findActiveMembership: session.findActiveMembership,
    loadWorkspace: session.loadWorkspace,
    runPreview,
    runRefine,
  });
}
