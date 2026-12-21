import { createElement, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { OpportunityContactCandidate } from "../../src/lib/opportunities/contact-read-model";
import { ContactsPanel, type ContactsPanelProps } from "./contacts-panel";
import { opportunityTestRecord } from "./opportunity.test-fixture";

const sourceContact = {
  id: "contact-1",
  opportunityId: "opportunity-1",
  businessName: "Market & Co",
  address: "100 Main St, Austin, TX",
  name: "Taylor Example",
  role: "Applicant",
  email: "contact@example.com",
  phone: "+1 512 555 0100",
  status: "SOURCE_PROVIDED",
  permission: "PUBLIC_SOURCE",
  provenance: {
    sourceKey: "austin.construction_permits.commercial",
    recordId: "record-1",
    url: "https://data.austintexas.gov/records/1",
    observedAt: "2026-12-03T10:00:00.000Z",
    rawHash: `sha256:${"b".repeat(64)}`,
    license: "PUBLIC_DOMAIN",
  },
} satisfies OpportunityContactCandidate;

const opportunities = [
  opportunityTestRecord("opportunity-1"),
  opportunityTestRecord("opportunity-2"),
];

async function renderPanel(overrides: Partial<ContactsPanelProps> = {}) {
  const props = {
    contacts: [sourceContact],
    opportunities,
    selectedIds: new Set<string>(),
    onSelectionChange: vi.fn(),
    onOpenOpportunity: vi.fn(),
    loading: false,
    ...overrides,
  };
  return {
    html: renderToStaticMarkup(createElement(ContactsPanel, props)),
    tree: ContactsPanel(props) as ReactNode,
    props,
  };
}

function elements(node: ReactNode): Array<{
  type: unknown;
  props: Record<string, unknown>;
}> {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!isValidElement<Record<string, unknown>>(node)) return [];
  return [node, ...elements(node.props.children as ReactNode)];
}

