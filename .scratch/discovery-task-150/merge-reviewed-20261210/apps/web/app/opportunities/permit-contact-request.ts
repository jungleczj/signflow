import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";
import type { PermitContactOpportunity } from "../../src/lib/opportunities/permit-contact-service";

export function buildPermitContactRequest(
  records: readonly OpportunityRecord[],
): readonly PermitContactOpportunity[] {
  return records.slice(0, 20).flatMap((record) => {
    const seen = new Set<string>();
    const evidence = record.evidence
      .filter((item) => {
        const key = `${item.sourceKey}:${item.recordId}`;
        if (
          ![
            "austin.sign_banner_permits",
            "austin.construction_permits.commercial",
          ].includes(item.sourceKey) ||
          !/^\d{1,20}$/.test(item.recordId) ||
          seen.has(key) ||
          record.contactEvidence?.some(
            (source) =>
              source.sourceKey === item.sourceKey &&
              source.recordId === item.recordId,
          )
        )
          return false;
        seen.add(key);
        return true;
      })
      .slice(0, 8)
      .map(({ sourceKey, recordId }) => ({ sourceKey, recordId }));
    return evidence.length
      ? [
          {
            id: record.id,
            organizationId: record.organizationId,
            businessName: record.businessName,
            address: record.address,
            evidence,
          },
        ]
      : [];
  });
}
