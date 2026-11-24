import {
  handleMockupGenerationRead,
  handleMockupGenerationStart,
} from "../../../../../../src/lib/projects/mockup-generation-http";
import {
  handleMockupGenerationArchive,
  handleMockupGenerationReviewAccept,
  handleMockupGenerationRestore,
} from "../../../../../../src/lib/projects/mockup-generation-lifecycle-http";
import { createMockupGenerationServerDependencies } from "../../../../../../src/lib/projects/mockup-generation-server";
import { createMockupGenerationLifecycleServerDependencies } from "../../../../../../src/lib/projects/mockup-generation-lifecycle-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

type Context = Readonly<{ params: Promise<{ projectId: string }> }>;

function serverUnavailableResponse(operation: string): Response {
  const traceId = crypto.randomUUID();
  console.error("mockup.generation.route", {
    traceId,
    operation,
    stage: "dependency_factory",
    status: "failed",
    code: "MOCKUP_SERVER_UNAVAILABLE",
  });
  return Response.json(
    { code: "MOCKUP_SERVER_UNAVAILABLE", traceId },
    {
      status: 500,
      headers: {
        "cache-control": "private, no-store",
        "x-trace-id": traceId,
      },
    },
  );
}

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
    return serverUnavailableResponse("start");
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
    return serverUnavailableResponse("read");
  }
}

export async function DELETE(
  request: Request,
  context: Context,
): Promise<Response> {
  const { projectId } = await context.params;
  try {
    return await handleMockupGenerationArchive(
      request,
      projectId,
      await createMockupGenerationLifecycleServerDependencies(),
    );
  } catch {
    return serverUnavailableResponse("archive");
  }
}

export async function PUT(
  request: Request,
  context: Context,
): Promise<Response> {
  const { projectId } = await context.params;
  try {
    return await handleMockupGenerationRestore(
      request,
      projectId,
      await createMockupGenerationLifecycleServerDependencies(),
    );
  } catch {
    return serverUnavailableResponse("restore");
  }
}

export async function PATCH(
  request: Request,
  context: Context,
): Promise<Response> {
  const { projectId } = await context.params;
  try {
    return await handleMockupGenerationReviewAccept(
      request,
      projectId,
      await createMockupGenerationLifecycleServerDependencies(),
    );
  } catch {
    return serverUnavailableResponse("accept_review");
  }
}