describe("real-source Contacts panel", () => {
  it("prioritizes merchant people and business channels while retaining ordinary contacts and permit roles", async () => {
    const business: OpportunityContactCandidate = {
      ...sourceContact,
      id: "merchant-business",
      merchantName: "QA Juniper Coffee",
      name: null,
      role: "Business contact",
      contactKind: "BUSINESS_CHANNEL",
      purchasingAuthority: "UNCONFIRMED",
      provenance: { ...sourceContact.provenance, sourceKey: "merchant.osm" },
    };
    const person: OpportunityContactCandidate = {
      ...business,
      id: "merchant-person",
      name: "Casey Example",
      role: "Owner",
      contactKind: "PERSON",
      provenance: {
        ...business.provenance,
        sourceKey: "merchant.official_website",
      },
    };
    const ordinary = {
      ...sourceContact,
      id: "ordinary",
      provenance: { ...sourceContact.provenance, sourceKey: "test.public" },
    };
    const contacts = [sourceContact, ordinary, business, person];
    const { html, tree } = await renderPanel({ contacts });
    const ids = elements(tree)
      .filter((element) => element.props["data-contact-row"])
      .map((element) => element.props["data-contact-row"]);
    expect(ids).toEqual([
      "merchant-person",
      "merchant-business",
      "ordinary",
      "contact-1",
    ]);
    expect(contacts.map((contact) => contact.id)).toEqual([
      "contact-1",
      "ordinary",
      "merchant-business",
      "merchant-person",
    ]);
    expect(html).toContain("QA Juniper Coffee");
    expect(html).toContain("Project contact · buyer unconfirmed");
    const businessRow = html.match(
      /<tr[^>]*data-contact-row="merchant-business"[\s\S]*?<\/tr>/,
    )?.[0];
    expect(businessRow).toContain(">Business contact</strong>");
    expect(businessRow).not.toContain("Name not provided");
    expect(businessRow).toContain("Unconfirmed for this purchase");
  });

  it("shows website candidates and licensing evidence in existing source details without a verification claim", async () => {
    const contact: OpportunityContactCandidate = {
      ...sourceContact,
      merchantName: "QA Juniper Coffee",
      website: "https://merchant.example.com/",
      contactKind: "BUSINESS_CHANNEL",
      purchasingAuthority: "UNCONFIRMED",
      name: null,
      role: "Business contact",
      status: "UNVERIFIED",
      provenance: {
        ...sourceContact.provenance,
        sourceKey: "merchant.osm",
        recordId: "node:123",
        url: "https://www.openstreetmap.org/node/123",
        license: "APPROVED",
        licenseUrl: "https://opendatacommons.org/licenses/odbl/1.0/",
        attribution: "© OpenStreetMap contributors · ODbL",
      },
    };
    const { html, tree } = await renderPanel({ contacts: [contact] });
    expect(html).toContain("Website candidate");
    expect(html).toContain("Confirm this business and location");
    expect(html).toContain("Purchasing authority");
    expect(html).toContain("Unconfirmed for this purchase");
    expect(html).toContain("© OpenStreetMap contributors · ODbL");
    const links = elements(tree).filter((element) => element.type === "a");
    expect(links.map((link) => link.props.href)).toContain(
      "https://merchant.example.com/",
    );
    expect(links.map((link) => link.props.href)).toContain(
      "https://opendatacommons.org/licenses/odbl/1.0/",
    );
    expect(
      links.every((link) => link.props.rel === "noopener noreferrer"),
    ).toBe(true);
    expect(html).not.toMatch(/>Verified<|Verified website|Verified buyer/);
    const headers = elements(tree).filter((element) => element.type === "th");
    expect(headers).toHaveLength(8);
  });

  it("does not expose unsafe candidate or license links in source details", async () => {
    const { html } = await renderPanel({
      contacts: [
        {
          ...sourceContact,
          website: "https://127.0.0.1/",
          provenance: {
            ...sourceContact.provenance,
            licenseUrl: "javascript:alert(1)",
          },
        },
      ],
    });
    expect(html).not.toContain("127.0.0.1");
    expect(html).not.toContain("javascript:");
  });

  it("groups a sourced name and role with a decorative avatar and marks the selected row", async () => {
    const { html } = await renderPanel({ selectedIds: new Set(["contact-1"]) });
    expect(html).toMatch(
      /data-contact-row="contact-1"[^>]*data-selected="true"/,
    );
    expect(html).toMatch(
      /data-contact-avatar="contact-1"[^>]*aria-hidden="true"[^>]*>TE</,
    );
    const summary = html.match(/<summary>[\s\S]*?<\/summary>/)?.[0];
    expect(summary).toContain("Taylor Example");
    expect(summary).toContain("Applicant");
  });

  it("does not invent avatar initials or highlight a suppressed row from stale selection", async () => {
    const { html } = await renderPanel({
      contacts: [
        { ...sourceContact, name: null, role: null, status: "SUPPRESSED" },
      ],
      selectedIds: new Set(["contact-1"]),
    });
    expect(html).toMatch(
      /data-contact-avatar="contact-1"[^>]*aria-hidden="true"[^>]*>\?</,
    );
    expect(html).not.toContain('data-selected="true"');
    expect(html).toContain("Role not provided");
  });

  it("shows the discovery gap and existing business count without inventing people", async () => {
    const { html } = await renderPanel({ contacts: [] });
    expect(html).toContain("Contact discovery is not connected");
    expect(html).toContain("2 business opportunities");
    expect(html).not.toContain("<tbody>");
    expect(html).not.toMatch(
      /Start outreach|Follow-ups|Verified email|Send email/,
    );
  });

  it("renders only source fields and keeps missing names and unverified details explicit", async () => {
    const { html } = await renderPanel({
      contacts: [
        sourceContact,
        {
          ...sourceContact,
          id: "contact-2",
          name: null,
          role: null,
          email: null,
          phone: null,
          status: "UNVERIFIED",
        },
      ],
    });
    expect(html).toContain("Taylor Example");
    expect(html).toContain("Market &amp; Co");
    expect(html).toContain("contact@example.com");
    expect(html).toContain("Name not provided");
    expect(html).toContain("Not provided");
    expect(html).toContain("Source provided");
    expect(html).toContain(">Unverified<");
    expect(html).not.toMatch(/>Verified<|mailto:|tel:/);
  });

  it("prevents selecting suppressed contacts even when stale selection contains them", async () => {
    const suppressed = {
      ...sourceContact,
      id: "suppressed",
      status: "SUPPRESSED",
    } satisfies OpportunityContactCandidate;
    const { html, tree, props } = await renderPanel({
      contacts: [sourceContact, suppressed],
      selectedIds: new Set(["contact-1", "suppressed"]),
    });
    expect(html).toContain("Do not contact");
    const checkbox = elements(tree).find(
      (item) =>
        item.type === "input" && item.props["data-contact-id"] === "suppressed",
    )!;
    expect(checkbox.props.disabled).toBe(true);
    expect(checkbox.props.checked).toBe(false);
    (checkbox.props.onChange as (event: unknown) => void)({
      target: { checked: true },
    });
    expect(props.onSelectionChange).not.toHaveBeenCalled();
  });

  it("selects the visible permitted scope including missing emails and never includes suppression", async () => {
    const { tree, props } = await renderPanel({
      contacts: [
        sourceContact,
        {
          ...sourceContact,
          id: "missing-email",
          email: null,
          status: "UNVERIFIED",
        },
        { ...sourceContact, id: "suppressed", status: "SUPPRESSED" },
      ],
    });
    const selectAll = elements(tree).find(
      (item) =>
        item.type === "input" &&
        item.props["aria-label"] === "Select all contacts in this view",
    )!;
    (selectAll.props.onChange as (event: unknown) => void)({
      target: { checked: true },
    });
    expect(props.onSelectionChange).toHaveBeenCalledTimes(2);
    expect(props.onSelectionChange).toHaveBeenNthCalledWith(
      1,
      "contact-1",
      true,
    );
    expect(props.onSelectionChange).toHaveBeenNthCalledWith(
      2,
      "missing-email",
      true,
    );
  });

  it("exposes source, time and record details with a separate associated-opportunity action", async () => {
    const { html, tree, props } = await renderPanel();
    expect(html).toContain("<details");
    expect(html).toContain("<summary");
    expect(html).toContain('href="https://data.austintexas.gov/records/1"');
    expect(html).toContain("record-1");
    expect(html).toContain('dateTime="2026-12-03T10:00:00.000Z"');
    expect(html).toContain("Public domain");
    const open = elements(tree).find(
      (item) =>
        item.type === "button" &&
        item.props["data-open-opportunity"] === "opportunity-1",
    )!;
    (open.props.onClick as () => void)();
    expect(props.onOpenOpportunity).toHaveBeenCalledWith("opportunity-1");
    expect(props.onSelectionChange).not.toHaveBeenCalled();
  });

  it("does not expose unsafe source URLs or allow selection during loading", async () => {
    const { html, tree, props } = await renderPanel({
      loading: true,
      contacts: [
        {
          ...sourceContact,
          provenance: {
            ...sourceContact.provenance,
            url: "javascript:alert(1)",
          },
        },
      ],
    });
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Loading contacts");
    expect(html).not.toContain("javascript:");
    const checkbox = elements(tree).find(
      (item) =>
        item.type === "input" && item.props["data-contact-id"] === "contact-1",
    )!;
    expect(checkbox.props.disabled).toBe(true);
    (checkbox.props.onChange as (event: unknown) => void)({
      target: { checked: true },
    });
    expect(props.onSelectionChange).not.toHaveBeenCalled();
  });
});

it("distinguishes missing sourced contacts from an unavailable lookup feature", async () => {
  const { html } = await renderPanel({
    contacts: [],
    publicLookupAvailable: true,
  });
  expect(html).toContain("No sourced contacts yet");
  expect(html).not.toContain("Contact discovery is not connected");
});

it("shows a social-only business channel with a safe link and blocks suppressed channel navigation", async () => {
  const contact = {
    ...sourceContact,
    name: null,
    email: null,
    phone: null,
    contactKind: "BUSINESS_CHANNEL" as const,
    socialLinks: [
      {
        platform: "INSTAGRAM" as const,
        url: "https://www.instagram.com/qa_example_store/",
      },
    ],
  };
  const { html } = await renderPanel({ contacts: [contact] });
  expect(html).toContain("Instagram");
  expect(html).toContain('href="https://www.instagram.com/qa_example_store/"');
  expect(html).toContain("Business channel · buyer unconfirmed");
  const blocked = await renderPanel({
    contacts: [{ ...contact, status: "SUPPRESSED" }],
  });
  expect(blocked.html).not.toContain(
    'href="https://www.instagram.com/qa_example_store/"',
  );
});
