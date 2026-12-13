import { describe, expect, it } from "vitest";
import type { OpportunityContactCandidate } from "./contact-read-model";
import { phoneWhatsAppMatch } from "./phone-whatsapp";

const business: OpportunityContactCandidate = {
  id: "business",
  opportunityId: "same-store",
  businessName: "Synthetic Shop",
  address: "100 Fixture St",
  name: null,
  role: "Business contact",
  phone: "+1 (512) 555-0100",
  email: null,
  contactKind: "BUSINESS_CHANNEL",
  status: "UNVERIFIED",
  permission: "PUBLIC_SOURCE",
  socialLinks: [{ platform: "WHATSAPP", url: "https://wa.me/15125550100" }],
  provenance: {
    sourceKey: "merchant.official_website",
    recordId: "sha256:" + "a".repeat(64),
    url: "https://fixture.example/contact",
    observedAt: "2026-12-01T12:00:00Z",
    rawHash: "sha256:" + "b".repeat(64),
    license: "APPROVED",
    licenseUrl: "https://fixture.example/contact",
  },
};

describe("published same-number WhatsApp evidence", () => {
  it("marks a merchant's explicit printed WhatsApp declaration without creating wa.me", () => {
    const match = phoneWhatsAppMatch({
      ...business,
      socialLinks: [],
      publishedWhatsAppNumbers: ["+1 512 555 0100"],
    });
    expect(match?.url).toBeNull();
    expect(match?.sourceUrl).toBe(business.provenance.url);
    expect(
      phoneWhatsAppMatch({
        ...business,
        socialLinks: [],
        publishedWhatsAppNumbers: ["512-555-0101"],
      }),
    ).toBeNull();
  });
  it("compares canonical US numbers and preserves the published URL and provenance", () => {
    const match = phoneWhatsAppMatch(business);
    expect(match?.url).toBe("https://wa.me/15125550100");
    expect(match?.sourceUrl).toBe(business.provenance.url);
    expect(match?.rawHash).toBe(business.provenance.rawHash);
    expect(phoneWhatsAppMatch({ ...business, phone: "512.555.0100" })).toEqual(
      match,
    );
  });
  it("never constructs a link or marks a different, unknown or extension number", () => {
    for (const phone of [
      null,
      "512-555-0101",
      "512-555-0100 ext 123",
      "0000000000",
      "5125550100x4",
    ]) {
      expect(phoneWhatsAppMatch({ ...business, phone })).toBeNull();
    }
    expect(phoneWhatsAppMatch({ ...business, socialLinks: [] })).toBeNull();
    for (const url of [
      "https://wa.me/message/ABC",
      "https://wa.me/5125550100",
      "https://wa.me/15125550101",
      "https://wa.me@bad.example/15125550100",
      "https://api.whatsapp.com/send?phone=15125550100&phone=15125550101",
      "http://wa.me/15125550100",
    ]) {
      expect(
        phoneWhatsAppMatch({
          ...business,
          socialLinks: [{ platform: "WHATSAPP", url }],
        }),
      ).toBeNull();
    }
  });
  it("allows an independently validated channel only for the same opportunity and location", () => {
    const reference = {
      ...business,
      id: "permit",
      referenceOnly: true as const,
      contactKind: undefined,
      socialLinks: undefined,
    };
    const separate = {
      ...business,
      id: "wa",
      phone: null,
      status: "SOURCE_PROVIDED" as const,
      verification: {
        state: "VERIFIED_MULTI_SOURCE" as const,
        independentIdentityChannels: 2,
        independentContactChannels: 2,
        score: 80,
        ruleVersion: "contact-multisource-v2",
      },
      provenance: {
        ...business.provenance,
        sourceKey: "archive.official_website",
      },
    };
    expect(phoneWhatsAppMatch(reference, [reference, separate])?.url).toBe(
      "https://wa.me/15125550100",
    );
    for (const candidate of [
      { ...separate, opportunityId: "other" },
      { ...separate, address: "Other site" },
      { ...separate, businessName: "Other shop" },
      { ...separate, status: "UNVERIFIED" as const },
      { ...separate, verification: undefined },
      { ...separate, status: "SUPPRESSED" as const },
    ]) {
      expect(phoneWhatsAppMatch(reference, [candidate])).toBeNull();
    }
  });
  it("fails closed for unapproved sources, future provenance and suppressed aliases", () => {
    for (const candidate of [
      { ...business, permission: "UNKNOWN" as const },
      { ...business, status: "SUPPRESSED" as const },
      {
        ...business,
        provenance: { ...business.provenance, sourceKey: "merchant.osm" },
      },
      {
        ...business,
        provenance: { ...business.provenance, rawHash: "invalid" },
      },
      {
        ...business,
        provenance: {
          ...business.provenance,
          observedAt: "9999-01-01T00:00:00Z",
        },
      },
    ]) {
      expect(phoneWhatsAppMatch(candidate)).toBeNull();
    }
    const suppressed = {
      ...business,
      id: "blocked",
      status: "SUPPRESSED" as const,
    };
    expect(phoneWhatsAppMatch(business, [suppressed])).toBeNull();
  });
  it("can match one of several explicitly published business lines", () => {
    expect(
      phoneWhatsAppMatch({
        ...business,
        socialLinks: [
          ...business.socialLinks!,
          { platform: "WHATSAPP", url: "https://wa.me/15125550101" },
        ],
      })?.url,
    ).toBe("https://wa.me/15125550100");
  });
  it("also marks a named person's business phone explicitly published on their merchant website", () => {
    expect(
      phoneWhatsAppMatch({
        ...business,
        contactKind: "PERSON",
        name: "Synthetic Person",
        role: "Owner",
      })?.url,
    ).toBe("https://wa.me/15125550100");
    expect(
      phoneWhatsAppMatch({ ...business, contactKind: "PERSON", name: null }),
    ).toBeNull();
  });
  it("accepts the published canonical WhatsApp API link without tracking parameters", () => {
    expect(
      phoneWhatsAppMatch({
        ...business,
        socialLinks: [
          {
            platform: "WHATSAPP",
            url: "https://api.whatsapp.com/send?phone=15125550100",
          },
        ],
      })?.url,
    ).toBe("https://api.whatsapp.com/send?phone=15125550100");
  });
});
