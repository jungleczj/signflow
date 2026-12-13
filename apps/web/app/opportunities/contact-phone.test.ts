import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { OpportunityContactCandidate } from "../../src/lib/opportunities/contact-read-model";
import { ContactPhone } from "./contact-phone";
import { OpportunityCards } from "./opportunity-cards";
import { ContactsPanel } from "./contacts-panel";
import { contactsToCsv, opportunitiesToCsv } from "./opportunity-export";
import { opportunityTestRecord } from "./opportunity.test-fixture";
import { readDiscoveryContacts } from "../../src/lib/opportunities/contact-read-model";

const record = opportunityTestRecord("published-phone");
const contact: OpportunityContactCandidate = {
  id: "wa-business",
  opportunityId: record.id,
  businessName: record.businessName,
  address: record.address,
  name: null,
  role: "Business contact",
  phone: "512-555-0100",
  email: null,
  merchantName: record.businessName,
  website: "https://fixture.example",
  contactKind: "BUSINESS_CHANNEL",
  purchasingAuthority: "UNCONFIRMED",
  status: "UNVERIFIED",
  permission: "PUBLIC_SOURCE",
  socialLinks: [{ platform: "WHATSAPP", url: "https://wa.me/15125550100" }],
  provenance: {
    sourceKey: "merchant.official_website",
    recordId: "sha256:" + "b".repeat(64),
    url: "https://fixture.example/contact",
    observedAt: "2026-12-01T00:00:00Z",
    rawHash: "sha256:" + "c".repeat(64),
    license: "APPROVED",
    licenseUrl: "https://fixture.example/contact",
    attribution: "Public business facts from the merchant website",
  },
};
const matched = {
  ...record,
  contacts: [contact],
  contactEvidence: [contact.provenance],
};

describe("same-number WhatsApp beside source-backed phones", () => {
  it("retains explicit printed WhatsApp evidence through the authorized contact reader", () => {
    const records = [
      {
        ...matched,
        contacts: [
          {
            ...contact,
            socialLinks: [],
            publishedWhatsAppNumbers: ["+1 512 555 0100"],
          },
        ],
      },
    ];
    const contacts = readDiscoveryContacts(records);
    expect(contacts[0]?.publishedWhatsAppNumbers).toEqual(["+1 512 555 0100"]);
    const html = renderToStaticMarkup(
      createElement(ContactPhone, { contact: contacts[0]! }),
    );
    expect(html).toContain('data-whatsapp-same-number="true"');
    expect(opportunitiesToCsv(records)).toContain("PUBLISHED_SAME_NUMBER");
    expect(opportunitiesToCsv(records)).not.toContain("https://wa.me/");
    const unsupported = [
      {
        ...matched,
        contacts: [
          {
            ...contact,
            provenance: { ...contact.provenance, sourceKey: "merchant.osm" },
            publishedWhatsAppNumbers: ["512-555-0100"],
          },
        ],
      },
    ];
    expect(readDiscoveryContacts(unsupported)).toHaveLength(0);
  });
  it("keeps related WhatsApp evidence when search/selection contains only the phone row", () => {
    const phone = { ...contact, socialLinks: undefined, id: "phone-row" };
    const related = { ...contact, phone: null, id: "wa-row" };
    const csv = contactsToCsv([phone], [phone, related]);
    expect(csv.split("\r\n")).toHaveLength(2);
    expect(csv).toContain("PUBLISHED_SAME_NUMBER");
    const html = renderToStaticMarkup(
      createElement(ContactsPanel, {
        contacts: [phone],
        relatedContacts: [phone, related],
        opportunities: [matched],
        selectedIds: new Set<string>(),
        onSelectionChange: vi.fn(),
        onOpenOpportunity: vi.fn(),
        loading: false,
      }),
    );
    expect(html).toContain('data-whatsapp-same-number="true"');
    expect(html).not.toContain('data-contact-row="wa-row"');
  });
  it("keeps the phone and a named non-interactive icon together", () => {
    const html = renderToStaticMarkup(createElement(ContactPhone, { contact }));
    expect(html).toContain('data-whatsapp-same-number="true"');
    expect(html).toContain('role="img"');
    expect(html.indexOf("512-555-0100")).toBeLessThan(html.indexOf("<svg"));
    expect(html).toContain("Delivery unconfirmed");
    expect(html).not.toContain("<a");
    expect(
      renderToStaticMarkup(
        createElement(ContactPhone, {
          contact: { ...contact, socialLinks: [] },
        }),
      ),
    ).not.toContain("<svg");
  });
  it("renders through actual read model in list and Contacts while preserving phone roles", () => {
    const contacts = readDiscoveryContacts([matched]);
    expect(contacts).toHaveLength(1);
    const list = renderToStaticMarkup(
      createElement(OpportunityCards, {
        records: [matched],
        savedIds: new Set<string>(),
        onSelect: vi.fn(),
        onSave: vi.fn(),
        showContactDetails: true,
      }),
    );
    const panel = renderToStaticMarkup(
      createElement(ContactsPanel, {
        contacts,
        opportunities: [matched],
        selectedIds: new Set<string>(),
        onSelectionChange: vi.fn(),
        onOpenOpportunity: vi.fn(),
        loading: false,
      }),
    );
    expect(list).toContain('data-whatsapp-same-number="true"');
    expect(panel).toContain('data-whatsapp-same-number="true"');
    expect(list).toContain("Business phone");
    const wrong = renderToStaticMarkup(
      createElement(ContactPhone, {
        contact: { ...contact, phone: "512-555-0101" },
      }),
    );
    expect(wrong).not.toContain("data-whatsapp-same-number");
  });
  it("exports the same proof in both CSVs and never counts arbitrary social links", () => {
    for (const csv of [
      contactsToCsv([contact]),
      opportunitiesToCsv([matched]),
    ]) {
      expect(csv).toContain("WhatsApp same number");
      expect(csv).toContain("PUBLISHED_SAME_NUMBER");
      expect(csv).toContain("https://wa.me/15125550100");
      expect(csv).toContain("https://fixture.example/contact");
    }
    const unconfirmed = contactsToCsv([{ ...contact, phone: "512-555-0101" }]);
    expect(unconfirmed).not.toContain("PUBLISHED_SAME_NUMBER");
    expect(unconfirmed).toContain("UNCONFIRMED");
    expect(contactsToCsv([{ ...contact, status: "SUPPRESSED" }])).not.toContain(
      contact.phone!,
    );
  });
});
