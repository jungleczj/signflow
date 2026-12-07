import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";
import { opportunitySourceNotice } from "../../src/lib/opportunities/source-attribution";
import {
  readSocialLinks,
  type OpportunityContactCandidate,
} from "../../src/lib/opportunities/contact-read-model";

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
] as const;

export function opportunitiesToCsv(
  records: readonly OpportunityRecord[],
): string {
  const rows = records.map((record) => [
    record.businessName,
    record.address,
    record.signal,
    record.signalDate,
    record.score ?? "",
    record.bucket,
    record.sourceCount,
    record.evidence.map(({ url }) => url).join(" "),
    [
      ...new Set(record.evidence.map(opportunitySourceNotice).filter(Boolean)),
    ].join(" "),
  ]);
  return [columns, ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n");
}

export function contactsToCsv(
  contacts: readonly OpportunityContactCandidate[],
): string {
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
  ];
  const rows = contacts
    .filter((contact) => contact.status !== "SUPPRESSED")
    .map((contact) => [
      contact.name ?? "",
      contact.merchantName ?? contact.businessName,
      contact.role ?? "",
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
  const raw = String(value);
  const text = /^[\s\uFEFF]*[=+@-]/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
