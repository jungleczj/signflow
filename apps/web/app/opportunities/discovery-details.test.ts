import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DiscoveryDetails, discoveryAssessment } from "./discovery-details";
import { opportunityTestRecord } from "./opportunity.test-fixture";
import { readOpportunityContacts } from "../../src/lib/opportunities/contact-read-model";

// Server rendering has no click dispatcher. Select only the initial tab here;
// rendering, contact publication and the detail component stay real.
const initialTab = vi.hoisted(() => ({ value: "overview" }));
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState: (initial: unknown) =>
      actual.useState(initial === "overview" ? initialTab.value : initial),
  };
});

function archiveTestRecord() {
  return {
    ...opportunityTestRecord("qa-archive"),
    id: "discovery:qa-1",
    signal: "Tenant improvement",
    evidence: [
      {
        ...opportunityTestRecord("qa-archive").evidence[0]!,
        permitNumber: "QA-2026-100001",
        recordStatus: "In review",
      },
    ],
    discovery: {
      readOnly: true as const,
      leadKey: "QA:ARCHIVE:LEAD:1",
      regionKey: "QA:REGION:1",
      unit: "QA-101",
      plannedUse: "Office converted to restaurant",
      identityStatus: "CANDIDATE" as const,
      supplierSelection: "UNKNOWN" as const,
      qualificationVersion: "qa-qualification-v1",
      renovationEvidence: {
        sourceKey: "qa.plan_review",
        recordId: "qa-record-1",
        url: "https://records.example.test/qa-record-1",
        observedAt: "2026-12-05T08:00:00Z",
        rawHash: `sha256:${"a".repeat(64)}`,
        permissionStatus: "PUBLIC_READ" as const,
        permissionUrl: "https://records.example.test/policy",
      },
      facts: {
        permitNumber: "QA-2026-100001",
        permitType: "Commercial plan review",
        workClass: "Remodel",
        subType: "Food service",
        description: "Convert an existing office suite into a restaurant.",
        city: "Example City",
        stateCode: "TX",
        postalCode: "00000",
        industryLabel: "Restaurant",
        websiteUrl: "https://merchant.example.test/",
        expectedOpeningText: null as string | null,
        expectedOpeningSourceUrl: null as string | null,
        sourceAgency: "Example City permitting office",
      },
      signCheck: {
        status: "NO_MATCH_IN_SCOPE" as const,
        reportedStatus: "NO_MATCH_IN_SCOPE" as const,
        checkedAt: "2026-12-06T01:00:00Z",
        evidence: {
          scope: { address: "100 QA Test Street", unit: "QA-101" },
          status: "NO_MATCH_IN_QUERIED_PUBLIC_DATA",
          signConstructionRows: 3,
          sbRows: 2,
          freshnessStatus: "ARCHIVED_SNAPSHOT",
        },
      },
    },
  };
}

beforeEach(() => {
  initialTab.value = "overview";
});

