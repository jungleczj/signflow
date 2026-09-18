import {
  handleCreateProject,
  handleProjectList,
} from "../../../src/lib/projects/project-http";
import { createProjectServerDependencies } from "../../../src/lib/projects/server-project-dependencies";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  return handleProjectList(request, await createProjectServerDependencies());
}

export async function POST(request: Request): Promise<Response> {
  return handleCreateProject(request, await createProjectServerDependencies());
}
