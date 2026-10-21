import {handleCleanupSessionRead,handleCleanupSessionCommand} from "../../../../../../src/lib/projects/cleanup-session-http";
import {createCleanupSessionServerDependencies} from "../../../../../../src/lib/projects/server-project-dependencies";
export const dynamic="force-dynamic";
export const runtime="nodejs";
type Context={params:Promise<{projectId:string}>};
export async function GET(request:Request,context:Context){const {projectId}=await context.params;return handleCleanupSessionRead(request,projectId,await createCleanupSessionServerDependencies());}
export async function POST(request:Request,context:Context){const {projectId}=await context.params;return handleCleanupSessionCommand(request,projectId,await createCleanupSessionServerDependencies());}
