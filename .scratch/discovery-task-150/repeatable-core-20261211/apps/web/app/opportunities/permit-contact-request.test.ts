import { describe, expect, it } from "vitest";
import { opportunityTestRecord } from "./opportunity.test-fixture";
import { buildPermitContactRequest } from "./permit-contact-request";

describe("permit contact request", () => {
  it("uses linked numeric permit IDs without forwarding arbitrary URLs or contact data", () => {
    const base = opportunityTestRecord("one");
    const record = {
      ...base,
      evidence: [
        {
          ...base.evidence[0]!,
          sourceKey: "austin.construction_permits.commercial",
          recordId: "12345",
          url: "https://example.com/ignored",
        },
      ],
    };
    expect(buildPermitContactRequest([record])).toEqual([
      {
        id: record.id,
        organizationId: record.organizationId,
        businessName: record.businessName,
        address: record.address,
        evidence: [
          {
            sourceKey: "austin.construction_permits.commercial",
            recordId: "12345",
          },
        ],
      },
    ]);
  });
  it("skips unsupported sources and already retrieved source records", () => {
    const record = opportunityTestRecord("one");
    expect(buildPermitContactRequest([record])).toEqual([]);
    const linked = {
      ...record,
      evidence: [
        {
          ...record.evidence[0]!,
          sourceKey: "austin.sign_banner_permits",
          recordId: "12345",
        },
      ],
    };
    const retrieved = {
      ...linked,
      contactEvidence: [
        { ...linked.evidence[0]!, license: "PUBLIC_DOMAIN" as const },
      ],
    };
    expect(buildPermitContactRequest([retrieved])).toEqual([]);
  });
});
