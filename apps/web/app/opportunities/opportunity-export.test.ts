import { describe, expect, it } from "vitest";

import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";
import type { OpportunityContactCandidate } from "../../src/lib/opportunities/contact-read-model";
import { opportunitiesToCsv, contactsToCsv } from "./opportunity-export";
import {
  opportunityTestRecord,
  withTestContact,
} from "./opportunity.test-fixture";

const record = {
  id: "opportunity-1",
  organizationId: "organization-1",
  businessName: 'Acme "Market", LLC',
  address: "100 Main St, Austin, TX",
  signal: "Sign permit",
  signalDate: "2026-09-01T00:00:00.000Z",
  distance: null,
  score: 72,
  bucket: "REVIEW",
  sourceCount: 1,
  scorePolicyVersion: "phase1-v1",
  scoreBreakdown: null,
  assigneeUserId: null,
  nextAction: null,
  nextActionDueAt: null,
  stage: "NEW",
  version: 1,
  latitude: 30.2672,
  longitude: -97.7431,
  evidence: [
    {
      signalId: "signal-1",
      source: "City of Austin",
      sourceKey: "austin.sign_banner_permits",
      recordId: "record-1",
      observedAt: "2026-09-01T00:00:00.000Z",
      url: "https://data.austintexas.gov/example?id=1",
      rawHash: "sha256:example",
      license: "PUBLIC_DOMAIN",
      licenseUrl: "https://data.austintexas.gov/",
    },
  ],
} satisfies OpportunityRecord;

describe("Opportunity CSV export", () => {
  it("includes same-opportunity contacts and their provenance in opportunity rows, with suppression and tenant boundaries", () => {
    const row = withTestContact(opportunityTestRecord("contact-export"));
    const csv = opportunitiesToCsv([row]);
    expect(csv.split("\r\n")[0]).toContain(
      "Contact names,Contact roles,Emails,Phones",
    );
    expect(csv).toContain("casey@example.com");
    expect(csv).toContain("'+1 (512) 555-0100");
    expect(csv).toContain("WHATSAPP");
    expect(csv).toContain("https://wa.me/15125550100");
    expect(csv).toContain("UNVERIFIED");
    expect(csv).toContain(row.contacts![0]!.provenance.url);
    expect(csv).toContain("PUBLIC_SOURCE");
    expect(
      opportunitiesToCsv([
        {
          ...row,
          contacts: row.contacts!.map((c) => ({
            ...c,
            status: "SUPPRESSED" as const,
          })),
        },
      ]),
    ).not.toContain("casey@example.com");
    expect(opportunitiesToCsv([{ ...row, id: "different" }])).not.toContain(
      "casey@example.com",
    );
    expect(
      opportunitiesToCsv([
        row,
        { ...opportunityTestRecord("other"), organizationId: "another-org" },
      ]),
    ).not.toContain("casey@example.com");
  });
  it("retains multiple contacts with distinct channels on a single opportunity row", () => {
    const row = withTestContact(opportunityTestRecord("multi"));
    const contact = row.contacts![0]!;
    const csv = opportunitiesToCsv([
      {
        ...row,
        contacts: [
          contact,
          {
            ...contact,
            id: "second",
            name: "=EXAMPLE()",
            email: "second@example.com",
            phone: null,
          },
        ],
      },
    ]);
    expect(csv).toContain("casey@example.com");
    expect(csv).toContain("second@example.com");
    expect(csv).toContain("=EXAMPLE()");
  });
  it("exports the current result with escaped text and provenance URLs", () => {
    expect(opportunitiesToCsv([record])).toBe(
      [
        "Business,Address,Signal,Signal date,Score,Bucket,Sources,Evidence URLs,Source attribution,Contact names,Contact roles,Emails,Phones,Social channels,Social URLs,Contact status,Contact permission,Contact source URLs,Contact source keys,Contact observed at,Contact licenses,Contact verification,Contact raw hashes,Contact license URLs,Contact attribution,WhatsApp same number,WhatsApp URL,WhatsApp evidence URL,WhatsApp observed at,WhatsApp evidence hash",
        '"Acme ""Market"", LLC","100 Main St, Austin, TX",Sign permit,2026-09-01T00:00:00.000Z,72,REVIEW,1,https://data.austintexas.gov/example?id=1,' +
          ",".repeat(21),
      ].join("\r\n"),
    );
  });
  it("exports the required city notice once for Chicago evidence and leaves other cities unchanged", () => {
    const evidence = {
      ...record.evidence[0]!,
      sourceKey: "us-il-chicago-issued-permits",
      url: "https://data.cityofchicago.org/resource/ydr8-5enu.json?example=1",
    };
    const csv = opportunitiesToCsv([
      { ...record, evidence: [evidence, evidence] },
      record,
    ]);
    const rows = csv.split("\r\n");
    expect(rows[0]).toContain("Source attribution");
    expect(rows[1]).toContain(
      "This site provides applications using data that has been modified for use from its original source",
    );
    expect(rows[1]).toContain("being used at one’s own risk.");
    expect(rows[1]!.match(/This site provides applications/g)).toHaveLength(1);
    expect(rows[2]).not.toContain("The City of Chicago");
  });
});

it("neutralizes formulas from real public fields and preserves missing values", () => {
  const csv = opportunitiesToCsv([
    {
      ...record,
      businessName: ' =HYPERLINK("https://example.com")',
      address: "@SUM(1)",
      score: null,
    },
  ]);
  expect(csv).toContain("' =HYPERLINK");
  expect(csv).toContain("'@SUM(1)");
  expect(csv).toContain(",,REVIEW,");
});

