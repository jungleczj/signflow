import {
  handleMockupCommand,
  handleMockupWorkspace,
} from "../../../../../src/lib/projects/mockup-http";
import { createMockupServerDependencies } from "../../../../../src/lib/projects/server-project-dependencies";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: Readonly<{ params: Promise<{ projectId: string }> }>,
): Promise<Response> {
  const { projectId } = await context.params;
  return handleMockupWorkspace(
    request,
    projectId,
    await createMockupServerDependencies(),
  );
}

export async function POST(
  request: Request,
  context: Readonly<{ params: Promise<{ projectId: string }> }>,
): Promise<Response> {
  const { projectId } = await context.params;
  return handleMockupCommand(
    request,
    projectId,
    await createMockupServerDependencies(),
  );
}
