import type { OpportunityRecord } from "./read-model";
import {
  adoptDiscoveryLead,
  type DiscoveryAdoptionResult,
} from "./discovery-adoption";
import {
  confirmOpportunityForProject,
  type OpportunityProjectReviewClient,
} from "./opportunity-project-confirmation";
import { OpportunityConversionError } from "../projects/opportunity-conversion";
import {
  submitProjectCreation,
  type ProjectCapabilityInput,
  type ProjectCreationClient,
} from "../projects/project-client";

// The seller has reviewed the editable Project fields before calling this.
// Source adoption and review use the durable tenant ID; the frozen archive is
// never treated as a writable opportunity or silently converted to MANUAL.
export async function createProjectFromArchive(
  archive: OpportunityRecord,
  capability: ProjectCapabilityInput,
  dependencies: Readonly<{
    adopt?: (record: OpportunityRecord) => Promise<DiscoveryAdoptionResult>;
    review?: OpportunityProjectReviewClient;
    create?: ProjectCreationClient;
  }> = {},
) {
  const adopted = await (dependencies.adopt ?? adoptDiscoveryLead)(archive);
  const { discovery: _source, ...fields } = archive as OpportunityRecord & {
    discovery?: unknown;
  };
  const confirmed = await confirmOpportunityForProject(
    {
      ...fields,
      id: adopted.opportunityId,
      businessName: adopted.businessName,
      stage: adopted.stage,
      version: adopted.version,
    },
    dependencies.review,
  );
  if (confirmed.stage !== "CONFIRMED")
    throw new OpportunityConversionError("OPPORTUNITY_NOT_CONFIRMED");
  return (dependencies.create ?? submitProjectCreation)(
    {
      ...capability,
      origin: "OPPORTUNITY_CONVERSION",
      originOpportunityId: confirmed.id,
      externalImportRef: null,
    },
    adopted.projectIntentKey,
  );
}