it("exports source contact rows with missing fields and provenance while excluding suppression", () => {
  expect(typeof contactsToCsv).toBe("function");
  const contact = {
    id: "contact-test",
    opportunityId: record.id,
    businessName: record.businessName,
    address: record.address,
    name: "=TEST",
    role: null,
    email: null,
    phone: "+1 (512) 555-0100",
    status: "UNVERIFIED" as const,
    permission: "UNKNOWN" as const,
    provenance: {
      sourceKey: record.evidence[0]!.sourceKey,
      recordId: record.evidence[0]!.recordId,
      url: record.evidence[0]!.url,
      observedAt: record.evidence[0]!.observedAt,
      rawHash: record.evidence[0]!.rawHash,
      license: "PUBLIC_DOMAIN" as const,
    },
  };
  const csv = contactsToCsv([
    contact,
    {
      ...contact,
      id: "blocked",
      name: "Blocked contact",
      status: "SUPPRESSED",
    },
  ]);
  expect(csv).toContain("'=TEST");
  expect(csv).toContain(
    "Source record,Source URL,Observed at,Raw hash,License",
  );
  expect(csv).toContain("UNKNOWN");
  expect(csv).toContain(contact.provenance.rawHash);
  expect(csv).not.toContain("Blocked contact");
  expect(csv.split("\r\n")).toHaveLength(2);
});

it("exports merchant identity, website candidate, authority and attributed license without replacing parent evidence", () => {
  const contact: OpportunityContactCandidate = {
    id: "merchant-channel",
    opportunityId: record.id,
    businessName: "Commercial project at QA Project Name",
    address: record.address,
    name: null,
    role: "Business contact",
    email: "business@example.com",
    phone: null,
    merchantName: "QA Juniper Coffee",
    website: "https://merchant.example.com/",
    contactKind: "BUSINESS_CHANNEL",
    purchasingAuthority: "UNCONFIRMED",
    status: "UNVERIFIED",
    permission: "PUBLIC_SOURCE",
    provenance: {
      sourceKey: "merchant.osm",
      recordId: "node:123",
      url: "https://www.openstreetmap.org/node/123",
      observedAt: "2026-12-03T12:00:00.000Z",
      rawHash: `sha256:${"c".repeat(64)}`,
      license: "APPROVED",
      licenseUrl: "https://opendatacommons.org/licenses/odbl/1.0/",
      attribution: "© OpenStreetMap contributors · ODbL",
    },
  };
  const csv = contactsToCsv([contact]);
  const [header, row] = csv.split("\r\n");
  expect(header).toContain(
    "Merchant,Website candidate,Contact kind,Purchasing authority,License URL,Attribution",
  );
  expect(row).toMatch(/^,QA Juniper Coffee,Business contact,/);
  expect(row).toContain(
    "opportunity-1,UNVERIFIED,PUBLIC_SOURCE,merchant.osm,node:123",
  );
  expect(row).toContain(
    "QA Juniper Coffee,https://merchant.example.com/,BUSINESS_CHANNEL,UNCONFIRMED,https://opendatacommons.org/licenses/odbl/1.0/,© OpenStreetMap contributors · ODbL",
  );
});

it("keeps permit contacts explicitly separate and protects new CSV fields against formulas", () => {
  const contact: OpportunityContactCandidate = {
    id: "permit-contact",
    opportunityId: record.id,
    businessName: record.businessName,
    address: record.address,
    name: "Casey Example",
    role: "Permit contractor",
    email: null,
    phone: null,
    status: "UNVERIFIED",
    permission: "PUBLIC_SOURCE",
    provenance: { ...record.evidence[0]!, licenseUrl: null },
  };
  expect(contactsToCsv([contact])).toContain("PROJECT_CONTACT,UNCONFIRMED,,");
  const formula = {
    ...contact,
    merchantName: "=MERCHANT()",
    website: "+WEBSITE()",
    provenance: {
      ...contact.provenance,
      licenseUrl: "@LICENSE()",
      attribution: "-ATTRIBUTION()",
    },
  };
  const csv = contactsToCsv([
    formula,
    {
      ...formula,
      id: "suppressed",
      name: "Suppressed buyer",
      status: "SUPPRESSED",
    },
  ]);
  expect(csv).toContain("'=MERCHANT()");
  expect(csv).toContain("'+WEBSITE()");
  expect(csv).toContain("'@LICENSE()");
  expect(csv).toContain("'-ATTRIBUTION()");
  expect(csv).not.toContain("Suppressed buyer");
  expect(csv.split("\r\n")).toHaveLength(2);
});

it("exports social channel columns without treating a social account as a named person", () => {
  const value = contactsToCsv([
    {
      id: "social-qa",
      opportunityId: "qa",
      businessName: "QA Example",
      address: "QA address",
      name: null,
      role: "Business contact",
      phone: null,
      email: null,
      status: "UNVERIFIED",
      permission: "PUBLIC_SOURCE",
      contactKind: "BUSINESS_CHANNEL",
      purchasingAuthority: "UNCONFIRMED",
      socialLinks: [
        {
          platform: "INSTAGRAM",
          url: "https://www.instagram.com/qa_example_store/",
        },
      ],
      provenance: {
        sourceKey: "merchant.overture",
        recordId: "qa",
        url: "https://example.com/source",
        observedAt: "2026-12-04T12:00:00Z",
        rawHash: "sha256:qa",
        license: "APPROVED",
      },
    },
  ]);
  expect(value).toContain("Social platforms");
  expect(value).toContain("INSTAGRAM");
  expect(value).toContain("https://www.instagram.com/qa_example_store/");
  expect(value).toContain("UNCONFIRMED");
});
