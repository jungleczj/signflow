import {
  handleCleanupSessionRead,
  handleCleanupSessionCommand,
} from "../../../../../../src/lib/projects/cleanup-session-http";
import { createCleanupSessionServerDependencies } from "../../../../../../src/lib/projects/server-project-dependencies";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;
type Context = { params: Promise<{ projectId: string }> };
export async function GET(request: Request, context: Context) {
  const { projectId } = await context.params;
  try {
    return await handleCleanupSessionRead(
      request,
      projectId,
      await createCleanupSessionServerDependencies(),
    );
  } catch {
    return unavailable("GET");
  }
}
export async function POST(request: Request, context: Context) {
  const { projectId } = await context.params;
  try {
    return await handleCleanupSessionCommand(
      request,
      projectId,
      await createCleanupSessionServerDependencies(),
    );
  } catch {
    return unavailable("POST");
  }
}

function unavailable(operation: "GET" | "POST") {
  const traceId = crypto.randomUUID();
  try {
    console.error("cleanup.session.route_unavailable", {
      traceId,
      operation,
      stage: "server_request",
      errorCode: "CLEANUP_SERVER_UNAVAILABLE",
    });
  } catch {
    // Logging must not change the response.
  }
  return Response.json(
    { code: "CLEANUP_SERVER_UNAVAILABLE", traceId },
    {
      status: 500,
      headers: { "cache-control": "private, no-store" },
    },
  );
}
