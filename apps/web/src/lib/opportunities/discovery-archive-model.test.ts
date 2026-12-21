import { describe, expect, it } from "vitest";

import {
  projectDiscoveryArchive,
  readDiscoveryArchiveBatch,
} from "./discovery-archive-model";
import { readOpportunityContacts } from "./contact-read-model";

const scope = {
  organizationId: "7",
  regionKey: "US-TX-AUSTIN",
  asOf: "2026-12-05T12:00:00.000Z",
};

function provenance(patch: Record<string, unknown> = {}) {
  return {
    sourceKey: "contact:tdlr-tenant",
    recordId: "TABS2027009999",
    url: "https://www.tdlr.texas.gov/TABS/Projects/TABS2027009999",
    observedAt: "2026-12-04T08:00:00.000Z",
    rawHash: `sha256:${"b".repeat(64)}`,
    permissionStatus: "PUBLIC_READ",
    permissionUrl: "https://www.tdlr.texas.gov/TABS/Projects/TABS2027009999",
    ...patch,
  };
}

function contact(patch: Record<string, unknown> = {}) {
  return {
    id: "31",
    name: "Taylor Fixture",
    role: "Project tenant",
    contactKind: "PERSON",
    channel: "PHONE",
    contactValue: "+1 (512) 555-0127",
    identityStatus: "VERIFIED",
    buyerAuthority: "UNKNOWN",
    reachability: "UNKNOWN",
    permissionStatus: "PUBLIC_BUSINESS",
    suppressionStatus: "UNASSESSED",
    verification: {
      state: "VERIFIED_MULTI_SOURCE",
      independentIdentityChannels: 2,
      independentContactChannels: 2,
      score: 90,
      ruleVersion: "fixture-cross-check-v1",
    },
    evidenceProvenance: [
      provenance(),
      provenance({
        sourceKey: "contact:merchant-website",
        recordId: "fixture-cafe-website",
        url: "https://fictionalcafe.example.com/contact",
        permissionUrl: "https://fictionalcafe.example.com/contact",
        rawHash: `sha256:${"c".repeat(64)}`,
      }),
    ],
    ...patch,
  };
}

function item(patch: Record<string, unknown> = {}) {
  return {
    id: "11",
    leadKey: "fixture-early-restaurant",
    organizationId: "7",
    regionKey: "US-TX-AUSTIN",
    businessName: "Fictional Cedar Cafe",
    address: "100 Fictional Cedar St, Austin, TX 78701",
    unit: "101",
    plannedUse: "Restaurant finish-out",
    appliedOn: "2026-11-20",
    signCheckStatus: "NO_MATCH_IN_SCOPE",
    signCheckedAt: "2026-12-05T08:00:00.000Z",
    signCheckEvidence: {
      queryScope: "Same building and unit 101; pending and issued records",
      sources: ["TX-AUSTIN-SIGN-PERMITS"],
    },
    supplierSelection: "UNKNOWN",
    identityStatus: "VERIFIED",
    qualificationVersion: "storefront-application-v1",
    renovationEvidence: provenance({
      sourceKey: "TX-AUSTIN-PLAN-REVIEW",
      recordId: "fictional-pr-11",
      url: "https://permits.example.com/application/fictional-pr-11",
      permissionUrl: "https://permits.example.com/terms",
      permitNumber: "2026-FIXTURE PR",
      recordStatus: "In Review",
    }),
    contacts: [contact()],
    ...patch,
  };
}

function envelope(items: readonly unknown[] = [item()]) {
  return {
    regionKey: "US-TX-AUSTIN",
    coverageStatus: "PARTIAL",
    checkedAt: scope.asOf,
    sourceStatus: [],
    items,
  };
}

function catalogContact() {
  const sources = [
    {
      sourceKey: "contact:fixture-merchant-locator",
      sourceFamily: "merchant-website|merchant-website",
      independenceKey: "fictional-cafe-first-party",
      firstParty: true,
      recordId: "public-locator-result",
      url: "https://fictionalcafe.example.com/locations/search?city=Austin",
      permissionUrl: "https://fictionalcafe.example.com/robots.txt",
      rawHash: `sha256:${"e".repeat(64)}`,
    },
    {
      sourceKey: "contact:fixture-store-directory",
      sourceFamily: "fixture-directory|business-directory",
      independenceKey: "fictional-independent-directory",
      firstParty: false,
      recordId: "fixture-store-page",
      url: "https://storedirectory.example.com/fictional-cafe/",
      permissionUrl: "https://storedirectory.example.com/robots.txt",
      rawHash: `sha256:${"f".repeat(64)}`,
    },
  ];
  return contact({
    name: null,
    role: null,
    contactKind: "BUSINESS_CHANNEL",
    suppressionStatus: "CLEAR",
    verification: {
      state: "VERIFIED_MULTI_SOURCE",
      independentIdentityChannels: 2,
      independentContactChannels: 2,
      independentRoleChannels: 0,
      hasFirstPartyContact: true,
      hasAuthoritativeGovernmentContact: false,
      hasConflict: false,
      score: 90,
      ruleVersion: "contact-multisource-v2",
    },
    evidenceProvenance: sources.flatMap((source) =>
      ["IDENTITY", "CONTACT_VALUE"].map((claimType) =>
        provenance({ ...source, claimType }),
      ),
    ),
  });
}

