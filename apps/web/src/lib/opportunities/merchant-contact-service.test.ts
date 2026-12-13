import { describe, expect, it } from "vitest";
import { enrichMerchantContacts } from "./merchant-contact-service";
import { phoneWhatsAppMatch } from "./phone-whatsapp";
import { readOpportunityContacts } from "./contact-read-model";
import { opportunityTestRecord } from "../../../app/opportunities/opportunity.test-fixture";
import type { MerchantOpportunity } from "./merchant-contact-types";

const input: MerchantOpportunity = {
  id: "qa-1",
  organizationId: "public",
  businessName: "Commercial project at QA Project Name",
  address: "QA Project Name, Austin, TX 78701",
  evidence: [
    { sourceKey: "austin.construction_permits.commercial", recordId: "123" },
  ],
};
const source = {
  project_id: "123",
  permit_location: "QA Juniper Coffee",
  description: "New tenant finish out for QA Juniper Coffee",
  original_address1: "100 Main St",
  original_city: "AUSTIN",
  original_state: "TX",
  original_zip: "78701",
};
const place = {
  type: "node",
  id: 1234,
  tags: {
    name: "QA Juniper Coffee",
    "addr:housenumber": "100",
    "addr:street": "Main Street",
    "addr:city": "Austin",
    "addr:postcode": "78701",
    website: "https://merchant.example.com/",
    phone: "512-555-0100",
  },
};
const html = `<script type="application/ld+json">${JSON.stringify({ "@type": "LocalBusiness", name: "QA Juniper Coffee", address: { "@type": "PostalAddress", streetAddress: "100 Main Street", addressLocality: "Austin", postalCode: "78701" }, telephone: "512-555-0100", employee: { "@type": "Person", name: "QA Taylor", jobTitle: "Owner", email: "taylor@example.com" } })}</script>`;
const now = () => new Date("2026-12-03T12:00:00Z");

