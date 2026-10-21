import { handleSetSurveyorStatus } from "../../../../../src/lib/surveyors/surveyor-roster-http";
import { createSurveyorRosterServerDependencies } from "../../../../../src/lib/surveyors/server-surveyor-roster-dependencies";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: Readonly<{ params: Promise<{ surveyorId: string }> }>,
): Promise<Response> {
  const { surveyorId } = await context.params;
  return handleSetSurveyorStatus(
    request,
    surveyorId,
    await createSurveyorRosterServerDependencies(),
  );
}