describe("projectDiscoveryArchive", () => {
  describe("direct official application contact records", () => {
    function primaryContact(patch: Record<string, unknown> = {}) {
      const proof = {
        ...provenance({
          sourceKey: "us-nd-fargo-commercial-plan-reviews",
          recordId: "fixture-primary-permit-detail",
          url: "https://permits.fargond.gov/PrmtView.aspx?ref=FIXTURE",
          permissionUrl: "https://permits.fargond.gov/",
        }),
        fieldSelector: "table[0] td:Contact Phone Number",
      };
      return {
        ...contact(),
        role: "CONTRACTOR",
        suppressionStatus: "CLEAR",
        verification: {
          state: "PRIMARY_APPLICATION_RECORD",
          ruleVersion: "primary-application-record-v1",
          score: null,
          method: "PRIMARY_APPLICATION_RECORD",
          sourceRole: "CONTRACTOR",
          hasConflict: false,
          primaryRecord: proof,
        },
        evidenceProvenance: [proof],
        ...patch,
      };
    }

    it.each(["PHONE", "EMAIL"])(
      "carries one exact original %s proof into Contacts without a multisource score",
      (channel) => {
        const original = primaryContact({
          channel,
          contactValue:
            channel === "PHONE" ? "+1 212 555 0140" : "gc@fixture.example",
        });
        const [record] = projectDiscoveryArchive(
          envelope([item({ contacts: [original] })]),
          scope,
        );
        expect(record?.contacts).toHaveLength(1);
        const [actual] = readOpportunityContacts(record ? [record] : []);
        expect(actual).toMatchObject({
          role: "CONTRACTOR",
          purchasingAuthority: "UNCONFIRMED",
          status: "SOURCE_PROVIDED",
          verification: {
            state: "PRIMARY_APPLICATION_RECORD",
            method: "PRIMARY_APPLICATION_RECORD",
            score: null,
            sourceRole: "CONTRACTOR",
          },
          provenance: { sourceKey: "us-nd-fargo-commercial-plan-reviews" },
        });
        expect(actual?.verification).not.toHaveProperty(
          "independentContactChannels",
        );
      },
    );

    it("keeps an original contractor contact readable when business identity is unknown", () => {
      const [record] = projectDiscoveryArchive(
        envelope([
          item({
            businessName: null,
            identityStatus: "UNKNOWN",
            contacts: [primaryContact()],
          }),
        ]),
        scope,
      );
      expect(record?.businessName).toBe("Restaurant finish-out");
      expect(record?.discovery.identityStatus).toBe("UNKNOWN");
      expect(record?.contacts).toHaveLength(1);
      const [actual] = readOpportunityContacts(record ? [record] : []);
      expect(actual).toMatchObject({
        businessName: "Restaurant finish-out",
        merchantName: "Business not identified",
        role: "CONTRACTOR",
        purchasingAuthority: "UNCONFIRMED",
        verification: {
          state: "PRIMARY_APPLICATION_RECORD",
          sourceRole: "CONTRACTOR",
          score: null,
        },
      });
    });

    it.each([
      "MERCHANT_ORIGIN",
      "WRONG_SOURCE_KEY",
      "WRONG_PATH",
      "PROOF_HASH",
      "PROOF_RECORD",
      "PROOF_PERMISSION",
      "PROOF_FIELD",
      "NO_EVIDENCE",
      "ROLE_PROMOTION",
      "FAKE_SCORE",
      "CONFLICT",
      "FAKE_FAMILIES",
      "PROOF_TIME",
      "PROOF_PERMISSION_URL",
    ])("rejects an invalid primary proof: %s", (reason) => {
      const original = primaryContact();
      const verification: Record<string, unknown> = {
        ...original.verification,
      };
      const proof = { ...original.verification.primaryRecord };
      if (reason === "MERCHANT_ORIGIN")
        proof.url = "https://merchant.example.com/PrmtView.aspx?ref=FIXTURE";
      if (reason === "WRONG_SOURCE_KEY")
        proof.sourceKey = "contact:merchant-website";
      if (reason === "WRONG_PATH")
        proof.url = "https://permits.fargond.gov/help";
      if (reason === "PROOF_HASH") proof.rawHash = `sha256:${"e".repeat(64)}`;
      if (reason === "PROOF_RECORD") proof.recordId = "another-primary-record";
      if (reason === "PROOF_PERMISSION") proof.permissionStatus = "NOT_ALLOWED";
      if (reason === "PROOF_FIELD") proof.fieldSelector = "";
      if (reason === "ROLE_PROMOTION") verification.sourceRole = "TENANT";
      if (reason === "FAKE_SCORE") verification.score = 100;
      if (reason === "CONFLICT") verification.hasConflict = true;
      if (reason === "FAKE_FAMILIES")
        verification.independentContactChannels = 2;
      if (reason === "PROOF_TIME") proof.observedAt = "2026-12-04T09:00:00Z";
      if (reason === "PROOF_PERMISSION_URL")
        proof.permissionUrl = "https://permits.fargond.gov/another-policy";
      const [record] = projectDiscoveryArchive(
        envelope([
          item({
            contacts: [
              {
                ...original,
                verification: { ...verification, primaryRecord: proof },
                ...(reason === "NO_EVIDENCE" ? { evidenceProvenance: [] } : {}),
              },
            ],
          }),
        ]),
        scope,
      );
      expect(record?.contacts).toEqual([]);
    });

    it.each([
      [
        "contact:tdlr-tenant",
        "TABS2026999999",
        "https://www.tdlr.texas.gov/TABS/Projects/TABS2026999999",
      ],
      [
        "us-la-new-orleans-submitted-building",
        "fixture-case",
        "https://onestopapp.nola.gov/PrmtView.aspx?ref=FIXTURE",
      ],
      [
        "us-ny-nyc-dob-now-job-application-filings",
        "fixture-case",
        "https://data.cityofnewyork.us/resource/w9ak-ipjd.json",
      ],
      [
        "us-il-chicago-issued-permits",
        "fixture-case",
        "https://data.cityofchicago.org/resource/ydr8-5enu.json",
      ],
      [
        "WA-SEATTLE-BUILDING-PERMITS",
        "fixture-case",
        "https://data.seattle.gov/resource/76t5-zqzr.json",
      ],
    ])(
      "accepts only the explicit original source contract: %s",
      (sourceKey, recordId, url) => {
        const original = primaryContact();
        const primaryRecord = {
          ...original.verification.primaryRecord,
          sourceKey,
          recordId,
          url,
          permissionUrl: new URL(url).origin + "/",
        };
        const [record] = projectDiscoveryArchive(
          envelope([
            item({
              contacts: [
                {
                  ...original,
                  role: "PROPERTY_OWNER",
                  verification: {
                    ...original.verification,
                    sourceRole: "PROPERTY_OWNER",
                    primaryRecord,
                  },
                  evidenceProvenance: [primaryRecord],
                },
              ],
            }),
          ]),
          scope,
        );
        const [actual] = readOpportunityContacts(record ? [record] : []);
        expect(actual?.role).toBe("PROPERTY_OWNER");
        expect(actual?.verification?.score).toBeNull();
      },
    );

    it("retains a primary suppression and keeps unknown permission rejected", () => {
      const [suppressed] = projectDiscoveryArchive(
        envelope([
          item({
            contacts: [primaryContact({ suppressionStatus: "SUPPRESSED" })],
          }),
        ]),
        scope,
      );
      expect(
        readOpportunityContacts(suppressed ? [suppressed] : [])[0]?.status,
      ).toBe("SUPPRESSED");
      const [denied] = projectDiscoveryArchive(
        envelope([
          item({
            contacts: [primaryContact({ permissionStatus: "REVIEW_REQUIRED" })],
          }),
        ]),
        scope,
      );
      expect(denied?.contacts).toEqual([]);
    });

    it("does not create contact rows for an anonymous public archive or a name-only original", () => {
      const original = primaryContact();
      const anonymous = projectDiscoveryArchive(
        {
          ...envelope([
            item({ organizationId: "public", contacts: [original] }),
          ]),
        },
        { ...scope, organizationId: "public" },
      );
      expect(anonymous[0]?.contacts).toEqual([]);
      const [nameOnly] = projectDiscoveryArchive(
        envelope([
          item({ contacts: [primaryContact({ contactValue: null })] }),
        ]),
        scope,
      );
      expect(nameOnly?.contacts).toEqual([]);
    });
  });

  describe("reviewed Fargo new customer-facing buildings", () => {
    const fargoScope = {
      organizationId: "7",
      regionKey: "US:ND:CITY:FARGO",
      asOf: "2026-12-09T08:00:00.000Z",
    };
    function newBuilding(patch: Record<string, unknown> = {}) {
      return {
        ...item(),
        regionKey: fargoScope.regionKey,
        address: "100 Fictional Fitness Ave",
        unit: null,
        businessName: null,
        identityStatus: "UNKNOWN",
        plannedUse: "New fitness venue building",
        appliedOn: "2026-12-07",
        qualificationVersion: "fargo-open-commercial-storefront-v2",
        signCheckStatus: "NOT_CHECKED",
        signCheckedAt: null,
        signCheckEvidence: {},
        contacts: [],
        renovationEvidence: provenance({
          sourceKey: "us-nd-fargo-commercial-plan-reviews",
          recordId: "2612-9999-NEWC",
          url: "https://permits.fargond.gov/Dashboard.aspx?report=permitReviewsPrmtTableDiv",
          permissionUrl: "https://permits.fargond.gov/",
          observedAt: "2026-12-08T08:00:00.000Z",
          permitNumber: "2612-9999-NEWC",
          recordStatus: "Pending",
        }),
        facts: {
          permitNumber: "2612-9999-NEWC",
          permitType: "New Building",
          workClass: "New Building",
          description:
            "New building for a customer-facing fitness venue; signage scope requires verification.",
          industryLabel: "Fitness venue",
          city: "Fargo",
          stateCode: "ND",
          sourceAgency: "City of Fargo",
        },
        ...patch,
      };
    }
    function project(patch: Record<string, unknown> = {}) {
      return projectDiscoveryArchive(
        {
          ...envelope([newBuilding(patch)]),
          regionKey: fargoScope.regionKey,
          checkedAt: fargoScope.asOf,
        },
        fargoScope,
      );
    }

    it("preserves a sourced fitness NEWC without inventing renovation intent or contacts", () => {
      const [record] = project();
      expect(record).toMatchObject({
        signal: "New building",
        signalDate: "2026-12-07",
        score: null,
        bucket: "UNSCORED",
        scorePolicyVersion: null,
        scoreBreakdown: null,
        contacts: [],
        discovery: {
          plannedUse: "New fitness venue building",
          identityStatus: "UNKNOWN",
          supplierSelection: "UNKNOWN",
          qualificationVersion: "fargo-open-commercial-storefront-v2",
          facts: {
            permitNumber: "2612-9999-NEWC",
            permitType: "New Building",
            workClass: "New Building",
          },
          signCheck: { status: "NOT_CHECKED" },
        },
      });
      expect(record?.evidence[0]).toMatchObject({
        recordId: "2612-9999-NEWC",
        rawHash: provenance().rawHash,
        sourcePermissionStatus: "PUBLIC_READ",
      });
    });

    it("uses actual building class for an already qualified retail NEWC too", () => {
      const [record] = project({
        plannedUse: "New retail store building",
        facts: {
          ...newBuilding().facts,
          description: "New building for a customer-facing retail store.",
          industryLabel: "Retail store",
        },
      });
      expect(record?.signal).toBe("New building");
      expect(record?.score).toBeNull();
    });

    it.each([
      "New residential building with a fitness room.",
      "Repair-only work for the fitness venue.",
      "Commercial shell only; no fitness tenant established.",
      "New office building with fitness equipment.",
      "New warehouse building for fitness equipment storage.",
      "New building, not a fitness venue.",
      "New building with no gym or fitness venue.",
    ])("rejects an incompatible or negated scope: %s", (description) => {
      expect(
        project({ facts: { ...newBuilding().facts, description } }),
      ).toEqual([]);
    });

    it.each([
      { workClass: "Remodel / Repair" },
      { permitType: "Remodel / Repair" },
      { permitNumber: "2612-9998-NEWC" },
      { workClass: null },
      { description: null },
    ])("requires compatible source-backed building facts: %j", (patch) => {
      expect(project({ facts: { ...newBuilding().facts, ...patch } })).toEqual(
        [],
      );
    });

    it.each([
      { qualificationVersion: "fargo-open-commercial-storefront-v1" },
      { plannedUse: "New fitness venue building storefront" },
      { appliedOn: "2026-10-01" },
      { appliedOn: "2026-12-10" },
      { appliedOn: "2026-02-30" },
    ])("does not bypass qualification, use or date gates: %j", (patch) => {
      expect(project(patch)).toEqual([]);
    });

    it.each([
      { sourceKey: "unreviewed-government-source" },
      { recordId: "2612-9999-REN" },
      { permissionStatus: "NOT_ALLOWED" },
      { rawHash: "sha256:invalid" },
      { url: "https://unrelated.example.com/application" },
    ])("requires exact permitted primary provenance: %j", (patch) => {
      expect(
        project({
          renovationEvidence: {
            ...newBuilding().renovationEvidence,
            ...patch,
          },
        }),
      ).toEqual([]);
    });

    it("keeps the contact publication gate for a qualified new building", () => {
      const [record] = project({
        contacts: [contact({ identityStatus: "CANDIDATE" })],
      });
      expect(record).toBeDefined();
      expect(record?.contacts).toEqual([]);
      expect(readOpportunityContacts(record ? [record] : [])).toEqual([]);
    });

    it("keeps actual Fargo renovation scoring and labels unchanged", () => {
      const [record] = project({
        plannedUse: "New restaurant tenant interior renovation",
        renovationEvidence: {
          ...newBuilding().renovationEvidence,
          recordId: "2612-9998-REN",
        },
        facts: {
          ...newBuilding().facts,
          permitNumber: "2612-9998-REN",
          permitType: "Remodel / Repair",
          workClass: "Commercial interior renovation",
          description: "Interior renovation for a new restaurant tenant.",
          industryLabel: "Restaurant",
        },
      });
      expect(record?.signal).toBe("Tenant improvement");
      expect(record?.scorePolicyVersion).toBe("phase1-v4");
      expect(record?.scoreBreakdown?.intent).toBe(48);
    });
  });

  function overtureContact() {
    const value = catalogContact();
    value.evidenceProvenance = value.evidenceProvenance.map((source, index) =>
      index < 2
        ? source
        : {
            ...source,
            sourceKey: "contact:overture-places",
            sourceFamily: "overture|open-directory",
            independenceKey: "upstream:meta",
            url: "https://overturemaps-us-west-2.s3.amazonaws.com/release/2026-11-18.0/theme=places/type=place/part-fixture.zstd.parquet",
            permissionUrl: "https://docs.overturemaps.org/attribution/",
          },
    );
    return value;
  }

  it("retains a reviewed Overture Places source with its actual S3 record URL and official license attribution", () => {
    const records = projectDiscoveryArchive(
      envelope([item({ contacts: [overtureContact()] })]),
      scope,
    );
    expect(readOpportunityContacts(records)).toHaveLength(1);
  });

  it("keeps the exact parent renovation STORE_MATCH as opportunity evidence without treating it as personal identity", () => {
    const value = catalogContact();
    const parent = item();
    value.evidenceProvenance.push(
      provenance({
        ...parent.renovationEvidence,
        claimType: "STORE_MATCH",
        sourceFamily: "government|application",
        independenceKey: "government:fixture-city",
        firstParty: false,
      }),
    );
    const records = projectDiscoveryArchive(
      envelope([{ ...parent, contacts: [value] }]),
      scope,
    );
    expect(readOpportunityContacts(records)).toHaveLength(1);
    expect(records[0]?.evidence[0]).toMatchObject({
      sourceKey: parent.renovationEvidence.sourceKey,
      rawHash: parent.renovationEvidence.rawHash,
    });
    expect(records[0]?.contacts?.[0]?.verification).toMatchObject({
      independentIdentityChannels: 2,
      independentContactChannels: 2,
    });
  });

  it.each([
    "WRONG_RECORD",
    "WRONG_HASH",
    "WRONG_PERMISSION",
    "PERSONAL_IDENTITY",
    "PRIMARY_CONTACT",
  ])(
    "withholds a government match that cannot be separated from the parent evidence: %s",
    (failure) => {
      const value = catalogContact();
      const parent = item();
      value.evidenceProvenance.push(
        provenance({
          ...parent.renovationEvidence,
          claimType: "STORE_MATCH",
          sourceFamily: "government|application",
          independenceKey: "government:fixture-city",
          firstParty: false,
          ...(failure === "WRONG_RECORD"
            ? { recordId: "another-application" }
            : {}),
          ...(failure === "WRONG_HASH"
            ? { rawHash: `sha256:${"d".repeat(64)}` }
            : {}),
          ...(failure === "WRONG_PERMISSION"
            ? { permissionStatus: "REVIEW_REQUIRED" }
            : {}),
          ...(failure === "PERSONAL_IDENTITY" ? { claimType: "IDENTITY" } : {}),
          ...(failure === "PRIMARY_CONTACT" ? { firstParty: true } : {}),
        }),
      );
      const [record] = projectDiscoveryArchive(
        envelope([{ ...parent, contacts: [value] }]),
        scope,
      );
      expect(record?.contacts).toEqual([]);
    },
  );

  it.each([
    "FOREIGN_S3_HOST",
    "NON_PLACES_PATH",
    "FOREIGN_ATTRIBUTION",
    "WRONG_SOURCE_KEY",
    "UNRELEASED_PATH",
  ])(
    "withholds an invalid cross-origin directory permission: %s",
    (failure) => {
      const value = overtureContact();
      value.evidenceProvenance = value.evidenceProvenance.map(
        (source, index) =>
          index < 2
            ? source
            : {
                ...source,
                ...(failure === "FOREIGN_S3_HOST"
                  ? {
                      url: source.url.replace(
                        "overturemaps-us-west-2",
                        "other",
                      ),
                    }
                  : {}),
                ...(failure === "NON_PLACES_PATH"
                  ? {
                      url: source.url.replace(
                        "theme=places",
                        "theme=buildings",
                      ),
                    }
                  : {}),
                ...(failure === "FOREIGN_ATTRIBUTION"
                  ? {
                      permissionUrl:
                        "https://unrelated.example.com/attribution/",
                    }
                  : {}),
                ...(failure === "WRONG_SOURCE_KEY"
                  ? { sourceKey: "contact:fixture-store-directory" }
                  : {}),
                ...(failure === "UNRELEASED_PATH"
                  ? { url: source.url.replace("2026-11-18.0", "latest") }
                  : {}),
              },
      );
      const [record] = projectDiscoveryArchive(
        envelope([item({ contacts: [value] })]),
        scope,
      );
      expect(record?.contacts).toEqual([]);
    },
  );

  it("carries a newly registered, DB-qualified business phone through Contacts without a per-website code change", () => {
    // The deployed DTO omits candidate_kind; a null person name stays a business channel.
    const value = { ...catalogContact(), contactKind: undefined };
    const records = projectDiscoveryArchive(
      envelope([item({ contacts: [value] })]),
      scope,
    );
    const contacts = readOpportunityContacts(records);
    expect(contacts).toHaveLength(1);
    expect(contacts[0]).toMatchObject({
      name: null,
      contactKind: "BUSINESS_CHANNEL",
      purchasingAuthority: "UNCONFIRMED",
      status: "SOURCE_PROVIDED",
      phone: value.contactValue,
      provenance: {
        sourceKey: "archive.catalog_source",
        archiveSource: {
          key: "contact:fixture-merchant-locator",
          claimType: "CONTACT_VALUE",
          firstParty: true,
        },
      },
    });
  });

  it.each([
    "MIRROR",
    "ONE_CONTACT_GROUP",
    "NO_PRIMARY",
    "MISSING_CLAIM",
    "UNAPPROVED_PERMISSION",
    "FOREIGN_PERMISSION_ORIGIN",
    "NOT_V2",
  ])(
    "withholds a new catalog channel when its complete evidence chain fails: %s",
    (failure) => {
      const value = catalogContact();
      if (failure === "NOT_V2") value.verification.ruleVersion = "fixture-v1";
      value.evidenceProvenance = value.evidenceProvenance.map(
        (source, index) => ({
          ...source,
          ...(failure === "MIRROR"
            ? { independenceKey: "same-original-publisher" }
            : {}),
          ...(failure === "ONE_CONTACT_GROUP" && index >= 2 && index % 2 === 1
            ? { claimType: "STORE_MATCH" }
            : {}),
          ...(failure === "NO_PRIMARY" ? { firstParty: false } : {}),
          ...(failure === "MISSING_CLAIM" ? { claimType: undefined } : {}),
          ...(failure === "UNAPPROVED_PERMISSION"
            ? { permissionStatus: "REVIEW_REQUIRED" }
            : {}),
          ...(failure === "FOREIGN_PERMISSION_ORIGIN"
            ? { permissionUrl: "https://unrelated.example.com/robots.txt" }
            : {}),
        }),
      );
      const [record] = projectDiscoveryArchive(
        envelope([item({ contacts: [value] })]),
        scope,
      );
      expect(record?.contacts).toEqual([]);
      expect(record?.id).toBe("discovery:11");
    },
  );

  it("retains a same-store sign-application match and lowers its priority instead of excluding it", () => {
    const facts = {
      permitNumber: "QA-REVIEW",
      description: "Restaurant tenant interior renovation",
      industryLabel: "Restaurant",
    };
    const [early] = projectDiscoveryArchive(envelope([item({ facts })]), scope);
    const matched = projectDiscoveryArchive(
      envelope([item({ facts, signCheckStatus: "MATCH_FOUND" })]),
      scope,
    );
    expect(matched).toHaveLength(1);
    expect(early!.score! - matched[0]!.score!).toBe(25);
    expect(matched[0]!.discovery.signCheck.status).toBe("MATCH_FOUND");
    expect(matched[0]!.discovery.supplierSelection).toBe("UNKNOWN");
  });

  it("keeps the filing penalty when an earlier matching sign check becomes stale", () => {
    const facts = {
      permitNumber: "QA-REVIEW",
      description: "Restaurant tenant interior renovation",
      industryLabel: "Restaurant",
    };
    const [record] = projectDiscoveryArchive(
      envelope([
        item({
          facts,
          signCheckStatus: "MATCH_FOUND",
          signCheckedAt: "2026-12-03T08:00:00.000Z",
        }),
      ]),
      scope,
    );
    expect(record?.discovery.signCheck.status).toBe("STALE");
    expect(record?.scoreBreakdown?.penalty).toBe(31);
  });

  it.each([
    null,
    "",
    "   ",
    "Business not identified",
    "Unknown",
    "Unknown business",
  ])(
    "uses source-backed planned use for an unidentified display title: %j",
    (businessName) => {
      const original = item({
        businessName,
        plannedUse: "Office converted to restaurant",
        identityStatus: "UNKNOWN",
        contacts: [],
      });
      const [record] = projectDiscoveryArchive(envelope([original]), scope);
      expect(record?.businessName).toBe("Office converted to restaurant");
      expect(record?.discovery.identityStatus).toBe("UNKNOWN");
      expect(record?.discovery.plannedUse).toBe(
        "Office converted to restaurant",
      );
      expect(record?.contacts).toEqual([]);
      expect(record?.discovery.facts?.websiteUrl ?? null).toBeNull();
      expect(original.businessName).toBe(businessName);
    },
  );

  it("keeps an actual brand as the display title ahead of its planned use", () => {
    const [record] = projectDiscoveryArchive(envelope(), scope);
    expect(record?.businessName).toBe("Fictional Cedar Cafe");
  });

  it("does not label an independently verified contact's merchant as a planned use", () => {
    const [record] = projectDiscoveryArchive(
      envelope([
        item({
          businessName: null,
          plannedUse: "Office converted to restaurant",
          identityStatus: "UNKNOWN",
        }),
      ]),
      scope,
    );
    expect(record?.businessName).toBe("Office converted to restaurant");
    expect(record?.contacts?.[0]?.businessName).toBe("Business not identified");
    expect(record?.contacts?.[0]?.merchantName).toBe("Business not identified");
    expect(record?.discovery.identityStatus).toBe("UNKNOWN");
  });

  it("keeps actual PostgreSQL offset/microsecond provenance visible through the Contacts reader", () => {
    const observedAt = "2026-12-04T08:00:00.123456+00:00";
    const value = contact({
      evidenceProvenance: [
        provenance({ observedAt }),
        provenance({
          sourceKey: "contact:merchant-website",
          recordId: "fixture-cafe-website",
          url: "https://fictionalcafe.example.com/contact",
          permissionUrl: "https://fictionalcafe.example.com/contact",
          observedAt,
          rawHash: `sha256:${"c".repeat(64)}`,
        }),
      ],
    });
    const records = projectDiscoveryArchive(
      envelope([item({ contacts: [value] })]),
      scope,
    );
    expect(records[0]?.contacts).toHaveLength(1);
    const contacts = readOpportunityContacts(records);
    expect(contacts).toHaveLength(1);
    expect(contacts[0]?.provenance.observedAt).toBe("2026-12-04T08:00:00.123Z");
    expect(contacts[0]?.provenance.rawHash).toBe(
      value.evidenceProvenance[0].rawHash,
    );
  });
  it("accepts corroborated official tenant contacts with an independent directory without inventing a merchant-published phone", () => {
    const v = contact({
      suppressionStatus: "CLEAR",
      verification: {
        state: "VERIFIED_MULTI_SOURCE",
        independentIdentityChannels: 2,
        independentContactChannels: 2,
        independentRoleChannels: 1,
        hasFirstPartyContact: false,
        hasAuthoritativeGovernmentContact: true,
        hasConflict: false,
        score: 100,
        ruleVersion: "contact-multisource-v2",
      },
      evidenceProvenance: [
        provenance(),
        provenance({
          sourceKey: "contact:whatsopening",
          recordId: "fictional-cafe",
          url: "https://www.whatsopening.com/opening/fictional-cafe",
          permissionUrl: "https://www.whatsopening.com/opening/fictional-cafe",
          rawHash: `sha256:${"c".repeat(64)}`,
        }),
        provenance({
          sourceKey: "contact:roadtrippers",
          recordId: "fictional-cafe-truck",
          url: "https://maps.roadtrippers.com/us/austin-tx/food-drink/fictional-cafe-truck",
          permissionUrl:
            "https://maps.roadtrippers.com/us/austin-tx/food-drink/fictional-cafe-truck",
          rawHash: `sha256:${"d".repeat(64)}`,
        }),
      ],
    });
    const [record] = projectDiscoveryArchive(
      envelope([item({ contacts: [v] })]),
      scope,
    );
    expect(record?.contacts).toHaveLength(1);
    expect(record?.contacts?.[0]).toMatchObject({
      status: "SOURCE_PROVIDED",
      purchasingAuthority: "UNCONFIRMED",
    });
    expect(record?.contacts?.[0].provenance.sourceKey).toBe(
      "archive.tdlr_tabs",
    );
    expect(readOpportunityContacts([record!])[0]).toMatchObject({
      contactKind: "PERSON",
      purchasingAuthority: "UNCONFIRMED",
    });
  });
  it("projects sourced storefront fields, complete address, coordinates and the existing deterministic priority policy", () => {
    const input = envelope([
      item({
        facts: {
          permitNumber: "2026-FIXTURE PR",
          permitType: "Plan Review",
          workClass: "Remodel",
          subType: "Commercial Remodel",
          description: "Office converted to a coffee shop",
          city: "Austin",
          stateCode: "TX",
          postalCode: "78701",
          latitude: 30.26,
          longitude: -97.73,
          industryLabel: "Coffee shop",
          sourceAgency: "City of Austin",
          websiteUrl: "https://fictionalcafe.example.com/",
          expectedOpeningText: "Early 2027",
          expectedOpeningSourceUrl: "https://news.example.com/cafe-opening",
        },
      }),
    ]);
    const [record] = projectDiscoveryArchive(input, scope);
    expect(record?.latitude).toBe(30.26);
    expect(record?.longitude).toBe(-97.73);
    expect(record?.address).not.toContain("Austin, TX 78701, Austin");
    expect(record?.discovery.facts).toMatchObject({
      industryLabel: "Coffee shop",
      permitNumber: "2026-FIXTURE PR",
      websiteUrl: "https://fictionalcafe.example.com/",
    });
    expect(record?.scorePolicyVersion).toBe("phase1-v4");
    expect(record?.score).toBeTypeOf("number");
    expect(record?.scoreBreakdown?.reachability).toBe(0);
    expect(record?.evidence[0]?.source).toBe("City of Austin");
  });
  it("withholds unsafe enrichment links, incomplete coordinate pairs and unsupported opening claims", () => {
    const [record] = projectDiscoveryArchive(
      envelope([
        item({
          contacts: [],
          facts: {
            city: "Austin",
            stateCode: "TX",
            postalCode: "78701",
            latitude: 30.26,
            longitude: null,
            websiteUrl: "http://localhost/private",
            expectedOpeningText: "Tomorrow",
            expectedOpeningSourceUrl: null,
          },
        }),
      ]),
      scope,
    );
    expect(record?.latitude).toBeNull();
    expect(record?.longitude).toBeNull();
    expect(record?.discovery.facts?.websiteUrl).toBeNull();
    expect(record?.discovery.facts?.expectedOpeningText).toBeNull();
  });
  it("preserves application evidence and uncertainty without manufacturing a tenant aggregate or score", () => {
    const [record] = projectDiscoveryArchive(envelope(), scope);
    expect(record).toMatchObject({
      id: "discovery:11",
      organizationId: "7",
      businessName: "Fictional Cedar Cafe",
      signal: "Tenant improvement",
      signalDate: "2026-11-20",
      score: null,
      bucket: "UNSCORED",
      scorePolicyVersion: null,
      scoreBreakdown: null,
      latitude: null,
      longitude: null,
      distance: null,
      stage: "REVIEW",
      version: 1,
      sourceCount: 1,
      discovery: {
        readOnly: true,
        leadKey: "fixture-early-restaurant",
        unit: "101",
        supplierSelection: "UNKNOWN",
        signCheck: { status: "NO_MATCH_IN_SCOPE" },
      },
    });
    expect(record?.evidence).toEqual([
      expect.objectContaining({
        recordId: "fictional-pr-11",
        sourceKey: "TX-AUSTIN-PLAN-REVIEW",
        publishedAt: "2026-11-20",
        permitNumber: "2026-FIXTURE PR",
        recordStatus: "In Review",
        url: "https://permits.example.com/application/fictional-pr-11",
        licenseUrl: "https://permits.example.com/terms",
      }),
    ]);
  });

  it("retains a verified tenant contact's exact original provenance and independent unknowns", () => {
    const [record] = projectDiscoveryArchive(envelope(), scope);
    expect(record?.contacts).toEqual([
      expect.objectContaining({
        id: "discovery:11:contact:31",
        opportunityId: "discovery:11",
        name: "Taylor Fixture",
        role: "Project tenant · buyer unconfirmed",
        phone: "+1 (512) 555-0127",
        email: null,
        status: "UNVERIFIED",
        permission: "PUBLIC_SOURCE",
        purchasingAuthority: "UNCONFIRMED",
        provenance: expect.objectContaining({
          sourceKey: "archive.tdlr_tabs",
          recordId: "TABS2027009999",
          url: "https://www.tdlr.texas.gov/TABS/Projects/TABS2027009999",
          licenseUrl: "https://www.tdlr.texas.gov/TABS/Projects/TABS2027009999",
        }),
        discovery: expect.objectContaining({
          identityStatus: "VERIFIED",
          buyerAuthority: "UNKNOWN",
          reachability: "UNKNOWN",
          suppressionStatus: "UNASSESSED",
        }),
      }),
    ]);
    expect(readOpportunityContacts(record ? [record] : [])).toHaveLength(1);
  });

  it.each([
    { organizationId: "8" },
    { organizationId: undefined },
    { regionKey: "US-TX-DALLAS" },
  ])("rejects a batch with an out-of-scope row: %j", (patch) => {
    expect(() =>
      projectDiscoveryArchive(envelope([item(), item(patch)]), scope),
    ).toThrow("DISCOVERY_ARCHIVE_SCOPE_MISMATCH");
  });

  it.each([
    "2026-11-04",
    "2026-12-06",
    "2026-11-31",
    "2026-11-20T08:00:00Z",
    "not-a-date",
  ])(
    "does not substitute observation time for rejected application date %s",
    (appliedOn) => {
      expect(
        projectDiscoveryArchive(envelope([item({ appliedOn })]), scope),
      ).toEqual([]);
    },
  );

  it("includes both nominal calendar-date bounds without inventing a timezone", () => {
    const records = projectDiscoveryArchive(
      envelope([
        item({ id: "12", appliedOn: "2026-11-05" }),
        item({ id: "13", appliedOn: "2026-12-05" }),
      ]),
      scope,
    );
    expect(records.map((record) => record.signalDate)).toEqual([
      "2026-11-05",
      "2026-12-05",
    ]);
  });

  it.each([
    { rawHash: "sha256:short" },
    { observedAt: "2026-12-06T00:00:00.000Z" },
    { observedAt: "2026-11-31T00:00:00.000Z" },
    { url: "javascript:alert(1)" },
    { url: "https://user:secret@permits.example.com/application/one" },
    { url: "https://127.0.0.1/one" },
    { permissionStatus: "NOT_ALLOWED" },
    { permissionUrl: null },
    { recordId: "" },
  ])(
    "rejects a lead with incomplete or unsafe primary provenance: %j",
    (patch) => {
      const evidence = item().renovationEvidence;
      expect(
        projectDiscoveryArchive(
          envelope([item({ renovationEvidence: { ...evidence, ...patch } })]),
          scope,
        ),
      ).toEqual([]);
    },
  );

  it.each([
    { plannedUse: "Residential interior repair" },
    { plannedUse: "Office-only suite" },
    { plannedUse: "Commercial shell; tenant not established" },
    { qualificationVersion: "" },
  ])("does not promote an unqualified archive record: %j", (patch) => {
    expect(projectDiscoveryArchive(envelope([item(patch)]), scope)).toEqual([]);
  });

  it.each([
    { identityStatus: "CANDIDATE" },
    { identityStatus: "UNKNOWN" },
    { identityStatus: "CONFLICT" },
    { permissionStatus: "REVIEW_REQUIRED" },
    { permissionStatus: "NOT_ALLOWED" },
    { evidenceProvenance: [] },
    { evidenceProvenance: [provenance()] },
    { verification: undefined },
    {
      verification: {
        state: "CANDIDATE",
        independentIdentityChannels: 2,
        independentContactChannels: 1,
        score: 70,
        ruleVersion: "fixture-v1",
      },
    },
    {
      verification: {
        state: "VERIFIED_MULTI_SOURCE",
        independentIdentityChannels: 2,
        independentContactChannels: 1,
        score: 90,
        ruleVersion: "fixture-v1",
      },
    },
    { contactValue: "https://example.com/phone" },
    { channel: "EMAIL", contactValue: "guessed-at-example.com" },
    {
      channel: "FACEBOOK",
      contactValue: "https://facebook.com/share/not-profile",
    },
    { channel: "INSTAGRAM", contactValue: "https://example.com/fictionalcafe" },
  ])(
    "rejects unverified, unlicensed or malformed contacts while retaining their lead: %j",
    (patch) => {
      const [record] = projectDiscoveryArchive(
        envelope([item({ contacts: [contact(patch)] })]),
        scope,
      );
      expect(record?.id).toBe("discovery:11");
      expect(record?.contacts).toEqual([]);
    },
  );

  it.each([
    { url: "https://www.tdlr.texas.gov/TABS/Projects/TABS2027008888" },
    { sourceKey: "unreviewed.source" },
    { recordId: "another-record" },
    { rawHash: "bad-hash" },
  ])("rejects unlinked and unapproved contact provenance: %j", (patch) => {
    const [record] = projectDiscoveryArchive(
      envelope([
        item({
          contacts: [contact({ evidenceProvenance: [provenance(patch)] })],
        }),
      ]),
      scope,
    );
    expect(record?.contacts).toEqual([]);
  });

  it("keeps a known suppression decision on the evidenced contact", () => {
    const [record] = projectDiscoveryArchive(
      envelope([
        item({ contacts: [contact({ suppressionStatus: "SUPPRESSED" })] }),
      ]),
      scope,
    );
    expect(record?.contacts?.[0]?.status).toBe("SUPPRESSED");
  });

  it("does not count mirrored bytes as two independent contact sources", () => {
    const [record] = projectDiscoveryArchive(
      envelope([
        item({
          contacts: [
            contact({
              evidenceProvenance: [
                provenance(),
                provenance({
                  sourceKey: "contact:merchant-website",
                  recordId: "mirror-record",
                  url: "https://fictionalcafe.example.com/contact",
                  permissionUrl: "https://fictionalcafe.example.com/contact",
                }),
              ],
            }),
          ],
        }),
      ]),
      scope,
    );
    expect(record?.contacts).toEqual([]);
  });

  it("accepts database UTC offsets with microseconds while keeping original provenance", () => {
    const [record] = projectDiscoveryArchive(
      {
        ...envelope([
          item({
            renovationEvidence: {
              ...item().renovationEvidence,
              observedAt: "2026-12-04T08:00:00.123456+00:00",
            },
            signCheckedAt: "2026-12-05T08:00:00+00:00",
          }),
        ]),
        checkedAt: "2026-12-05T12:00:00.000000+00:00",
      },
      scope,
    );
    expect(record?.evidence[0]?.observedAt).toBe(
      "2026-12-04T08:00:00.123456+00:00",
    );
    expect(record?.discovery.signCheck.status).toBe("NO_MATCH_IN_SCOPE");
  });

  it("permits an explicitly unregistered empty region without pretending it was checked", () => {
    expect(
      projectDiscoveryArchive(
        {
          ...envelope([]),
          checkedAt: null,
          coverageStatus: "NOT_REGISTERED",
          sourceStatus: ["REGION_NOT_REGISTERED"],
        },
        scope,
      ),
    ).toEqual([]);
  });

  it("returns frozen detached evidence without mutating the source archive", () => {
    const original = item();
    const [record] = projectDiscoveryArchive(envelope([original]), scope);
    original.signCheckEvidence.queryScope = "changed";
    expect(record?.discovery.signCheck.evidence.queryScope).toBe(
      "Same building and unit 101; pending and issued records",
    );
    expect(Object.isFrozen(record)).toBe(true);
    expect(Object.isFrozen(record?.evidence[0])).toBe(true);
    expect(Object.isFrozen(record?.contacts)).toBe(true);
  });

  it.each([
    ["2026-12-03T08:00:00.000Z", "STALE"],
    ["2026-12-06T08:00:00.000Z", "NEEDS_REVIEW"],
    [null, "NEEDS_REVIEW"],
  ])(
    "rechecks sign observations from %s and keeps supplier selection unknown",
    (signCheckedAt, status) => {
      const [record] = projectDiscoveryArchive(
        envelope([
          item({ signCheckedAt, supplierSelection: "OPEN_CONFIRMED" }),
        ]),
        scope,
      );
      expect(record?.discovery.signCheck.status).toBe(status);
      expect(record?.discovery.supplierSelection).toBe("UNKNOWN");
      expect(record?.nextAction).toMatch(/recheck|verify/i);
    },
  );

  it("does not treat an unscoped no-match claim as an up-to-date sign search", () => {
    const [record] = projectDiscoveryArchive(
      envelope([item({ signCheckEvidence: {} })]),
      scope,
    );
    expect(record?.discovery.signCheck.status).toBe("NEEDS_REVIEW");
  });

  it.each([null, {}, { ...envelope(), regionKey: "US-TX-DALLAS" }])(
    "fails closed for a malformed or mismatched envelope",
    (input) => {
      expect(() => projectDiscoveryArchive(input, scope)).toThrow();
    },
  );
});

describe("readDiscoveryArchiveBatch", () => {
  const keys = ["US:TX:CITY:AUSTIN", "US:CA:CITY:LOS_ANGELES"];

  it("preserves one-to-one regionKey order and forwards each archive untouched", () => {
    const rows = readDiscoveryArchiveBatch(
      [
        { regionKey: keys[0], archive: { items: [], regionKey: keys[0] } },
        { regionKey: keys[1], archive: { items: [], regionKey: keys[1] } },
      ],
      keys,
    );
    expect(rows.map((row) => row.regionKey)).toEqual(keys);
    expect(rows[0]?.archive).toEqual({ items: [], regionKey: keys[0] });
  });

  it.each([
    null,
    {},
    [{ regionKey: keys[0], archive: {} }],
    [
      { regionKey: keys[1], archive: {} },
      { regionKey: keys[0], archive: {} },
    ],
    [
      { regionKey: keys[0], archive: {} },
      { regionKey: keys[0], archive: {} },
    ],
    [{ regionKey: keys[0] }, { regionKey: keys[1], archive: {} }],
  ])("fails closed for a malformed, reordered or duplicated batch", (input) => {
    expect(() => readDiscoveryArchiveBatch(input, keys)).toThrow();
  });
});
