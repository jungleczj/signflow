import {
  handleAddSurveyor,
  handleSurveyorRosterList,
} from "../../../../src/lib/surveyors/surveyor-roster-http";
import { createSurveyorRosterServerDependencies } from "../../../../src/lib/surveyors/server-surveyor-roster-dependencies";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  return handleSurveyorRosterList(
    request,
    await createSurveyorRosterServerDependencies(),
  );
}

export async function POST(request: Request): Promise<Response> {
  return handleAddSurveyor(
    request,
    await createSurveyorRosterServerDependencies(),
  );
}
