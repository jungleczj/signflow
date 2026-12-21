import { describe, expect, it } from "vitest";
import { opportunityProjectFields } from "./opportunity-project-fields";
import { opportunityTestRecord } from "../../opportunities/opportunity.test-fixture";
import type { OpportunityContactCandidate } from "../../../src/lib/opportunities/contact-read-model";

function source() {
  const record = opportunityTestRecord("discovery:2");
  return {
    ...record,
    businessName: "Fixture Cafe",
    discovery: {
      identityStatus: "VERIFIED",
      facts: {
        postalStatus: "VERIFIED",
        description: "Interior renovation for a coffee shop.",
        websiteUrl: "https://fixture.example.test/",
      },
      plannedUse: "Coffee storefront",
      renovationEvidence: { url: "https://example.test/permit/2" },
    },
  };
}
function contact(
  overrides: Partial<OpportunityContactCandidate> = {},
): OpportunityContactCandidate {
  return {
    id: "fixture-contact",
    opportunityId: "discovery:2",
    businessName: "Fixture Cafe",
    address: source().address,
    name: "Fixture Owner",
    role: "Owner",
    email: "owner@example.test",
    phone: "+1 512 555 0100",
    status: "SOURCE_PROVIDED",
    permission: "ORG_PROVIDED",
    provenance: source().evidence[0],
    ...overrides,
  };
}
describe("seller review of source fields", () => {
  it("does not seed a conflicting postcode as a confirmed Project address", () => {
    expect(
      opportunityProjectFields({
        ...source(),
        businessName: "Fixture",
        address: "1 Main St, Austin, TX 78701",
        discovery: {
          identityStatus: "VERIFIED",
          facts: { postalStatus: "CONFLICT" },
        },
      }),
    ).toMatchObject({
      clientName: "Fixture",
      address: "1 Main St, Austin, TX",
    });
  });
  it("uses the source work description when the storefront name is unknown", () => {
    expect(
      opportunityProjectFields({
        ...source(),
        businessName: "Business not identified",
        address: "1 Main St, Austin, TX 78701",
        discovery: {
          identityStatus: "UNKNOWN",
          plannedUse: "Office converted to restaurant",
        },
      }),
    ).toMatchObject({
      clientName: "Office converted to restaurant",
      address: "1 Main St, Austin, TX 78701",
    });
  });
  it("prefills coordinates, approved contact fields and source context without mutating the opportunity", () => {
    const record = { ...source(), contacts: [contact()] };
    const before = JSON.stringify(record);
    const result = opportunityProjectFields(record);
    expect(result).toMatchObject({
      clientName: "Fixture Cafe",
      address: record.address,
      latitude: record.latitude,
      longitude: record.longitude,
      contacts: [
        {
          id: null,
          name: "Fixture Owner",
          email: "owner@example.test",
          phone: "+1 512 555 0100",
        },
      ],
      surveyorRosterIds: [],
    });
    expect(result.notes).toContain("Coffee storefront");
    expect(result.notes).toContain("https://fixture.example.test/");
    expect(result.notes).toContain("https://example.test/permit/2");
    expect(JSON.stringify(record)).toBe(before);
  });
  it("does not prefill suppressed or unverified public contacts", () => {
    const record = {
      ...source(),
      contacts: [
        contact({ status: "SUPPRESSED" }),
        contact({
          id: "unverified",
          permission: "PUBLIC_SOURCE",
          status: "UNVERIFIED",
        }),
      ],
    };
    expect(opportunityProjectFields(record).contacts).toEqual([
      {
        key: "new-project-primary-contact",
        id: null,
        name: "",
        email: "",
        phone: "",
      },
    ]);
  });
  it("preserves a qualified store phone as a business contact without inventing a person", () => {
    const channel = contact({
      name: null,
      role: null,
      email: null,
      contactKind: "BUSINESS_CHANNEL",
      permission: "PUBLIC_SOURCE",
      provenance: {
        sourceKey: "archive.official_website",
        recordId: "fixture-store-contact",
        url: "https://fixturecafe.example.com/contact",
        observedAt: "2026-12-01T00:00:00.000Z",
        rawHash: `sha256:${"d".repeat(64)}`,
        license: "APPROVED",
        licenseUrl: "https://fixturecafe.example.com/contact",
        sourcePermissionStatus: "PUBLIC_READ",
      },
      verification: {
        state: "VERIFIED_MULTI_SOURCE",
        independentIdentityChannels: 2,
        independentContactChannels: 2,
        score: 90,
        ruleVersion: "contact-multisource-v2",
      },
    });
    const result = opportunityProjectFields({
      ...source(),
      contacts: [channel],
      contactEvidence: [channel.provenance],
    });
    expect(result.contacts).toEqual([
      {
        key: "opportunity-contact-0",
        id: null,
        name: "Fixture Cafe (business contact)",
        email: "",
        phone: channel.phone,
      },
    ]);
    expect(result.notes).toContain(
      "Business contact: Fixture Cafe; purchasing authority unconfirmed.",
    );
    expect(result.notes).toContain(channel.provenance.url);
  });
  it("does not blank a known merchant name because the operator is still unknown", () => {
    const record = { ...source(), discovery: { identityStatus: "UNKNOWN" } };
    expect(opportunityProjectFields(record).clientName).toBe("Fixture Cafe");
  });
});
