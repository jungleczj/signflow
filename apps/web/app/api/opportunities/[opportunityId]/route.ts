import { handleOpportunityDetail } from "../../../../src/lib/opportunities/command-http";
import { createOpportunityCommandDependencies } from "../../../../src/lib/opportunities/server-command-dependencies";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: Readonly<{ params: Promise<{ opportunityId: string }> }>,
): Promise<Response> {
  const { opportunityId } = await context.params;
  return handleOpportunityDetail(
    request,
    opportunityId,
    await createOpportunityCommandDependencies(),
  );
}