describe("automatic merchant contact discovery", () => {
  it("retains official WhatsApp and LinkedIn evidence on the business channel", async () => {
    const result = await enrichMerchantContacts(
      { opportunities: [input], signal: new AbortController().signal },
      {
        now,
        json: async (url) => ({
          status: 200,
          body: url.includes("data.austintexas.gov")
            ? [source]
            : { elements: [place] },
        }),
        readWebsite: async (url) => ({
          state: "READY",
          url,
          html:
            html +
            "<p>WhatsApp Business: +1 (512) 555-0100</p>" +
            `<a href="https://wa.me/15125550100">WhatsApp</a><a href="https://linkedin.com/company/qa-juniper/">LinkedIn</a>`,
        }),
      },
    );
    const channel = result.results[0]?.contacts.find(
      (contact) =>
        contact.provenance.sourceKey === "merchant.official_website" &&
        contact.contactKind === "BUSINESS_CHANNEL",
    );
    expect(channel?.socialLinks).toEqual([
      { platform: "WHATSAPP", url: "https://wa.me/15125550100" },
      { platform: "LINKEDIN", url: "https://linkedin.com/company/qa-juniper/" },
    ]);
    expect(channel?.purchasingAuthority).toBe("UNCONFIRMED");
    expect(channel?.publishedWhatsAppNumbers).toEqual(["+1 (512) 555-0100"]);
    expect(channel && phoneWhatsAppMatch(channel)?.url).toBe(
      "https://wa.me/15125550100",
    );
  });
  it("rereads an exact commercial CO ID using physical address and project-name fields", async () => {
    const calls: URL[] = [];
    const co = {
      ...source,
      project_id: "300",
      permit_class_mapped: "Commercial",
    };
    const result = await enrichMerchantContacts(
      {
        opportunities: [
          {
            ...input,
            evidence: [
              {
                sourceKey: "austin.certificates_of_occupancy",
                recordId: "300",
              },
            ],
          },
        ],
        signal: new AbortController().signal,
      },
      {
        now,
        json: async (url) => {
          calls.push(new URL(url));
          return {
            status: 200,
            body: url.includes("f9mz-m6dy") ? [co] : { elements: [place] },
          };
        },
        readWebsite: async (url) => ({ state: "READY", html, url }),
      },
    );
    expect(result.results[0]?.state).toBe("RELEVANT_PERSON");
    expect(calls).toHaveLength(2);
    expect(calls[0]?.pathname).toBe("/resource/f9mz-m6dy.json");
    expect(calls[0]?.searchParams.get("$where")).toContain(
      "project_id in ('300')",
    );
    expect(calls[0]?.searchParams.get("$where")).toContain(
      "permit_class_mapped='Commercial'",
    );
    const fields = calls[0]?.searchParams.get("$select");
    expect(fields).toContain("original_address1");
    expect(fields).toContain("permit_location");
    expect(fields).not.toMatch(/applicant|owner|phone|mail/i);
  });

  it("resolves each tax location using the whole taxpayer:location ID and published business site fields", async () => {
    const tax = {
      tp_number: "12345",
      loc_number: "2",
      loc_name: "QA Juniper Coffee",
      address_number: "100",
      address_text: "Main St",
      loc_city: "AUSTIN",
      loc_state: "TX",
      loc_zip: "78701",
    };
    const urls: URL[] = [];
    const result = await enrichMerchantContacts(
      {
        opportunities: [
          {
            ...input,
            evidence: [
              {
                sourceKey: "texas.sales_tax_locations.austin",
                recordId: "12345:2",
              },
            ],
          },
        ],
        signal: new AbortController().signal,
      },
      {
        now,
        json: async (url) => {
          urls.push(new URL(url));
          return {
            status: 200,
            body: url.includes("data.texas.gov")
              ? [tax]
              : { elements: [place] },
          };
        },
        readWebsite: async (url) => ({ state: "READY", html, url }),
      },
    );
    expect(result.results[0]?.state).toBe("RELEVANT_PERSON");
    expect(urls).toHaveLength(2);
    expect(urls[0]?.origin).toBe("https://data.texas.gov");
    expect(urls[0]?.pathname).toBe("/resource/3kx8-uryv.json");
    expect(urls[0]?.searchParams.get("$where")).toContain(
      "tp_number='12345' AND loc_number='2'",
    );
    expect(urls[0]?.searchParams.get("$where")).toContain("loc_city='AUSTIN'");
    expect(urls[0]?.searchParams.get("$select")).toBe(
      "tp_number,loc_number,loc_name,address_number,address_text,loc_city,loc_state,loc_zip",
    );
  });

  it("batches all four existing sources once and then makes one bounded directory query", async () => {
    const requests: URL[] = [];
    const sign = {
      permit_id: "111",
      permit_location_name: "100 Main St",
      permit_description: "QA Juniper Coffee",
      city: "AUSTIN",
      state: "TX",
      zip_code: "78701",
    };
    const co = {
      ...source,
      project_id: "300",
      permit_class_mapped: "Commercial",
    };
    const tax = {
      tp_number: "12345",
      loc_number: "2",
      loc_name: "QA Juniper Coffee",
      address_number: "100",
      address_text: "Main St",
      loc_city: "AUSTIN",
      loc_state: "TX",
      loc_zip: "78701",
    };
    const result = await enrichMerchantContacts(
      {
        opportunities: [
          {
            ...input,
            evidence: [
              { sourceKey: "austin.sign_banner_permits", recordId: "111" },
              ...input.evidence,
              {
                sourceKey: "austin.certificates_of_occupancy",
                recordId: "300",
              },
              {
                sourceKey: "texas.sales_tax_locations.austin",
                recordId: "12345:2",
              },
            ],
          },
        ],
        signal: new AbortController().signal,
      },
      {
        now,
        json: async (url) => {
          requests.push(new URL(url));
          return {
            status: 200,
            body: url.includes("8wgz-z8nv")
              ? [sign]
              : url.includes("3syk-w9eu")
                ? [source]
                : url.includes("f9mz-m6dy")
                  ? [co]
                  : url.includes("3kx8-uryv")
                    ? [tax]
                    : { elements: [place] },
          };
        },
        readWebsite: async (url) => ({ state: "READY", html, url }),
      },
    );
    expect(result.results[0]?.state).toBe("RELEVANT_PERSON");
    expect(requests.map((url) => url.pathname)).toEqual([
      "/resource/8wgz-z8nv.json",
      "/resource/3syk-w9eu.json",
      "/resource/f9mz-m6dy.json",
      "/resource/3kx8-uryv.json",
      "/osm/tools/overpass/api/interpreter",
    ]);
  });

  it("does not borrow another location of the same taxpayer or guess missing physical-address metadata", async () => {
    const cases = [
      {
        key: "austin.certificates_of_occupancy",
        id: "300",
        row: {
          ...source,
          project_id: "300",
          original_address1: undefined,
          permit_class_mapped: "Commercial",
        },
      },
      {
        key: "austin.certificates_of_occupancy",
        id: "300",
        row: {
          ...source,
          project_id: "301",
          permit_class_mapped: "Commercial",
        },
      },
      {
        key: "texas.sales_tax_locations.austin",
        id: "12345:2",
        row: {
          tp_number: "12345",
          loc_number: "3",
          loc_name: "QA Juniper Coffee",
          address_number: "100",
          address_text: "Main St",
          loc_city: "AUSTIN",
          loc_state: "TX",
          loc_zip: "78701",
        },
      },
      {
        key: "texas.sales_tax_locations.austin",
        id: "12345:2",
        row: {
          tp_number: "12345",
          loc_number: "2",
          loc_name: "QA Juniper Coffee",
          address_text: "Main St",
          loc_city: "AUSTIN",
          loc_state: "TX",
          loc_zip: "78701",
        },
      },
    ];
    for (const value of cases) {
      let calls = 0;
      const result = await enrichMerchantContacts(
        {
          opportunities: [
            {
              ...input,
              evidence: [{ sourceKey: value.key, recordId: value.id }],
            },
          ],
          signal: new AbortController().signal,
        },
        {
          now,
          json: async () => {
            calls++;
            return { status: 200, body: [value.row] };
          },
          readWebsite: async () => {
            throw new Error("must not read an unestablished site");
          },
        },
      );
      expect(result.results[0]?.state).toBe("SOURCE_UNAVAILABLE");
      expect(result.results[0]?.contacts).toEqual([]);
      expect(calls).toBe(1);
    }
  });

  it("rejects CO/tax ID injection and a combined reference budget above forty before I/O", async () => {
    let calls = 0;
    const deps = {
      now,
      json: async () => {
        calls++;
        return { status: 503, body: null };
      },
      readWebsite: async (url: string) => ({
        state: "UNAVAILABLE" as const,
        html: "",
        url,
      }),
    };
    for (const [sourceKey, recordId] of [
      ["austin.certificates_of_occupancy", "300' OR true"],
      ["texas.sales_tax_locations.austin", "12345:2') OR true--"],
      ["texas.sales_tax_locations.austin", "12345"],
      ["texas.sales_tax_locations.austin", "12345:2:3"],
      ["texas.sales_tax_locations.austin", ":2"],
    ])
      await expect(
        enrichMerchantContacts(
          {
            opportunities: [
              {
                ...input,
                evidence: [{ sourceKey: sourceKey!, recordId: recordId! }],
              },
            ],
            signal: new AbortController().signal,
          },
          deps,
        ),
      ).rejects.toThrow("MERCHANT_CONTACTS_INPUT_INVALID");
    const many = Array.from({ length: 6 }, (_, index) => ({
      ...input,
      id: `qa-ref-${index}`,
      evidence: Array.from({ length: 8 }, (_, ref) => ({
        sourceKey: "texas.sales_tax_locations.austin",
        recordId: `12345:${index * 8 + ref}`,
      })),
    }));
    await expect(
      enrichMerchantContacts(
        { opportunities: many, signal: new AbortController().signal },
        deps,
      ),
    ).rejects.toThrow("MERCHANT_CONTACTS_INPUT_INVALID");
    expect(calls).toBe(0);
  });

  it("does not label a directory mainline repeated on a person as a direct buyer phone", async () => {
    const personHtml = html
      .replace('"email":"taylor@example.com"', '"telephone":"512-555-0100"')
      .replace('"telephone":"512-555-0100","employee"', '"employee"');
    const result = await enrichMerchantContacts(
      { opportunities: [input], signal: new AbortController().signal },
      {
        now,
        json: async (url) => ({
          status: 200,
          body: url.includes("data.austintexas.gov")
            ? [source]
            : { elements: [place] },
        }),
        readWebsite: async (url) => ({ state: "READY", html: personHtml, url }),
      },
    );
    expect(result.results[0]!.state).toBe("BUSINESS_CHANNEL");
    expect(
      result.results[0]!.contacts.find(
        (contact) => contact.contactKind === "PERSON",
      )?.phone,
    ).toBeNull();
  });
  it("does not treat malformed directory elements as a genuine empty search", async () => {
    const result = await enrichMerchantContacts(
      { opportunities: [input], signal: new AbortController().signal },
      {
        now,
        json: async (url) => ({
          status: 200,
          body: url.includes("data.austintexas.gov")
            ? [source]
            : { elements: [null, { error: "invalid" }] },
        }),
        readWebsite: async (url) => ({ state: "UNAVAILABLE", html: "", url }),
      },
    );
    expect(result.results[0]!.state).toBe("SOURCE_UNAVAILABLE");
  });
  it("rereads real physical address instead of treating project name as an address, then verifies website contacts", async () => {
    const requests: Array<{ url: string; body?: string }> = [];
    const result = await enrichMerchantContacts(
      { opportunities: [input], signal: new AbortController().signal },
      {
        now,
        json: async (url, body) => {
          requests.push({ url, body });
          return {
            status: 200,
            body: url.includes("data.austintexas.gov")
              ? [source]
              : { elements: [place] },
          };
        },
        readWebsite: async (url) => ({ state: "READY", html, url }),
      },
    );
    expect(requests).toHaveLength(2);
    expect(new URL(requests[0]!.url).searchParams.get("$select")).toContain(
      "original_address1",
    );
    expect(requests[1]!.body).not.toContain("QA Taylor");
    expect(requests[1]!.body).not.toContain("QA Juniper");
    const query = new URLSearchParams(requests[1]!.body).get("data");
    expect(query).toContain('["name"]');
    expect(query).toContain("[timeout:12]");
    expect(query).toContain("out tags center 1000");
    expect(result.results[0]).toMatchObject({
      opportunityId: "qa-1",
      state: "RELEVANT_PERSON",
      merchantName: "QA Juniper Coffee",
      website: "https://merchant.example.com/",
      purchasingAuthority: "UNCONFIRMED",
    });
    const person = result.results[0]!.contacts.find(
      (contact) => contact.name === "QA Taylor",
    );
    const projected = readOpportunityContacts([
      {
        ...opportunityTestRecord(input.id),
        organizationId: input.organizationId,
        businessName: input.businessName,
        address: input.address,
        contacts: result.results[0]!.contacts,
        contactEvidence: result.results[0]!.contactEvidence,
      },
    ]);
    expect(projected).toHaveLength(result.results[0]!.contacts.length);
    expect(person).toMatchObject({
      role: "Owner",
      phone: null,
      email: "taylor@example.com",
      status: "UNVERIFIED",
    });
    expect(
      result.results[0]!.contactEvidence.every((evidence) =>
        /^sha256:[a-f0-9]{64}$/.test(evidence.rawHash),
      ),
    ).toBe(true);
  });
  it("does not call a former tenant or a same-address unmatched company a buyer", async () => {
    const result = await enrichMerchantContacts(
      { opportunities: [input], signal: new AbortController().signal },
      {
        now,
        json: async (url) => ({
          status: 200,
          body: url.includes("data.austintexas.gov")
            ? [
                {
                  ...source,
                  permit_location: "QA New Bakery",
                  description: "New QA New Bakery",
                },
              ]
            : { elements: [place] },
        }),
        readWebsite: async () => {
          throw new Error("must not fetch wrong merchant");
        },
      },
    );
    expect(result.results[0]!.state).toBe("NO_PUBLIC_MATCH");
    expect(result.results[0]!.contacts).toEqual([]);
  });
  it("keeps directory business phone as a routing contact and distinguishes website failures", async () => {
    for (const state of ["ROBOTS_DENIED", "UNAVAILABLE"] as const) {
      const result = await enrichMerchantContacts(
        { opportunities: [input], signal: new AbortController().signal },
        {
          now,
          json: async (url) => ({
            status: 200,
            body: url.includes("data.austintexas.gov")
              ? [source]
              : { elements: [place] },
          }),
          readWebsite: async (url) => ({ state, html: "", url }),
        },
      );
      expect(result.results[0]!.state).toBe(
        state === "ROBOTS_DENIED" ? "ROBOTS_DENIED" : "SOURCE_UNAVAILABLE",
      );
      expect(result.results[0]!.contacts).toMatchObject([
        { name: null, role: "Business contact", phone: "512-555-0100" },
      ]);
      expect(result.results[0]!.purchasingAuthority).toBe("UNCONFIRMED");
    }
  });
  it("does not turn source or OSM failure into a no-match and rejects unsafe input before requests", async () => {
    let calls = 0;
    const dependencies = {
      now,
      json: async () => {
        calls++;
        return { status: 503, body: null };
      },
      readWebsite: async (url: string) => ({
        state: "UNAVAILABLE" as const,
        html: "",
        url,
      }),
    };
    const result = await enrichMerchantContacts(
      { opportunities: [input], signal: new AbortController().signal },
      dependencies,
    );
    expect(result.results[0]!.state).toBe("SOURCE_UNAVAILABLE");
    expect(calls).toBe(1);
    for (const opportunities of [
      [
        {
          ...input,
          evidence: [
            {
              sourceKey: "austin.construction_permits.commercial",
              recordId: "123') or true--",
            },
          ],
        },
      ],
      Array(21).fill(input),
      [input, { ...input, id: "qa-2", organizationId: "another" }],
    ]) {
      await expect(
        enrichMerchantContacts(
          { opportunities, signal: new AbortController().signal },
          dependencies,
        ),
      ).rejects.toThrow("MERCHANT_CONTACTS_INPUT_INVALID");
    }
    expect(calls).toBe(1);
  });
});
