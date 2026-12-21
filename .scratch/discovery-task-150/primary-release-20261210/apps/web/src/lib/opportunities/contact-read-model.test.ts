import { describe, expect, it } from "vitest";

import { opportunityTestRecord } from "../../../app/opportunities/opportunity.test-fixture";
import {
  readOpportunityContacts,
  mergeContactCandidates,
  type OpportunityContactCandidate,
} from "./contact-read-model";

function candidate(
  patch: Partial<OpportunityContactCandidate> = {},
): OpportunityContactCandidate {
  return {
    id: "source-contact-1",
    opportunityId: "opportunity-1",
    businessName: "Test business opportunity-1",
    address: "100 Test St, Austin, TX 78701",
    name: "Taylor Example",
    role: null,
    email: "taylor@example.com",
    phone: null,
    status: "SOURCE_PROVIDED",
    permission: "PUBLIC_SOURCE",
    provenance: {
      sourceKey: "test.source",
      recordId: "opportunity-1-record",
      url: "https://example.test/source",
      observedAt: "2026-09-01T01:00:00.000Z",
      rawHash: `sha256:${"a".repeat(64)}`,
      license: "APPROVED",
    },
    ...patch,
  };
}

function record(contacts?: readonly unknown[]) {
  return { ...opportunityTestRecord("opportunity-1"), contacts };
}

