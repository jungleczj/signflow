import type { OpportunityContactCandidate } from "../../src/lib/opportunities/contact-read-model";

const permitRoles = new Map([
  ["APPLICANT", "Permit applicant"],
  ["PROPERTY_OWNER", "Property owner"],
  ["OWNER", "Property owner"],
  ["CONTRACTOR", "Permit contractor"],
  ["TENANT", "Tenant"],
  ["PERMIT_CONTACT", "Permit contact"],
  ["DESIGNER", "Designer"],
  ["DESIGN_FIRM", "Design firm"],
  ["RAS", "Accessibility specialist"],
]);

export function phoneLabel(contact: OpportunityContactCandidate): string {
  if (contact.verification?.state === "PRIMARY_APPLICATION_RECORD") {
    return permitRoles.get(contact.verification.sourceRole) ?? "Permit contact";
  }
  if (contact.contactKind === "BUSINESS_CHANNEL") return "Business phone";
  if (contact.verification?.state === "VERIFIED_MULTI_SOURCE")
    return "Business contact";
  return contact.role || "Other phone";
}
