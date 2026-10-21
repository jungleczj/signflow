import { handlePublicOpportunityList } from "../../../src/lib/sources/public-opportunity-http";
import { createPublicOpportunityRuntime } from "../../../src/lib/sources/public-opportunity-runtime";
import { loadPublicOpportunityBatch } from "../../../src/lib/sources/public-opportunity-service";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(request: Request): Promise<Response> {
  return handlePublicOpportunityList(request, {
    load: ({ snapshotAt, ...command }) =>
      loadPublicOpportunityBatch(
        command,
        createPublicOpportunityRuntime(() => new Date(snapshotAt)),
      ),
  });
}