describe("prototype discovery details", () => {
  it("includes the city-required notice in Chicago Evidence without putting it on other records", () => {
    initialTab.value = "evidence";
    const record = archiveTestRecord();
    const chicago = {
      ...record,
      evidence: [
        {
          ...record.evidence[0]!,
          sourceKey: "us-il-chicago-issued-permits",
          url: "https://data.cityofchicago.org/d/ydr8-5enu",
        },
      ],
    };
    const render = (value: typeof record) =>
      renderToStaticMarkup(
        createElement(DiscoveryDetails, {
          record: value,
          saved: false,
          onSave: () => {},
        }),
      );
    expect(render(chicago)).toContain(
      "This site provides applications using data that has been modified for use from its original source",
    );
    expect(render(chicago)).toContain("being used at one’s own risk.");
    expect(render(record)).not.toContain("This site provides applications");
  });
  it("shows cross-checked identity and contact without claiming purchase authority", () => {
    const record = opportunityTestRecord("test");
    const source = {
      sourceKey: "archive.tdlr_tabs",
      recordId: "TABS2027009999",
      url: "https://www.tdlr.texas.gov/TABS/Projects/TABS2027009999",
      license: "APPROVED" as const,
      licenseUrl: "https://www.tdlr.texas.gov/TABS/Projects/TABS2027009999",
      sourcePermissionStatus: "PUBLIC_READ" as const,
      observedAt: "2026-12-04T00:00:00Z",
      rawHash: `sha256:${"a".repeat(64)}`,
    };
    const html = renderToStaticMarkup(
      createElement(DiscoveryDetails, {
        record: {
          ...record,
          contactEvidence: [source],
          contacts: [
            {
              id: "qa-cross-checked",
              opportunityId: record.id,
              businessName: record.businessName,
              address: record.address,
              name: "Taylor Fixture",
              role: "Project tenant · buyer unconfirmed",
              phone: "+1 (512) 555-0127",
              email: null,
              status: "SOURCE_PROVIDED" as const,
              permission: "PUBLIC_SOURCE" as const,
              provenance: source,
              contactKind: "PERSON" as const,
              merchantName: record.businessName,
              purchasingAuthority: "UNCONFIRMED" as const,
              verification: {
                state: "VERIFIED_MULTI_SOURCE" as const,
                independentIdentityChannels: 2,
                independentContactChannels: 2,
                score: 100,
                ruleVersion: "contact-multisource-v2",
              },
            },
          ],
        },
        saved: false,
        onSave() {},
      }),
    );
    expect(html).toContain("Identity &amp; contact cross-checked");
    expect(html).toContain("Purchase authority for this sign is unconfirmed.");
    expect(html).not.toContain("Unverified contact</span>");
  });
  it("recommends a reachable merchant contact before a permit-related name", () => {
    const record = opportunityTestRecord("qa-buyer");
    const proof = {
      sourceKey: "merchant.official_website",
      recordId: `sha256:${"c".repeat(64)}`,
      url: "https://merchant.example.com/contact",
      observedAt: "2026-12-03T12:00:00Z",
      rawHash: `sha256:${"d".repeat(64)}`,
      license: "APPROVED" as const,
      licenseUrl: "https://merchant.example.com/contact",
      attribution: "Public business facts from the merchant website",
    };
    const person = {
      id: "qa-owner",
      opportunityId: record.id,
      businessName: record.businessName,
      address: record.address,
      name: "QA Buyer",
      role: "Owner",
      phone: null,
      email: "buyer@example.com",
      status: "UNVERIFIED" as const,
      permission: "PUBLIC_SOURCE" as const,
      merchantName: "QA Merchant",
      website: "https://merchant.example.com/",
      contactKind: "PERSON" as const,
      purchasingAuthority: "UNCONFIRMED" as const,
      provenance: proof,
    };
    const generic = {
      ...person,
      id: "qa-generic",
      name: "QA Source Person",
      contactKind: undefined,
      merchantName: undefined,
      website: undefined,
      purchasingAuthority: undefined,
      provenance: { ...record.evidence[0]!, license: "APPROVED" as const },
    };
    expect(
      readOpportunityContacts([
        { ...record, contacts: [generic, person], contactEvidence: [proof] },
      ]),
    ).toHaveLength(2);
    const html = renderToStaticMarkup(
      createElement(DiscoveryDetails, {
        record: {
          ...record,
          contacts: [generic, person],
          contactEvidence: [proof],
        },
        saved: false,
        onSave() {},
      }),
    );
    expect(html).toContain("QA Buyer");
    expect(html).not.toContain("QA Source Person");
  });
  it("uses original Overview, Contact & email and Evidence structure with real missing facts", () => {
    const html = renderToStaticMarkup(
      createElement(DiscoveryDetails, {
        record: opportunityTestRecord("test"),
        saved: false,
        onSave() {},
      }),
    );
    for (const text of [
      "Overview",
      "Contact &amp; email",
      "Evidence",
      "Why now",
      "Expected opening",
      "Procurement stage",
      "Industry",
      "Assessment confidence",
      "Recommended contact",
      "Latest signal",
      "Save opportunity",
    ])
      expect(html).toContain(text);
    expect(html).not.toContain("Deterministic score");
    expect(html).not.toContain("Confirm &amp; create project");
    expect(html).toContain("Not provided");
  });
  it("separates sign demand from an open buying decision", () => {
    const record = opportunityTestRecord("test");
    expect(discoveryAssessment(record).stage).toBe("Supplier may be involved");
    expect(
      discoveryAssessment({ ...record, signal: "Tenant improvement" }).stage,
    ).toBe("Needs verification");
    expect(discoveryAssessment({ ...record, score: 99 }).reason).toContain(
      "does not prove",
    );
  });
  it("shows permit and business facts without exposing internal archive keys", () => {
    const record = archiveTestRecord();
    const html = renderToStaticMarkup(
      createElement(DiscoveryDetails, {
        record,
        saved: false,
        onSave() {},
      }),
    );
    for (const text of [
      "Archive facts",
      "Office converted to restaurant",
      "Business identity is a candidate",
      "Supplier selection unconfirmed",
      "No matching sign application in public data",
      "QA-2026-100001",
      "Commercial plan review",
      "Remodel",
      "Food service",
      "In review",
      "Convert an existing office suite into a restaurant.",
      "Example City, TX 00000",
      "Restaurant",
      "Example City permitting office",
    ])
      expect(html).toContain(text);
    expect(html).not.toContain("QA:ARCHIVE:LEAD:1");
    expect(html).not.toContain("qa-qualification-v1");
    expect(html).not.toContain("Database lead key");
    expect(html).not.toContain("Not assessed");
  });

  it("labels a sourced opening expectation as reported and links its source", () => {
    const base = archiveTestRecord();
    const record = {
      ...base,
      discovery: {
        ...base.discovery,
        facts: {
          ...base.discovery.facts,
          expectedOpeningText: "Spring 2027",
          expectedOpeningSourceUrl: "https://news.example.test/qa-opening",
        },
      },
    };
    const html = renderToStaticMarkup(
      createElement(DiscoveryDetails, {
        record,
        saved: false,
        onSave() {},
      }),
    );
    expect(html).toContain("Reported: Spring 2027");
    expect(html).toContain('href="https://news.example.test/qa-opening"');
    expect(html).toContain("Supplier selection unconfirmed");
  });

  it("does not turn an unsourced expectation or work completion date into an opening", () => {
    const base = archiveTestRecord();
    const record = {
      ...base,
      discovery: {
        ...base.discovery,
        facts: {
          ...base.discovery.facts,
          expectedOpeningText: "March 15, 2027",
          expectedOpeningSourceUrl: "javascript:alert(1)",
          description: "Estimated construction completion: February 2027.",
        },
      },
    };
    const html = renderToStaticMarkup(
      createElement(DiscoveryDetails, {
        record,
        saved: false,
        onSave() {},
      }),
    );
    expect(html).not.toContain("March 15, 2027");
    expect(html).not.toContain("Reported:");
    expect(html).toContain("Estimated construction completion: February 2027.");
    expect(html).toContain(
      "Expected opening</span><strong>Not provided</strong>",
    );
  });

  it("shows a sourced website when the archive has no publishable contact", () => {
    initialTab.value = "contact";
    const html = renderToStaticMarkup(
      createElement(DiscoveryDetails, {
        record: archiveTestRecord(),
        saved: false,
        onSave() {},
      }),
    );
    expect(html).toContain("Contact not yet found");
    expect(html).toContain('href="https://merchant.example.test/"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("Email: Not found");
    expect(html).toContain("Phone: Not provided");
  });

  it.each([
    "javascript:alert(1)",
    "http://merchant.example.test/",
    "https://user:pass@merchant.example.test/",
  ])("withholds an unsafe archive website %s", (websiteUrl) => {
    initialTab.value = "contact";
    const base = archiveTestRecord();
    const record = {
      ...base,
      discovery: {
        ...base.discovery,
        facts: { ...base.discovery.facts, websiteUrl },
      },
    };
    const html = renderToStaticMarkup(
      createElement(DiscoveryDetails, {
        record,
        saved: false,
        onSave() {},
      }),
    );
    expect(html).not.toContain("Website candidate:");
    expect(html).toContain("Contact not yet found");
  });

  it("shows the actual sign-query address and unit rather than a generic opportunity address", () => {
    initialTab.value = "evidence";
    const html = renderToStaticMarkup(
      createElement(DiscoveryDetails, {
        record: archiveTestRecord(),
        saved: false,
        onSave() {},
      }),
    );
    expect(html).toContain("100 QA Test Street");
    expect(html).toContain("Unit QA-101");
    expect(html).toContain("QA-2026-100001");
    expect(html).toContain("Example City permitting office");
    expect(html).not.toContain("evidence of absence");
    expect(html).not.toContain("[object Object]");
  });

  it("does not make names, opening dates or verified contacts out of permit evidence", () => {
    const html = renderToStaticMarkup(
      createElement(DiscoveryDetails, {
        record: opportunityTestRecord("test"),
        saved: true,
        onSave() {},
        projectAction: createElement("button", {}, "Create project"),
      }),
    );
    expect(html).toContain("Contact not yet found");
    expect(html).toContain("Saved");
    expect(html).toContain("Create project");
    expect(html).not.toContain("Owner");
    expect(html).not.toContain("Verified email");
  });
});
