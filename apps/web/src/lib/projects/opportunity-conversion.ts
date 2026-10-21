import type { OpportunityRecord } from "../opportunities/read-model";
import type {
  ProjectCreationClient,
  ProjectCreationClientResult,
  ProjectCreationInput,
} from "./project-client";

// v2 excludes per-request trace metadata from the server-side command hash.
// Changing the intent namespace lets conversions created under the legacy hash
// reach the origin-link replay path instead of colliding with their v1 key.
const CONVERSION_VERSION = "v2";

export function opportunityConversionKey(
  opportunity: Pick<OpportunityRecord, "organizationId" | "id">,
): string {
  return [
    "project-opportunity",
    CONVERSION_VERSION,
    encodeURIComponent(opportunity.organizationId),
    encodeURIComponent(opportunity.id),
  ].join(":");
}

export async function convertConfirmedOpportunity(
  opportunity: OpportunityRecord,
  createProject: ProjectCreationClient,
): Promise<ProjectCreationClientResult> {
  if (opportunity.stage !== "CONFIRMED") {
    throw new OpportunityConversionError("OPPORTUNITY_NOT_CONFIRMED");
  }
  return createProject(
    opportunityConversionInput(opportunity),
    opportunityConversionKey(opportunity),
  );
}

export function opportunityConversionInput(
  opportunity: OpportunityRecord,
): ProjectCreationInput {
  const site = parseUsSite(opportunity.address);
  return {
    origin: "OPPORTUNITY_CONVERSION",
    originOpportunityId: opportunity.id,
    externalImportRef: null,
    client: { name: opportunity.businessName },
    project: {
      name: `${opportunity.businessName} signage`,
      notes: `Created from ${opportunity.signal}.`,
    },
    site: {
      ...site,
      countryCode: "US",
      latitude: opportunity.latitude,
      longitude: opportunity.longitude,
    },
    contacts: [],
    maps: [
      {
        clientMapId: "satellite",
        type: "SATELLITE",
        label: "Satellite map",
        assetHash: null,
      },
    ],
    verticalPayload: { surveyorUserIds: [], signs: [] },
  };
}

export class OpportunityConversionError extends Error {
  constructor(readonly code: "OPPORTUNITY_NOT_CONFIRMED" | "OPPORTUNITY_SITE_INCOMPLETE") {
    super(code);
  }
}

function parseUsSite(address: string): Readonly<{
  addressLine1: string;
  city: string;
  region: string;
  postalCode: string;
}> {
  const parts = address.split(",").map((part) => part.trim()).filter(Boolean);
  const regionPostal = parts.at(-1)?.match(/^([A-Z]{2})\s+(\d{5}(?:-\d{4})?)$/);
  const city = parts.at(-2);
  const addressLine1 = parts.slice(0, -2).join(", ");
  if (!addressLine1 || !city || !regionPostal) {
    throw new OpportunityConversionError("OPPORTUNITY_SITE_INCOMPLETE");
  }
  return {
    addressLine1,
    city,
    region: regionPostal[1],
    postalCode: regionPostal[2],
  };
}