describe("readOpportunityContacts", () => {
  it("preserves a single exact official primary record and its unscored contractor method", () => {
    const primaryRecord = {
      sourceKey: "us-nd-fargo-commercial-plan-reviews",
      recordId: "fixture-primary-detail",
      url: "https://permits.fargond.gov/PrmtView.aspx?ref=FIXTURE",
      observedAt: "2026-12-01T00:00:00Z",
      rawHash: `sha256:${"d".repeat(64)}`,
      permissionStatus: "PUBLIC_READ",
      permissionUrl: "https://permits.fargond.gov/",
      fieldSelector: "table[0] td:Contact Phone Number",
    };
    const source = {
      sourceKey: primaryRecord.sourceKey,
      recordId: primaryRecord.recordId,
      url: primaryRecord.url,
      observedAt: primaryRecord.observedAt,
      rawHash: primaryRecord.rawHash,
      license: "APPROVED" as const,
      licenseUrl: primaryRecord.permissionUrl,
      sourcePermissionStatus: "PUBLIC_READ" as const,
    };
    const original = {
      ...candidate({
        provenance: source,
        role: "CONTRACTOR",
        email: null,
        phone: "+1 212 555 0140",
      }),
      verification: {
        state: "PRIMARY_APPLICATION_RECORD",
        ruleVersion: "primary-application-record-v1",
        score: null,
        method: "PRIMARY_APPLICATION_RECORD",
        sourceRole: "CONTRACTOR",
        hasConflict: false,
        primaryRecord,
      },
      contactKind: "PERSON",
    };
    const current = { ...record([original]), contactEvidence: [source] };
    const [actual] = readOpportunityContacts([current]);
    expect(actual?.verification).toMatchObject({
      state: "PRIMARY_APPLICATION_RECORD",
      score: null,
      sourceRole: "CONTRACTOR",
    });
    expect(actual?.role).toBe("CONTRACTOR");
    expect(actual?.provenance).toMatchObject({
      licenseUrl: source.licenseUrl,
      sourcePermissionStatus: "PUBLIC_READ",
    });
    expect(
      readOpportunityContacts([{ ...current, contactEvidence: [] }]),
    ).toEqual([]);
    expect(
      readOpportunityContacts([
        {
          ...current,
          contacts: [
            {
              ...original,
              verification: { ...original.verification, score: 100 },
            },
          ],
        },
      ]),
    ).toEqual([]);
    expect(
      readOpportunityContacts([
        { ...current, contacts: [{ ...original, role: "TENANT" }] },
      ]),
    ).toEqual([]);
    expect(
      readOpportunityContacts([
        { ...current, contacts: [{ ...original, phone: "not-a-phone" }] },
      ]),
    ).toEqual([]);
  });

  it("accepts precise archived TDLR provenance while preserving the original read permission", () => {
    const source = {
      sourceKey: "archive.tdlr_tabs",
      recordId: "TABS2026999999",
      url: "https://www.tdlr.texas.gov/TABS/Projects/TABS2026999999",
      observedAt: "2026-12-01T00:00:00Z",
      rawHash: `sha256:${"d".repeat(64)}`,
      license: "APPROVED" as const,
      licenseUrl: "https://www.tdlr.texas.gov/TABS/Projects/TABS2026999999",
      sourcePermissionStatus: "PUBLIC_READ" as const,
    };
    const contact = candidate({
      provenance: source,
      email: null,
      phone: "+1 512 555 0101",
    });
    const actual = readOpportunityContacts([
      { ...record([contact]), contactEvidence: [source] },
    ]);
    expect(actual).toHaveLength(1);
    expect(actual[0].provenance).toMatchObject({
      sourcePermissionStatus: "PUBLIC_READ",
      licenseUrl: source.url,
    });
    expect(
      readOpportunityContacts([
        {
          ...record([
            {
              ...contact,
              provenance: {
                ...source,
                url: "https://example.com/TABS2026999999",
              },
            },
          ]),
          contactEvidence: [source],
        },
      ]),
    ).toHaveLength(0);
  });
  it("preserves suppression when the same destination reappears under another source and ID", () => {
    const old = candidate({
      id: "old-directory",
      phone: "+1 (512) 555-0100",
      status: "SUPPRESSED",
    });
    const fresh = candidate({
      id: "new-website",
      phone: "512.555.0100",
      email: null,
      provenance: { ...old.provenance, sourceKey: "different-source" },
    });
    const differentOpportunity = {
      ...fresh,
      id: "different-opportunity",
      opportunityId: "another",
    };
    const emailOnly = {
      ...old,
      id: "blocked-email",
      phone: null,
      email: "Owner@Example.com",
    };
    const sameEmail = {
      ...fresh,
      id: "refreshed-email",
      phone: null,
      email: "owner@example.com",
    };
    const merged = mergeContactCandidates(
      [old, emailOnly],
      [fresh, sameEmail, differentOpportunity],
      [old.provenance.sourceKey],
    );
    expect(merged.find((item) => item.id === fresh.id)?.status).toBe(
      "SUPPRESSED",
    );
    expect(merged.find((item) => item.id === sameEmail.id)?.status).toBe(
      "SUPPRESSED",
    );
    expect(
      merged.find((item) => item.id === differentOpportunity.id)?.status,
    ).not.toBe("SUPPRESSED");
  });
  it("preserves a known do-not-contact decision when the same public source is refreshed", () => {
    const original = candidate({ status: "SUPPRESSED" });
    const refreshed = {
      ...original,
      status: "UNVERIFIED" as const,
      phone: "512-555-0100",
    };
    const other = candidate({
      id: "other",
      provenance: { ...original.provenance, sourceKey: "other.source" },
    });
    expect(
      mergeContactCandidates(
        [original, other],
        [refreshed],
        [original.provenance.sourceKey],
      ),
    ).toEqual([other, { ...refreshed, status: "SUPPRESSED" }]);
    expect(
      mergeContactCandidates([original], [], [original.provenance.sourceKey]),
    ).toEqual([original]);
  });

  it("accepts linked municipal applicant and contractor contact evidence without inventing a buyer", () => {
    const source = {
      sourceKey: "austin.construction_permits.commercial",
      recordId: "12345678",
      url: "https://data.austintexas.gov/resource/3syk-w9eu.json?project_id=12345678",
      observedAt: "2026-12-03T10:00:00.000Z",
      rawHash: `sha256:${"c".repeat(64)}`,
      license: "PUBLIC_DOMAIN" as const,
    };
    const contact = candidate({
      role: "Permit applicant · Example Builders LLC",
      email: null,
      phone: "+1 512-555-0100",
      status: "UNVERIFIED",
      provenance: source,
    });
    const value = {
      ...record([contact]),
      evidence: record().evidence.map((item) => ({
        ...item,
        sourceKey: source.sourceKey,
        recordId: source.recordId,
      })),
      contactEvidence: [source],
    };
    expect(readOpportunityContacts([value])).toEqual([contact]);
    expect(
      readOpportunityContacts([
        { ...value, contacts: [{ ...contact, role: "Owner" }] },
      ]),
    ).toEqual([]);
    expect(
      readOpportunityContacts([
        { ...value, contacts: [{ ...contact, email: "guessed@example.com" }] },
      ]),
    ).toEqual([]);
    expect(
      readOpportunityContacts([{ ...value, contactEvidence: [] }]),
    ).toEqual([]);
    expect(
      readOpportunityContacts([{ ...value, evidence: record().evidence }]),
    ).toEqual([]);
  });

  it("requires exact official municipal record URLs and keeps applicant organization association uncertain", () => {
    const source = {
      sourceKey: "austin.sign_banner_permits",
      recordId: "12345678",
      url: "https://data.austintexas.gov/resource/8wgz-z8nv.json?permit_id=12345678",
      observedAt: "2026-12-03T10:00:00.000Z",
      rawHash: `sha256:${"c".repeat(64)}`,
      license: "PUBLIC_DOMAIN" as const,
    };
    const contact = candidate({
      name: "Example Sign Company",
      role: "Associated organization (relationship unverified)",
      email: null,
      status: "UNVERIFIED",
      provenance: source,
    });
    const linked = record().evidence.map((item) => ({
      ...item,
      sourceKey: source.sourceKey,
      recordId: source.recordId,
    }));
    expect(
      readOpportunityContacts([
        { ...record([contact]), evidence: linked, contactEvidence: [source] },
      ]),
    ).toEqual([contact]);
    for (const url of [
      source.url.replace("12345678", "999"),
      source.url + "&extra=1",
      source.url.replace("data.austintexas.gov", "example.com"),
    ]) {
      const bad = { ...source, url };
      expect(
        readOpportunityContacts([
          {
            ...record([{ ...contact, provenance: bad }]),
            evidence: linked,
            contactEvidence: [bad],
          },
        ]),
      ).toEqual([]);
    }
  });

  it("returns only explicitly supplied contacts with matching source evidence", () => {
    expect(readOpportunityContacts([record([candidate()])])).toEqual([
      candidate(),
    ]);
  });

  it("does not invent a person, owner, or email when contacts are absent", () => {
    expect(readOpportunityContacts([record()])).toEqual([]);
    expect(
      readOpportunityContacts([
        record([
          {
            ...candidate({ name: null, email: null }),
            applicantName: "Applicant Example",
            contractorEmail: "contractor@example.com",
          },
        ]),
      ]),
    ).toEqual([]);
  });

  it("preserves unknown role, explicit contractor role, and suppression without verification claims", () => {
    const supplied = [
      candidate({
        id: "unknown",
        name: null,
        role: null,
        status: "UNVERIFIED",
        permission: "UNKNOWN",
      }),
      candidate({
        id: "contractor",
        role: "Contractor",
        status: "SUPPRESSED",
        permission: "ORG_PROVIDED",
      }),
    ];
    expect(readOpportunityContacts([record(supplied)])).toEqual(supplied);
  });

  it.each(["http", "https"])(
    "accepts an exact %s evidence API URL",
    (protocol) => {
      const url = `${protocol}://example.test/resource.json?record=one`;
      const value = record([
        candidate({ provenance: { ...candidate().provenance, url } }),
      ]);
      value.evidence = value.evidence.map((item) => ({ ...item, apiUrl: url }));
      expect(readOpportunityContacts([value])).toHaveLength(1);
    },
  );

  it.each([
    { sourceKey: "another.source" },
    { recordId: "another-record" },
    { rawHash: "sha256:another" },
    { url: "https://example.test/another-record" },
    { observedAt: "2026-09-02T01:00:00.000Z" },
    { observedAt: "not-an-instant" },
    { license: "PUBLIC_DOMAIN" },
  ])(
    "drops a contact when provenance does not match its own evidence: %j",
    (patch) => {
      const contact = {
        ...candidate(),
        provenance: { ...candidate().provenance, ...patch },
      };
      expect(readOpportunityContacts([record([contact])])).toEqual([]);
    },
  );

  it("does not borrow evidence from another opportunity", () => {
    const other = opportunityTestRecord("opportunity-2");
    const contact = candidate({
      provenance: {
        ...candidate().provenance,
        recordId: "opportunity-2-record",
      },
    });
    expect(readOpportunityContacts([record([contact]), other])).toEqual([]);
    expect(
      readOpportunityContacts([
        record([candidate({ opportunityId: "opportunity-2" })]),
      ]),
    ).toEqual([]);
  });

  it("rejects cross-organization inputs and explicit mismatched ownership", () => {
    expect(
      readOpportunityContacts([
        record([candidate()]),
        { ...record(), organizationId: "other-organization" },
      ]),
    ).toEqual([]);
    expect(
      readOpportunityContacts([
        record([{ ...candidate(), organizationId: "other-organization" }]),
      ]),
    ).toEqual([]);
    expect(
      readOpportunityContacts([
        record([candidate({ businessName: "Another business" })]),
      ]),
    ).toEqual([]);
    expect(
      readOpportunityContacts([
        record([candidate({ address: "Another address" })]),
      ]),
    ).toEqual([]);
  });

  it.each([
    null,
    {},
    { ...candidate(), id: "" },
    { ...candidate(), status: "VERIFIED" },
    { ...candidate(), permission: "OUTREACH_CONSENT" },
    { ...candidate(), email: "not-an-email" },
    { ...candidate(), phone: 5125550101 },
    { ...candidate(), provenance: null },
  ])("fails closed for malformed contact input: %j", (contact) => {
    expect(readOpportunityContacts([record([contact])])).toEqual([]);
  });

  it.each([
    "javascript:alert(1)",
    "ftp://example.test/source",
    "https://user:password@example.test/source",
  ])("rejects unsafe source URLs even when copied into evidence", (url) => {
    const value = record([
      candidate({ provenance: { ...candidate().provenance, url } }),
    ]);
    value.evidence = value.evidence.map((item) => ({ ...item, url }));
    expect(readOpportunityContacts([value])).toEqual([]);
  });

  it("returns immutable copies and does not mutate source-provided contact data", () => {
    const original = candidate();
    const result = readOpportunityContacts([record([original])]);
    expect(Object.isFrozen(result)).toBe(true);
    expect(Object.isFrozen(result[0])).toBe(true);
    expect(Object.isFrozen(result[0]?.provenance)).toBe(true);
    original.email = "changed@example.com";
    original.provenance.url = "https://example.test/changed";
    expect(result[0]?.email).toBe("taylor@example.com");
    expect(result[0]?.provenance.url).toBe("https://example.test/source");
  });
});

