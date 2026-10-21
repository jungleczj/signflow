import { handleOpportunityCommand } from "../../../../../src/lib/opportunities/command-http";
import { createOpportunityCommandDependencies } from "../../../../../src/lib/opportunities/server-command-dependencies";

export async function POST(
  request: Request,
  context: Readonly<{ params: Promise<{ opportunityId: string }> }>,
): Promise<Response> {
  const { opportunityId } = await context.params;
  return handleOpportunityCommand(
    request,
    opportunityId,
    "next-action",
    await createOpportunityCommandDependencies(),
  );
}
