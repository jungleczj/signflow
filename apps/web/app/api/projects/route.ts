import {
  handleCreateProject,
  handleProjectList,
} from "../../../src/lib/projects/project-http";
import { createProjectServerDependencies } from "../../../src/lib/projects/server-project-dependencies";
import { GET as readLocalSignCodes } from "./[projectId]/local-sign-codes/route";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  return handleProjectList(request, await createProjectServerDependencies());
}

export async function POST(request: Request): Promise<Response> {
  const response = await handleCreateProject(
    request,
    await createProjectServerDependencies(),
  );
  if (!response.ok) return response;
  const created = (await response
    .clone()
    .json()
    .catch(() => null)) as { projectId?: unknown } | null;
  const projectId = created?.projectId;
  if (typeof projectId !== "string" || !/^[1-9]\d*$/.test(projectId))
    return response;
  const url = new URL(
    `/api/projects/${encodeURIComponent(projectId)}/local-sign-codes`,
    request.url,
  );
  const headers = new Headers();
  for (const name of ["cookie", "authorization"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  try {
    const queued = await readLocalSignCodes(new Request(url, { headers }), {
      params: Promise.resolve({ projectId }),
    });
    if (!queued.ok)
      console.warn("sign_codes.project_creation_enqueue_failed", {
        projectId,
        status: queued.status,
      });
  } catch {
    // Project creation has committed; the page can retry a failed enqueue.
    console.warn("sign_codes.project_creation_enqueue_failed", {
      projectId,
      status: "UNAVAILABLE",
    });
  }
  return response;
}
