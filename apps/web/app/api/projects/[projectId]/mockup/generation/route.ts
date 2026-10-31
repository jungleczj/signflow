import {
  handleMockupGenerationRead,
  handleMockupGenerationStart,
} from "../../../../../../src/lib/projects/mockup-generation-http";
import { createMockupGenerationServerDependencies } from "../../../../../../src/lib/projects/mockup-generation-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

type Context = Readonly<{ params: Promise<{ projectId: string }> }>;

export async function POST(
  request: Request,
  context: Context,
): Promise<Response> {
  const { projectId } = await context.params;
  try {
    return await handleMockupGenerationStart(
      request,
      projectId,
      await createMockupGenerationServerDependencies(),
    );
  } catch {
    return Response.json(
      { code: "MOCKUP_SERVER_UNAVAILABLE", traceId: crypto.randomUUID() },
      { status: 500, headers: { "cache-control": "private, no-store" } },
    );
  }
}

export async function GET(
  request: Request,
  context: Context,
): Promise<Response> {
  const { projectId } = await context.params;
  try {
    return await handleMockupGenerationRead(
      request,
      projectId,
      await createMockupGenerationServerDependencies(),
    );
  } catch {
    return Response.json(
      { code: "MOCKUP_SERVER_UNAVAILABLE", traceId: crypto.randomUUID() },
      { status: 500, headers: { "cache-control": "private, no-store" } },
    );
  }
}
