import { handleProjectAddressResolve } from "../../../../src/lib/projects/project-address-http";
import { createProjectAddressServerDependencies } from "../../../../src/lib/projects/server-project-address-dependencies";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  return handleProjectAddressResolve(
    request,
    await createProjectAddressServerDependencies(),
  );
}
