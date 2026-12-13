import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { OpportunityContactCandidate } from "../../src/lib/opportunities/contact-read-model";
import { ContactsPanel } from "./contacts-panel";
import { contactsToCsv } from "./opportunity-export";
import { opportunityTestRecord } from "./opportunity.test-fixture";

const record = opportunityTestRecord("phone-alias");
const contact: OpportunityContactCandidate = {
  id: "published",
  opportunityId: record.id,
  businessName: record.businessName,
  address: record.address,
  name: null,
  role: "Business contact",
  phone: "512-555-0100",
  email: null,
  contactKind: "BUSINESS_CHANNEL",
  status: "UNVERIFIED",
  permission: "PUBLIC_SOURCE",
  socialLinks: [{ platform: "WHATSAPP", url: "https://wa.me/15125550100" }],
  provenance: {
    sourceKey: "merchant.official_website",
    recordId: "sha256:" + "a".repeat(64),
    url: "https://fixture.example/contact",
    observedAt: "2026-09-01T00:00:00Z",
    rawHash: "sha256:" + "b".repeat(64),
    license: "APPROVED",
    licenseUrl: "https://fixture.example/contact",
  },
};
const blocked: OpportunityContactCandidate = {
  ...contact,
  id: "hidden-alias",
  phone: "+1 (512) 555-0100",
  socialLinks: [],
  status: "SUPPRESSED",
};

it("keeps same-number suppression when search hides the blocked row", () => {
  const props = {
    contacts: [contact],
    opportunities: [record],
    selectedIds: new Set<string>(),
    onSelectionChange: vi.fn(),
    onOpenOpportunity: vi.fn(),
    loading: false,
  };
  const marker = "data-whatsapp-same-number";
  expect(renderToStaticMarkup(createElement(ContactsPanel, props))).toContain(
    marker,
  );
  const html = renderToStaticMarkup(
    createElement(ContactsPanel, { ...props, relatedContacts: [blocked] }),
  );
  expect(html).toContain('data-contact-row="published"');
  expect(html).not.toContain('data-contact-row="hidden-alias"');
  expect(html).not.toContain(marker);
});

it("checks blocked aliases outside the selection without exporting their rows", () => {
  expect(contactsToCsv([contact])).toContain("PUBLISHED_SAME_NUMBER");
  const csv = contactsToCsv([contact], [blocked]);
  expect(csv.split("\r\n")).toHaveLength(2);
  expect(csv).toContain("512-555-0100");
  expect(csv).not.toContain("+1 (512) 555-0100");
  expect(csv).not.toContain("PUBLISHED_SAME_NUMBER");
  expect(csv).toContain(",UNCONFIRMED,,,,");
});
