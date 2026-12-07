import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";
import { readOpportunityContacts } from "../../src/lib/opportunities/contact-read-model";
export function discoveryViewContacts(
  records: readonly OpportunityRecord[],
  pageIds: ReadonlySet<string>,
) {
  return readOpportunityContacts(records).filter(
    (contact) =>
      contact.provenance.sourceKey === "merchant.osm" ||
      contact.provenance.sourceKey === "merchant.official_website" ||
      contact.provenance.sourceKey === "merchant.overture" ||
      contact.provenance.sourceKey === "merchant.alltheplaces" ||
      contact.provenance.sourceKey === "merchant.tdlr_tabs" ||
      pageIds.has(contact.opportunityId),
  );
}
