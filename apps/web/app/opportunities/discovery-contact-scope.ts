import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";
import { readOpportunityContacts } from "../../src/lib/opportunities/contact-read-model";
import { isReadOnlyArchiveOpportunity } from "../../src/lib/opportunities/opportunity-project-confirmation";

export function discoveryViewContacts(
  records: readonly OpportunityRecord[],
  pageIds: ReadonlySet<string>,
) {
  // The archive RPC already returns the permitted contacts for the whole
  // filtered market. Only legacy, on-demand permit lookups are page scoped.
  const archived = new Set(
    records.filter(isReadOnlyArchiveOpportunity).map((record) => record.id),
  );
  return readOpportunityContacts(records).filter(
    (contact) =>
      archived.has(contact.opportunityId) ||
      contact.provenance.sourceKey === "merchant.osm" ||
      contact.provenance.sourceKey === "merchant.official_website" ||
      contact.provenance.sourceKey === "merchant.overture" ||
      contact.provenance.sourceKey === "merchant.alltheplaces" ||
      contact.provenance.sourceKey === "merchant.tdlr_tabs" ||
      pageIds.has(contact.opportunityId),
  );
}
