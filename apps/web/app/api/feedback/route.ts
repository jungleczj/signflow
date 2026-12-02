import {
  handleFeedbackSubmission,
} from "../../../src/lib/feedback/feedback-ticket-http";
import { createFeedbackServerDependencies } from "../../../src/lib/feedback/server-feedback-dependencies";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request): Promise<Response> {
  const traceId = crypto.randomUUID();
  try {
    return await handleFeedbackSubmission(
      request,
      await createFeedbackServerDependencies(),
    );
  } catch {
    return Response.json(
      { code: "FEEDBACK_SERVICE_UNAVAILABLE", traceId },
      { status: 503, headers: { "cache-control": "private, no-store", "x-trace-id": traceId } },
    );
  }
}