it("accepts independent government organization-phone evidence without changing purchase evidence", () => {
  const record = opportunityTestRecord("source-medical");
  const source = {
    sourceKey: "cms.nppes.organizations",
    recordId: "1234567890",
    url: "https://npiregistry.cms.hhs.gov/provider-view/1234567890",
    observedAt: "2026-12-03T10:00:00.000Z",
    rawHash: `sha256:${"b".repeat(64)}`,
    license: "PUBLIC_DOMAIN" as const,
  };
  const candidate = {
    id: "office-contact",
    opportunityId: record.id,
    name: null,
    role: "Organization office",
    email: null,
    phone: "+1 (512) 555-0100",
    status: "UNVERIFIED",
    permission: "PUBLIC_SOURCE",
    provenance: source,
  };
  const input = { ...record, contactEvidence: [source], contacts: [candidate] };
  expect(readOpportunityContacts([input])).toHaveLength(1);
  expect(input.evidence).toEqual(record.evidence);
  expect(input.sourceCount).toBe(record.sourceCount);
  expect(
    readOpportunityContacts([
      {
        ...input,
        contactEvidence: [{ ...source, url: "https://example.com/unapproved" }],
      },
    ]),
  ).toEqual([]);
});

it.each([
  { name: "Synthetic Person" },
  { name: "" },
  { name: undefined },
  { email: "fixture@example.com" },
  { email: "" },
  { email: undefined },
  { role: "Decision maker" },
  { status: "SOURCE_PROVIDED" },
  { permission: "ORG_PROVIDED" },
  { phone: null },
  { phone: "   " },
])(
  "rejects CMS candidates outside the public office-phone contract: %j",
  (patch) => {
    const record = opportunityTestRecord("source-medical");
    const source = {
      sourceKey: "cms.nppes.organizations",
      recordId: "1234567890",
      url: "https://npiregistry.cms.hhs.gov/provider-view/1234567890",
      observedAt: "2026-12-03T10:00:00.000Z",
      rawHash: `sha256:${"b".repeat(64)}`,
      license: "PUBLIC_DOMAIN" as const,
    };
    const candidate = {
      id: `${record.id}:nppes:1234567890`,
      opportunityId: record.id,
      name: null,
      role: "Organization office",
      email: null,
      phone: "+1 (512) 555-0100",
      status: "UNVERIFIED",
      permission: "PUBLIC_SOURCE",
      provenance: source,
      ...patch,
    };
    expect(
      readOpportunityContacts([
        {
          ...record,
          contactEvidence: [source],
          contacts: [candidate],
        },
      ]),
    ).toEqual([]);
  },
);

