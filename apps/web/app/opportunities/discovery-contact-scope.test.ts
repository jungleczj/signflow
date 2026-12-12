import { describe, expect, it } from "vitest";
import { contactsToCsv } from "./opportunity-export";
import { discoveryViewContacts } from "./discovery-contact-scope";
import { opportunityTestRecord } from "./opportunity.test-fixture";
import type { OpportunityContactCandidate } from "../../src/lib/opportunities/contact-read-model";
function record(id: string, merchant = false) {
  const item = opportunityTestRecord(id);
  const proof = merchant
    ? {
        sourceKey: "merchant.osm",
        recordId: "node:123",
        url: "https://www.openstreetmap.org/node/123",
        observedAt: "2026-12-04T01:00:00Z",
        rawHash: `sha256:${"a".repeat(64)}`,
        license: "APPROVED" as const,
        licenseUrl: "https://opendatacommons.org/licenses/odbl/1.0/",
        attribution: "© OpenStreetMap contributors · ODbL",
      }
    : item.evidence[0]!;
  const contact: OpportunityContactCandidate = {
    id: `${id}-contact`,
    opportunityId: id,
    businessName: item.businessName,
    address: item.address,
    name: null,
    role: "Business contact",
    phone: "512-555-0100",
    email: null,
    status: "UNVERIFIED",
    permission: "PUBLIC_SOURCE",
    provenance: proof,
    ...(merchant
      ? {
          merchantName: "QA Store",
          contactKind: "BUSINESS_CHANNEL" as const,
          purchasingAuthority: "UNCONFIRMED" as const,
        }
      : {}),
  };
  return {
    ...item,
    contacts: [contact],
    contactEvidence: merchant ? [proof] : [],
  };
}
describe("Contacts discovery scope", () => {
  it("keeps archived contacts in the filtered result and CSV across Discover pages", () => {
    const rows = Array.from({ length: 38 }, (_, index) => {
      const id = `discovery:${index + 1}`;
      const item = [26, 32].includes(index + 1)
        ? record(id)
        : opportunityTestRecord(id);
      return { ...item, discovery: { readOnly: true } };
    });
    for (const start of [0, 20]) {
      const page = new Set(rows.slice(start, start + 20).map((row) => row.id));
      const contacts = discoveryViewContacts(rows, page);
      expect(contacts.map((item) => item.opportunityId)).toEqual([
        "discovery:26",
        "discovery:32",
      ]);
      expect(contactsToCsv(contacts)).toContain("discovery:32");
      expect(discoveryViewContacts(rows.slice(0, 27), page)).toHaveLength(1);
    }
  });

  it("keeps suppression, evidence and workspace checks when including archived rows", () => {
    const base = record("discovery:1");
    const archive = { ...base, discovery: { readOnly: true } };
    const blocked = {
      ...archive,
      contacts: base.contacts.map((item) => ({
        ...item,
        status: "SUPPRESSED" as const,
      })),
    };
    const page = new Set<string>();
    const contacts = discoveryViewContacts([blocked], page);
    expect(contacts[0]?.status).toBe("SUPPRESSED");
    expect(contactsToCsv(contacts)).not.toContain("discovery:1");
    expect(discoveryViewContacts([{ ...archive, evidence: [] }], page)).toEqual(
      [],
    );
    expect(
      discoveryViewContacts(
        [archive, { ...record("other"), organizationId: "other" }],
        page,
      ),
    ).toEqual([]);
  });

  it("shows a merchant matched on a later opportunity page alongside current-page source contacts", () => {
    const items = [
      record("page-one"),
      record("later-merchant", true),
      record("later-project"),
    ];
    expect(
      discoveryViewContacts(items, new Set(["page-one"])).map(
        (item) => item.opportunityId,
      ),
    ).toEqual(["page-one", "later-merchant"]);
  });
  it("does not borrow a merchant outside the current filtered catalog or from a different organization", () => {
    const first = record("first");
    const merchant = record("merchant", true);
    expect(
      discoveryViewContacts([first], new Set(["first"])).map(
        (item) => item.opportunityId,
      ),
    ).toEqual(["first"]);
    expect(
      discoveryViewContacts(
        [first, { ...merchant, organizationId: "different" }],
        new Set(["first"]),
      ),
    ).toEqual([]);
  });
});
