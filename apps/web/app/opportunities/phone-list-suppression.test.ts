import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { OpportunityContactCandidate } from "../../src/lib/opportunities/contact-read-model";
import { OpportunityCards } from "./opportunity-cards";
import { opportunityTestRecord } from "./opportunity.test-fixture";

it("retains a suppressed phone alias while selecting visible card contacts", () => {
  const record = opportunityTestRecord("phone-suppression");
  const contact: OpportunityContactCandidate = {
    id: "website",
    opportunityId: record.id,
    businessName: record.businessName,
    address: record.address,
    name: null,
    role: "Business contact",
    phone: "512-555-0100",
    email: null,
    merchantName: "Visible fixture",
    contactKind: "BUSINESS_CHANNEL",
    website: "https://fixture.example",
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
  const render = (blocked: boolean) =>
    renderToStaticMarkup(
      createElement(OpportunityCards, {
        records: [
          {
            ...record,
            contacts: [
              contact,
              ...(blocked
                ? [
                    {
                      ...contact,
                      id: "blocked",
                      merchantName: "Hidden alias",
                      status: "SUPPRESSED" as const,
                    },
                  ]
                : []),
            ],
            contactEvidence: [contact.provenance],
          },
        ],
        savedIds: new Set<string>(),
        onSelect: vi.fn(),
        onSave: vi.fn(),
        showContactDetails: true,
      }),
    );
  expect(render(false)).toContain('data-whatsapp-same-number="true"');
  const blocked = render(true);
  expect(blocked).not.toContain("data-whatsapp-same-number");
  expect(blocked).toContain("Visible fixture");
  expect(blocked).not.toContain("Hidden alias");
});
