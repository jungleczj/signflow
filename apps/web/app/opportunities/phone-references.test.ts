import { describe, it, expect } from "vitest";
import { projectDiscoveryArchive } from "../../src/lib/opportunities/discovery-archive-model";
import { readOpportunityContacts } from "../../src/lib/opportunities/contact-read-model";
import { discoveryViewContacts } from "./discovery-contact-scope";
import { contactsToCsv, opportunitiesToCsv } from "./opportunity-export";
import { opportunityProjectFields } from "../projects/new/opportunity-project-fields";
import { phoneLabel } from "./phone-label";
const scope = {
  organizationId: "8",
  regionKey: "US:TX:CITY:AUSTIN",
  asOf: "2026-12-12T12:00:00Z",
};
const source = {
  recordId: "12345678",
  sourceKey: "TX-AUSTIN-PLAN-REVIEW",
  url: "https://abc.austintexas.gov/web/permit/public-search-other?t_detail=1&t_selected_folderrsn=12345678",
  permissionStatus: "PUBLIC_READ",
  permissionUrl: "https://data.austintexas.gov/d/n8ck-xkda",
  rawHash: "sha256:" + "c".repeat(64),
  observedAt: "2026-12-12T07:00:00Z",
  fieldSelector: "$.applicant_phone",
};
const ref = {
  id: "9",
  leadId: "1",
  applicationRecordId: source.recordId,
  role: "APPLICANT",
  phone: "(512) 555-0112",
  use: "REFERENCE_ONLY",
  permissionStatus: "REVIEW_REQUIRED",
  suppressionStatus: "CLEAR",
  primaryRecord: source,
};
function replay(refs: unknown[], org = "8", parent = source) {
  const scoped = {
    ...scope,
    organizationId: org,
    regionKey:
      parent.sourceKey === "us-nd-fargo-commercial-plan-reviews"
        ? "US:ND:CITY:FARGO"
        : scope.regionKey,
  };
  const results = projectDiscoveryArchive(
    {
      regionKey: scoped.regionKey,
      checkedAt: scope.asOf,
      coverageStatus: "PARTIAL",
      sourceStatus: [],
      items: [
        {
          id: "1",
          leadKey: "fictional:1",
          organizationId: org,
          regionKey: scoped.regionKey,
          businessName: null,
          address: "10 Test Street",
          unit: null,
          plannedUse: "Restaurant fit-out",
          appliedOn: "2026-12-07",
          signCheckStatus: "NOT_CHECKED",
          signCheckedAt: null,
          signCheckEvidence: {},
          supplierSelection: "UNKNOWN",
          identityStatus: "UNKNOWN",
          qualificationVersion: "storefront-application-v1",
          renovationEvidence: parent,
          contacts: [],
          phoneReferences: refs,
        },
      ],
    },
    scoped,
  );
  expect(results).toHaveLength(1);
  return results[0]!;
}
describe("phone references for manual review", () => {
  it("lists an exact official applicant field without promoting the contact or changing the opportunity", () => {
    const row = replay([ref, { ...ref, id: "10", phone: "+1 512 555 0112" }]);
    const view = discoveryViewContacts([row], new Set());
    expect(view).toHaveLength(1);
    expect(view[0]).toMatchObject({
      name: null,
      phone: ref.phone,
      status: "UNVERIFIED",
      referenceOnly: true,
      purchasingAuthority: "UNCONFIRMED",
      role: "APPLICANT",
    });
    expect(phoneLabel(view[0]!)).toBe("Permit applicant");
    expect(readOpportunityContacts([row])).toHaveLength(0);
    expect(row.score).toBe(replay([]).score);
    expect(JSON.stringify(opportunityProjectFields(row))).not.toContain(
      "555-0112",
    );
    for (const csv of [contactsToCsv(view), opportunitiesToCsv([row])]) {
      expect(csv).toContain("555-0112");
      expect(csv).toContain("Permit applicant");
      expect(csv).toContain("UNVERIFIED");
    }
  });
  it("keeps a contractor distinct from a business phone", () => {
    const row = replay(
      [
        {
          ...ref,
          role: "CONTRACTOR",
          permissionStatus: "PUBLIC_BUSINESS",
          primaryRecord: {
            ...source,
            sourceKey: "us-nd-fargo-commercial-plan-reviews",
            recordId: "test-detail",
            url: "https://permits.fargond.gov/PrmtView.aspx?ref=EXAMPLE",
            permissionUrl: "https://www.fargond.gov/terms-of-use",
            fieldSelector: "table[1] td:Contact Phone Number",
          },
        },
      ],
      "8",
      { ...source, sourceKey: "us-nd-fargo-commercial-plan-reviews" },
    );
    const [contact] = discoveryViewContacts([row], new Set());
    expect(phoneLabel(contact!)).toBe("Permit contractor");
    expect(
      phoneLabel({
        ...contact!,
        referenceOnly: undefined,
        verification: undefined,
        role: null,
        contactKind: "BUSINESS_CHANNEL",
      }),
    ).toBe("Business phone");
  });
  it("excludes unreviewed scope, wrong parent, forbidden, unsupported, malformed and anonymous references", () => {
    for (const patch of [
      { leadId: "2" },
      { applicationRecordId: "9" },
      { role: "TENANT" },
      { use: "OUTREACH" },
      { permissionStatus: "NOT_ALLOWED" },
      { suppressionStatus: "SUPPRESSED" },
      { suppressionStatus: "UNASSESSED" },
      { phone: "0000000000" },
      { primaryRecord: { ...source, rawHash: "" } },
      { primaryRecord: { ...source, url: source.url + "1" } },
      { primaryRecord: { ...source, permissionStatus: "NOT_ALLOWED" } },
      { primaryRecord: { ...source, observedAt: "2027-12-12T00:00:00Z" } },
    ]) {
      const row = replay([{ ...ref, ...patch }]);
      expect(discoveryViewContacts([row], new Set())).toEqual([]);
      expect(JSON.stringify(row)).not.toContain(ref.phone);
    }
    expect(JSON.stringify(replay([ref], "public"))).not.toContain(ref.phone);
  });
});
