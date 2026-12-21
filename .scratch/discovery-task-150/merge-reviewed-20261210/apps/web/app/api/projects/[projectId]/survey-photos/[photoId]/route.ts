import { handleSurveyPhotoRequest } from "../../../../../../src/lib/projects/survey-photo-http";
import { createSurveyPhotoServerDependencies } from "../../../../../../src/lib/projects/server-survey-photo-dependencies";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
type Context = Readonly<{ params: Promise<{ projectId: string; photoId: string }> }>;

async function handle(request: Request, context: Context): Promise<Response> {
  try {
    const { projectId, photoId } = await context.params;
    return await handleSurveyPhotoRequest(request, projectId, photoId,
      await createSurveyPhotoServerDependencies());
  } catch {
    const traceId = crypto.randomUUID();
    return Response.json({ code: "SURVEY_PHOTO_SERVER_UNAVAILABLE", traceId }, {
      status: 503, headers: { "cache-control": "no-store", "x-trace-id": traceId },
    });
  }
}

export { handle as GET, handle as PATCH, handle as POST };
