import { phoneLabel } from "./phone-label";
import { phoneWhatsAppMatch } from "../../src/lib/opportunities/phone-whatsapp";
import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";
import { opportunitySourceNotice } from "../../src/lib/opportunities/source-attribution";
import {
  readSocialLinks,
  readDiscoveryContacts,
  type OpportunityContactCandidate,
} from "../../src/lib/opportunities/contact-read-model";

function exportRole(contact: OpportunityContactCandidate) {
  if (!contact.phone || (!contact.verification && !contact.contactKind))
    return contact.role;
  return [
    contact.role,
    phoneLabel(contact),
    contact.referenceOnly ? "Reference only" : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

const columns = [
  "Business",
  "Address",
  "Signal",
  "Signal date",
  "Score",
  "Bucket",
  "Sources",
  "Evidence URLs",
  "Source attribution",
  "Contact names",
  "Contact roles",
  "Emails",
  "Phones",
  "Social channels",
  "Social URLs",
  "Contact status",
  "Contact permission",
  "Contact source URLs",
  "Contact source keys",
  "Contact observed at",
  "Contact licenses",
  "Contact verification",
  "Contact raw hashes",
  "Contact license URLs",
  "Contact attribution",
  "WhatsApp same number",
  "WhatsApp URL",
  "WhatsApp evidence URL",
  "WhatsApp observed at",
  "WhatsApp evidence hash",
] as const;

export function opportunitiesToCsv(
  records: readonly OpportunityRecord[],
): string {
  const allContacts = readDiscoveryContacts(records);
  const contacts = allContacts.filter(
    (contact) => contact.status !== "SUPPRESSED",
  );
  const rows = records.map((record) => {
    const linked = contacts.filter(
      (contact) => contact.opportunityId === record.id,
    );
    // One line per contact, in the same order in every column; preserve all
    // sourced candidates without implying consent or purchasing authority.
    const values = (
      pick: (contact: OpportunityContactCandidate) => string | null | undefined,
    ) => linked.map((contact) => csvSafeText(pick(contact) ?? "")).join("\n");
    return [
      record.businessName,
      record.address,
      record.signal,
      record.signalDate,
      record.score ?? "",
      record.bucket,
      record.sourceCount,
      record.evidence.map(({ url }) => url).join(" "),
      [
        ...new Set(
          record.evidence.map(opportunitySourceNotice).filter(Boolean),
        ),
      ].join(" "),
      values((contact) => contact.name ?? contact.merchantName),
      values(exportRole),
      values((contact) => contact.email),
      values((contact) => contact.phone),
      values((contact) =>
        (contact.socialLinks ?? []).map((link) => link.platform).join(" "),
      ),
      values((contact) =>
        (contact.socialLinks ?? []).map((link) => link.url).join(" "),
      ),
      values((contact) => contact.status),
      values((contact) => contact.permission),
      values((contact) => contact.provenance.url),
      values((contact) => contact.provenance.sourceKey),
      values((contact) => contact.provenance.observedAt),
      values((contact) => contact.provenance.license),
      values((contact) => contact.verification?.state ?? "UNVERIFIED"),
      values((contact) => contact.provenance.rawHash),
      values((contact) => contact.provenance.licenseUrl),
      values((contact) => contact.provenance.attribution),
      values((contact) =>
        phoneWhatsAppMatch(contact, allContacts)
          ? "PUBLISHED_SAME_NUMBER"
          : contact.phone
            ? "UNCONFIRMED"
            : "",
      ),
      values((contact) => phoneWhatsAppMatch(contact, allContacts)?.url),
      values((contact) => phoneWhatsAppMatch(contact, allContacts)?.sourceUrl),
      values((contact) => phoneWhatsAppMatch(contact, allContacts)?.observedAt),
      values((contact) => phoneWhatsAppMatch(contact, allContacts)?.rawHash),
    ];
  });
  return [columns, ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n");
}

export function contactsToCsv(
  contacts: readonly OpportunityContactCandidate[],
  relatedContacts: readonly OpportunityContactCandidate[] = [],
): string {
  const matchContacts = [...contacts, ...relatedContacts];
  const columns = [
    "Name",
    "Company",
    "Role",
    "Email",
    "Phone",
    "Address",
    "Opportunity ID",
    "Status",
    "Permission",
    "Source",
    "Source record",
    "Source URL",
    "Observed at",
    "Raw hash",
    "License",
    "Merchant",
    "Website candidate",
    "Contact kind",
    "Purchasing authority",
    "License URL",
    "Attribution",
    "Social platforms",
    "Social URLs",
    "WhatsApp same number",
    "WhatsApp URL",
    "WhatsApp evidence URL",
    "WhatsApp observed at",
    "WhatsApp evidence hash",
  ];
  const rows = contacts
    .filter((contact) => contact.status !== "SUPPRESSED")
    .map((contact) => [
      contact.name ?? "",
      contact.merchantName ?? contact.businessName,
      exportRole(contact) ?? "",
      contact.email ?? "",
      contact.phone ?? "",
      contact.address,
      contact.opportunityId,
      contact.status,
      contact.permission,
      contact.provenance.sourceKey,
      contact.provenance.recordId,
      contact.provenance.url,
      contact.provenance.observedAt,
      contact.provenance.rawHash,
      contact.provenance.license,
      contact.merchantName ?? "",
      contact.website ?? "",
      contact.contactKind ??
        (isProjectContact(contact) ? "PROJECT_CONTACT" : ""),
      contact.purchasingAuthority ??
        (isProjectContact(contact) ? "UNCONFIRMED" : ""),
      contact.provenance.licenseUrl ?? "",
      contact.provenance.attribution ?? "",
      (readSocialLinks(contact.socialLinks) ?? [])
        .map((link) => link.platform)
        .join(" "),
      (readSocialLinks(contact.socialLinks) ?? [])
        .map((link) => link.url)
        .join(" "),
      phoneWhatsAppMatch(contact, matchContacts)
        ? "PUBLISHED_SAME_NUMBER"
        : contact.phone
          ? "UNCONFIRMED"
          : "",
      phoneWhatsAppMatch(contact, matchContacts)?.url ?? "",
      phoneWhatsAppMatch(contact, matchContacts)?.sourceUrl ?? "",
      phoneWhatsAppMatch(contact, matchContacts)?.observedAt ?? "",
      phoneWhatsAppMatch(contact, matchContacts)?.rawHash ?? "",
    ]);
  return [columns, ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n");
}

function isProjectContact(contact: OpportunityContactCandidate): boolean {
  return [
    "austin.sign_banner_permits",
    "austin.construction_permits.commercial",
  ].includes(contact.provenance.sourceKey);
}

function csvCell(value: string | number): string {
  const text = csvSafeText(String(value));
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function csvSafeText(raw: string): string {
  return /^[\s\uFEFF]*[=+@-]/.test(raw) ? `'${raw}` : raw;
}