function merchantCandidate(
  sourceKey: "merchant.osm" | "merchant.official_website" = "merchant.osm",
): OpportunityContactCandidate {
  const website = "https://merchant.example.com/";
  const official = sourceKey === "merchant.official_website";
  return candidate({
    id: "merchant-contact-fixture",
    name: null,
    role: "Business contact",
    phone: "512-555-0100",
    email: null,
    status: "UNVERIFIED",
    permission: "PUBLIC_SOURCE",
    merchantName: "Example Coffee",
    website,
    contactKind: "BUSINESS_CHANNEL",
    purchasingAuthority: "UNCONFIRMED",
    provenance: {
      sourceKey,
      recordId: official ? `sha256:${"b".repeat(64)}` : "node:123",
      url: official ? website : "https://www.openstreetmap.org/node/123",
      observedAt: "2026-12-03T12:00:00.000Z",
      rawHash: `sha256:${"c".repeat(64)}`,
      license: "APPROVED",
      licenseUrl: official
        ? website
        : "https://opendatacommons.org/licenses/odbl/1.0/",
      attribution: official
        ? "Public business facts from the merchant website"
        : "© OpenStreetMap contributors · ODbL",
    },
  });
}

function merchantRecord(contact: OpportunityContactCandidate) {
  return { ...record([contact]), contactEvidence: [contact.provenance] };
}

