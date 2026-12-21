import type { OpportunityRecord } from "../../../src/lib/opportunities/read-model";
import { readOpportunityContacts } from "../../../src/lib/opportunities/contact-read-model";
import type { ProjectDetailsDraft } from "../[projectId]/project-details-model";

export function opportunityProjectFields(
  source: OpportunityRecord &
    Readonly<{
      discovery?: Readonly<{
        identityStatus: string;
        plannedUse?: string;
        renovationEvidence?: Readonly<{ url: string }>;
        facts?: Readonly<{
          postalStatus?: string;
          description?: string | null;
          websiteUrl?: string | null;
          expectedOpeningText?: string | null;
        }> | null;
      }>;
    }>,
): ProjectDetailsDraft {
  const facts = source.discovery?.facts;
  const eligible =
    source.organizationId === "public"
      ? []
      : readOpportunityContacts([source]).filter(
          (contact) =>
            contact.status === "SOURCE_PROVIDED" &&
            (contact.name || contact.contactKind === "BUSINESS_CHANNEL") &&
            contact.permission !== "UNKNOWN" &&
            (contact.permission === "ORG_PROVIDED" ||
              (contact.verification?.state === "VERIFIED_MULTI_SOURCE" &&
                contact.verification.independentIdentityChannels >= 2 &&
                contact.verification.independentContactChannels >= 2)),
        );
  const contacts = eligible.map((contact, index) => ({
    key: `opportunity-contact-${index}`,
    id: null,
    name: contact.name ?? `${contact.businessName} (business contact)`,
    email: contact.email ?? "",
    phone: contact.phone ?? "",
  }));
  const sourceUrls = [
    source.discovery?.renovationEvidence?.url,
    ...source.evidence.map((item) => item.url),
    ...eligible.map((contact) => contact.provenance.url),
  ].filter((url): url is string => Boolean(url));
  const notes = [
    `Opportunity: ${source.signal}`,
    `Signal date: ${source.signalDate.slice(0, 10)}`,
    source.discovery?.plannedUse
      ? `Planned work: ${source.discovery.plannedUse}`
      : null,
    facts?.description ? `Site notes: ${facts.description}` : null,
    facts?.websiteUrl ? `Website: ${facts.websiteUrl}` : null,
    facts?.expectedOpeningText
      ? `Reported opening: ${facts.expectedOpeningText}`
      : null,
    ...[...new Set(sourceUrls)].map((url) => `Source: ${url}`),
    ...eligible
      .filter((contact) => contact.contactKind === "BUSINESS_CHANNEL")
      .map(
        (contact) =>
          `Business contact: ${contact.businessName}; purchasing authority unconfirmed.`,
      ),
    ...eligible.flatMap((contact) =>
      (contact.socialLinks ?? []).map(
        (link) => `${link.platform}: ${link.url}`,
      ),
    ),
    ...(source.discovery
      ? ["Supplier selection and purchasing authority require confirmation."]
      : []),
  ]
    .filter(Boolean)
    .join("\n");
  return {
    clientName:
      !source.businessName.trim() ||
      source.businessName === "Business not identified"
        ? (source.discovery?.plannedUse?.trim() ?? "")
        : source.businessName,
    // The archived address is evidence and can still contain the disputed ZIP.
    // Do not seed that value into the editable canonical Project location.
    address:
      facts?.postalStatus === "CONFLICT"
        ? source.address.replace(/(\b[A-Z]{2})\s+\d{5}(?:-\d{4})?\s*$/, "$1")
        : source.address,
    latitude: source.latitude,
    longitude: source.longitude,
    contacts: contacts.length
      ? contacts
      : [
          {
            key: "new-project-primary-contact",
            id: null,
            name: "",
            email: "",
            phone: "",
          },
        ],
    surveyorRosterIds: [],
    notes,
  };
}
