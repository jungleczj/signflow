import { handleLegacyCleanup } from "../../../../../../src/lib/projects/cleanup-session-http";
import { createCleanupSessionServerDependencies } from "../../../../../../src/lib/projects/server-project-dependencies";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: Readonly<{ params: Promise<{ projectId: string }> }>,
): Promise<Response> {
  const { projectId } = await context.params;
  return handleLegacyCleanup(
    request,
    projectId,
    await createCleanupSessionServerDependencies(),
  );
}