describe("merchant contact evidence", () => {
  it.each(["node", "way", "relation"])(
    "preserves an independently evidenced OSM %s business channel and its license",
    (type) => {
      const original = merchantCandidate();
      const contact = {
        ...original,
        provenance: {
          ...original.provenance,
          recordId: `${type}:123`,
          url: `https://www.openstreetmap.org/${type}/123`,
        },
      };
      expect(readOpportunityContacts([merchantRecord(contact)])).toEqual([
        contact,
      ]);
    },
  );

  it("keeps a matched OSM business channel when no website was published", () => {
    const { website: _website, ...contact } = merchantCandidate();
    expect(readOpportunityContacts([merchantRecord(contact)])).toEqual([
      contact,
    ]);
  });

  it("accepts a first-party relevant person as a candidate with unconfirmed purchasing authority", () => {
    const contact: OpportunityContactCandidate = {
      ...merchantCandidate("merchant.official_website"),
      name: "Casey Example",
      role: "Owner",
      phone: null,
      email: "casey@example.com",
      contactKind: "PERSON",
    };
    expect(readOpportunityContacts([merchantRecord(contact)])).toEqual([
      contact,
    ]);
  });

  it("accepts an independently evidenced first-party contact page on the merchant origin", () => {
    const original = merchantCandidate("merchant.official_website");
    const contact = {
      ...original,
      provenance: {
        ...original.provenance,
        url: "https://merchant.example.com/contact",
        licenseUrl: "https://merchant.example.com/contact",
      },
    };
    expect(readOpportunityContacts([merchantRecord(contact)])).toEqual([
      contact,
    ]);
  });

  it.each<Record<string, unknown>>([
    { name: null, contactKind: "PERSON", role: "Owner" },
    { name: "Casey Example", contactKind: "PERSON", role: null },
    { name: "Casey Example", contactKind: "BUSINESS_CHANNEL" },
    { website: undefined },
    { purchasingAuthority: "VERIFIED" },
    { status: "SOURCE_PROVIDED" },
  ])(
    "rejects a first-party candidate outside its factual role/website contract: %j",
    (patch) => {
      const contact = merchantCandidate("merchant.official_website");
      expect(
        readOpportunityContacts([
          { ...merchantRecord(contact), contacts: [{ ...contact, ...patch }] },
        ]),
      ).toEqual([]);
    },
  );

  it.each([
    "http://merchant.example.com/",
    "https://127.0.0.1/",
    "https://[::ffff:127.0.0.1]/",
    "https://metadata.internal/",
  ])("rejects a copied unsafe first-party proof URL: %s", (url) => {
    const original = merchantCandidate("merchant.official_website");
    const contact = {
      ...original,
      website: url,
      provenance: { ...original.provenance, url, licenseUrl: url },
    };
    expect(readOpportunityContacts([merchantRecord(contact)])).toEqual([]);
  });

  it.each<Record<string, unknown>>([
    { status: "SOURCE_PROVIDED" },
    { permission: "ORG_PROVIDED" },
    { purchasingAuthority: "VERIFIED" },
    { purchasingAuthority: undefined },
    { contactKind: "DECISION_MAKER" },
    { contactKind: undefined },
    { merchantName: undefined },
    { merchantName: " " },
    { merchantName: 123 },
    { role: "Verified buyer" },
    { name: "Casey Example", contactKind: "PERSON", role: "Owner" },
  ])(
    "rejects OSM claims outside its candidate business-channel contract: %j",
    (patch) => {
      const contact = merchantCandidate();
      expect(
        readOpportunityContacts([
          { ...merchantRecord(contact), contacts: [{ ...contact, ...patch }] },
        ]),
      ).toEqual([]);
    },
  );

  it.each<Record<string, unknown>>([
    { recordId: "node:00123" },
    { recordId: "node:-123" },
    { recordId: "area:123" },
    { url: "https://www.openstreetmap.org/node/124" },
    { url: "https://www.openstreetmap.org/node/123?extra=1" },
    { url: "https://www.openstreetmap.org.evil.example/node/123" },
    { rawHash: "sha256:unverified" },
    { license: "PUBLIC_DOMAIN" },
    { licenseUrl: "https://example.com/license" },
    { licenseUrl: undefined },
    { attribution: "" },
    { attribution: undefined },
  ])("rejects copied but invalid OSM proof metadata: %j", (patch) => {
    const original = merchantCandidate();
    const provenance = { ...original.provenance, ...patch };
    expect(
      readOpportunityContacts([
        {
          ...record([{ ...original, provenance }]),
          contactEvidence: [provenance],
        },
      ]),
    ).toEqual([]);
  });

  it.each<Record<string, unknown>>([
    { recordId: "https://merchant.example.com/" },
    { rawHash: "sha256:invalid" },
    { license: "PUBLIC_DOMAIN" },
    { licenseUrl: null },
    { licenseUrl: "https://other.example.com/" },
    { attribution: undefined },
  ])("rejects copied but invalid first-party proof metadata: %j", (patch) => {
    const original = merchantCandidate("merchant.official_website");
    const provenance = { ...original.provenance, ...patch };
    expect(
      readOpportunityContacts([
        {
          ...record([{ ...original, provenance }]),
          contactEvidence: [provenance],
        },
      ]),
    ).toEqual([]);
  });

  it.each([
    "http://merchant.example.com/",
    "https://user:password@merchant.example.com/",
    "https://127.0.0.1/",
    "https://10.0.0.1/",
    "https://[::1]/",
    "https://localhost/",
    "https://shop.local/",
    "https://merchant.example.com:8443/",
    "https://merchant.example.com/\ncontact",
  ])(
    "rejects an unsafe merchant website even with otherwise valid source proof: %s",
    (website) => {
      const contact = { ...merchantCandidate(), website };
      expect(readOpportunityContacts([merchantRecord(contact)])).toEqual([]);
    },
  );

  it("rejects a first-party source URL on another origin even if its evidence was copied", () => {
    const original = merchantCandidate("merchant.official_website");
    const contact = {
      ...original,
      provenance: {
        ...original.provenance,
        url: "https://other.example.com/",
        licenseUrl: "https://other.example.com/",
      },
    };
    expect(readOpportunityContacts([merchantRecord(contact)])).toEqual([]);
  });

  it("does not promote merchant evidence from the purchase-evidence list", () => {
    const contact = merchantCandidate();
    const value = merchantRecord(contact);
    expect(
      readOpportunityContacts([
        {
          ...value,
          contactEvidence: [],
          evidence: value.evidence.map((item) => ({
            ...item,
            ...contact.provenance,
            licenseUrl: contact.provenance.licenseUrl ?? null,
          })),
        },
      ]),
    ).toEqual([]);
  });

  it("rejects an invented merchant source even if copied into parent evidence", () => {
    const original = merchantCandidate();
    const contact = {
      ...original,
      provenance: { ...original.provenance, sourceKey: "merchant.invented" },
    };
    const value = merchantRecord(contact);
    expect(
      readOpportunityContacts([
        {
          ...value,
          evidence: value.evidence.map((item) => ({
            ...item,
            ...contact.provenance,
            licenseUrl: contact.provenance.licenseUrl ?? null,
          })),
        },
      ]),
    ).toEqual([]);
  });

  it("requires exact independent evidence time, content hash and record URL", () => {
    const contact = merchantCandidate("merchant.official_website");
    for (const patch of [
      { observedAt: "2026-12-03T12:00:00Z" },
      { rawHash: `sha256:${"d".repeat(64)}` },
      { recordId: `sha256:${"d".repeat(64)}` },
      { url: "https://merchant.example.com/contact" },
    ]) {
      expect(
        readOpportunityContacts([
          {
            ...merchantRecord(contact),
            contactEvidence: [{ ...contact.provenance, ...patch }],
          },
        ]),
      ).toEqual([]);
    }
  });

  it("preserves suppression and parent ownership on merchant contacts", () => {
    const contact = { ...merchantCandidate(), status: "SUPPRESSED" as const };
    const value = merchantRecord(contact);
    expect(readOpportunityContacts([value])).toEqual([contact]);
    expect(
      readOpportunityContacts([
        { ...value, contacts: [{ ...contact, opportunityId: "other" }] },
      ]),
    ).toEqual([]);
    expect(
      readOpportunityContacts([
        { ...value, contacts: [{ ...contact, organizationId: "other" }] },
      ]),
    ).toEqual([]);
    expect(
      readOpportunityContacts([
        { ...value, contactEvidence: [] },
        { ...value, id: "other", contacts: [] },
      ]),
    ).toEqual([]);
  });
});

