import { handleMockupTextPreparation } from "../../../../../../src/lib/projects/mockup-text-prepare";
import { createMockupTextPreparationDependencies } from "../../../../../../src/lib/projects/mockup-text-prepare-server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function POST(
  request: Request,
  context: Readonly<{ params: Promise<{ projectId: string }> }>,
) {
  const { projectId } = await context.params;
  try {
    return await handleMockupTextPreparation(
      request,
      projectId,
      await createMockupTextPreparationDependencies(),
    );
  } catch {
    return Response.json(
      { code: "MOCKUP_TEXT_PREPARATION_UNAVAILABLE" },
      { status: 503, headers: { "cache-control": "private, no-store" } },
    );
  }
}
