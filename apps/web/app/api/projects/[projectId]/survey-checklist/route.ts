import {
  getSurveyChecklist,
  patchSurveyChecklist,
} from "../../../../../src/lib/projects/survey-checklist-http";
import { createSurveyChecklistServerDependencies } from "../../../../../src/lib/projects/server-survey-checklist-dependencies";
import type { SurveyChecklistDependencies } from "../../../../../src/lib/projects/survey-checklist-http";

export const dynamic = "force-dynamic";

type Context = Readonly<{ params: Promise<{ projectId: string }> }>;

export async function GET(
  request: Request,
  context: Context,
): Promise<Response> {
  return withDependencies(request, context, getSurveyChecklist);
}

export async function PATCH(
  request: Request,
  context: Context,
): Promise<Response> {
  return withDependencies(request, context, patchSurveyChecklist);
}

async function withDependencies(
  request: Request,
  context: Context,
  operation: (
    request: Request,
    projectId: string,
    dependencies: SurveyChecklistDependencies,
  ) => Promise<Response>,
): Promise<Response> {
  try {
    const { projectId } = await context.params;
    return await operation(
      request,
      projectId,
      await createSurveyChecklistServerDependencies(),
    );
  } catch {
    const traceId = crypto.randomUUID();
    return Response.json(
      { code: "SURVEY_CHECKLIST_SERVER_UNAVAILABLE", traceId },
      {
        status: 503,
        headers: { "cache-control": "no-store", "x-trace-id": traceId },
      },
    );
  }
}