it("reads a social-only business channel but rejects unsafe profile routes", () => {
  const contact = {
    ...merchantCandidate(),
    phone: null,
    socialLinks: [
      {
        platform: "INSTAGRAM" as const,
        url: "https://www.instagram.com/qa_example_store/",
      },
    ],
  };
  expect(readOpportunityContacts([merchantRecord(contact)])).toEqual([contact]);
  for (const url of [
    "javascript:alert(1)",
    "https://instagram.com.evil.example/qa/",
    "https://www.instagram.com/p/example/",
    "http://www.instagram.com/qa/",
    "https://user:secret@instagram.com/qa/",
  ]) {
    const unsafe = {
      ...contact,
      socialLinks: [{ platform: "INSTAGRAM" as const, url }],
    };
    expect(readOpportunityContacts([merchantRecord(unsafe)])).toEqual([]);
  }
});

it("retains suppression when a social-only channel appears from another source", () => {
  const socialLinks = [
    {
      platform: "INSTAGRAM" as const,
      url: "https://www.instagram.com/qa_example_store/",
    },
  ] as const;
  const previous = {
    ...merchantCandidate(),
    phone: null,
    socialLinks,
    status: "SUPPRESSED" as const,
  };
  const incoming = {
    ...previous,
    id: "other-provider",
    status: "UNVERIFIED" as const,
    provenance: { ...previous.provenance, sourceKey: "merchant.overture" },
  };
  expect(
    mergeContactCandidates([previous], [incoming], []).at(-1)?.status,
  ).toBe("SUPPRESSED");
});

