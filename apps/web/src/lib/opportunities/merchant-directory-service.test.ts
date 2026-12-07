import { describe, expect, it } from "vitest";
import { enrichMerchantContacts } from "./merchant-contact-service";

const item = {
  id: "directory-op",
  organizationId: "directory-org",
  businessName: "QA Cafe",
  address: "100 Main St, Austin, TX 78701",
  evidence: [
    { sourceKey: "austin.construction_permits.commercial", recordId: "123" },
  ],
};
const row = {
  project_id: "123",
  permit_location: "QA Cafe",
  description: "New tenant finish out for QA Cafe",
  original_address1: "100 Main St",
  original_city: "AUSTIN",
  original_state: "TX",
  original_zip: "78701",
};
const proof = {
  sourceKey: "merchant.overture",
  recordId: "2026-11-18.0:12345678-1234-1234-1234-123456789abc",
  url: "https://overturemaps-us-west-2.s3.amazonaws.com/release/2026-11-18.0/theme=places/type=place/part-fixture.parquet",
  observedAt: "2026-12-04T08:00:00Z",
  rawHash: `sha256:${"a".repeat(64)}`,
  license: "APPROVED" as const,
  licenseUrl: "https://docs.overturemaps.org/attribution/",
  attribution: "Overture Maps Foundation and original providers",
};
const place = {
  type: "node" as const,
  id: 12,
  tags: {
    name: "QA Cafe",
    "addr:housenumber": "100",
    "addr:street": "Main St",
    "addr:city": "Austin",
    "addr:postcode": "78701",
    phone: "512-555-0100",
  },
  source: proof,
  socialLinks: [
    { platform: "FACEBOOK" as const, url: "https://www.facebook.com/qa.cafe" },
  ],
};

describe("additional merchant directory integration", () => {
  it("uses the original municipal fact and independent directory without querying OSM", async () => {
    const requests: string[] = [];
    const result = await enrichMerchantContacts(
      { opportunities: [item], signal: new AbortController().signal },
      {
        now: () => new Date("2026-12-04T08:00:00Z"),
        json: async (url) => {
          requests.push(url);
          return { status: 200, body: [row] };
        },
        directory: async (sites) => {
          expect(sites[0]?.streetAddress).toBe("100 Main St");
          return {
            places: [place],
            completedSourceKeys: ["merchant.overture"],
          };
        },
        readWebsite: async () => ({
          state: "UNAVAILABLE",
          html: "",
          url: "https://example.com",
        }),
      },
    );
    expect(requests).toHaveLength(1);
    expect(result.results[0]?.contacts[0]).toMatchObject({
      phone: "512-555-0100",
      contactKind: "BUSINESS_CHANNEL",
      socialLinks: place.socialLinks,
      provenance: proof,
    });
    expect(result.results[0]?.completedSourceKeys).toEqual([
      "merchant.overture",
    ]);
  });

  it("keeps a social-only channel and does not label it a person", async () => {
    const { phone: _phone, ...tags } = place.tags;
    const result = await enrichMerchantContacts(
      { opportunities: [item], signal: new AbortController().signal },
      {
        now: () => new Date("2026-12-04T08:00:00Z"),
        json: async () => ({ status: 200, body: [row] }),
        directory: async () => ({
          places: [{ ...place, tags }],
          completedSourceKeys: ["merchant.overture"],
        }),
        readWebsite: async () => ({
          state: "UNAVAILABLE",
          html: "",
          url: "https://example.com",
        }),
      },
    );
    expect(result.results[0]?.state).toBe("BUSINESS_CHANNEL");
    expect(result.results[0]?.contacts[0]).toMatchObject({
      name: null,
      phone: null,
      email: null,
      socialLinks: place.socialLinks,
      purchasingAuthority: "UNCONFIRMED",
    });
  });
});