it("accepts exact directory provenance and rejects copied mismatched releases or provider URLs", () => {
  const proofs = [
    {
      sourceKey: "merchant.overture",
      recordId: "2026-11-18.0:12345678-1234-1234-1234-123456789012",
      url: "https://overturemaps-us-west-2.s3.amazonaws.com/release/2026-11-18.0/theme=places/type=place/part-00000.parquet",
      licenseUrl: "https://docs.overturemaps.org/attribution/",
      attribution: "Overture Maps Foundation and original providers",
    },
    {
      sourceKey: "merchant.alltheplaces",
      recordId: "2026-11-28-13-27-10:qa_spider:qa-id",
      url: "https://alltheplaces-data.openaddresses.io/runs/2026-11-28-13-27-10/output/qa_spider.geojson",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
      attribution: "AllThePlaces contributors",
    },
  ];
  for (const proof of proofs) {
    const contact = {
      ...merchantCandidate(),
      provenance: { ...merchantCandidate().provenance, ...proof },
    };
    expect(readOpportunityContacts([merchantRecord(contact)])).toEqual([
      contact,
    ]);
    for (const patch of [
      { attribution: "invented" },
      { url: proof.url + "?extra=1" },
      { rawHash: "sha256:invalid" },
      { licenseUrl: "https://example.com/license" },
    ]) {
      const bad = {
        ...contact,
        provenance: { ...contact.provenance, ...patch },
      };
      expect(readOpportunityContacts([merchantRecord(bad)])).toEqual([]);
    }
  }
});
