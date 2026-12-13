import {
  readSocialLinks,
  type OpportunityContactCandidate,
} from "./contact-read-model";

/** A published account declaration. It does not prove delivery or buyer authority. */
export type PhoneWhatsAppMatch = Readonly<{
  url: string | null;
  sourceUrl: string;
  sourceKey: string;
  recordId: string;
  observedAt: string;
  rawHash: string;
}>;

function phoneKey(value: string | null): string | null {
  if (!value || !/^\+?[\d ()\-.]+$/.test(value)) return null;
  const digits = value.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  // US discovery scope. Extensions and short/international ambiguous numbers
  // must be reviewed before sharing a WhatsApp identity with the base line.
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(digits) ? digits : null;
}

function linkPhone(url: string): string | null {
  const value = new URL(url);
  const digits =
    value.hostname.replace(/^www\./, "") === "wa.me"
      ? value.pathname.slice(1).replace(/\/$/, "")
      : value.searchParams.get("phone");
  return digits && /^1[2-9]\d{2}[2-9]\d{6}$/.test(digits)
    ? phoneKey(digits)
    : null;
}

function publishedByBusiness(contact: OpportunityContactCandidate): boolean {
  const proof = contact.provenance;
  const multi = contact.verification;
  if (
    contact.permission !== "PUBLIC_SOURCE" ||
    contact.status === "SUPPRESSED" ||
    !/^sha256:[a-f0-9]{64}$/.test(proof.rawHash) ||
    !proof.recordId ||
    !Number.isFinite(Date.parse(proof.observedAt)) ||
    Date.parse(proof.observedAt) > Date.now() ||
    !["APPROVED", "PUBLIC_DOMAIN"].includes(proof.license)
  )
    return false;
  try {
    const url = new URL(proof.url);
    if (url.protocol !== "https:" || url.username || url.password) return false;
  } catch {
    return false;
  }
  return (
    (proof.sourceKey === "merchant.official_website" &&
      (contact.contactKind === "BUSINESS_CHANNEL" ||
        (contact.contactKind === "PERSON" &&
          Boolean(contact.name && contact.role))) &&
      proof.license === "APPROVED" &&
      proof.licenseUrl === proof.url) ||
    (contact.status === "SOURCE_PROVIDED" &&
      multi?.state === "VERIFIED_MULTI_SOURCE" &&
      multi.ruleVersion === "contact-multisource-v2" &&
      multi.independentIdentityChannels >= 2 &&
      multi.independentContactChannels >= 2)
  );
}

/** Inputs must first pass the ordinary organization, source and suppression reader. */
export function phoneWhatsAppMatch(
  contact: OpportunityContactCandidate,
  contacts: readonly OpportunityContactCandidate[] = [],
): PhoneWhatsAppMatch | null {
  const phone = phoneKey(contact.phone);
  if (
    !phone ||
    contact.status === "SUPPRESSED" ||
    contact.permission === "UNKNOWN"
  )
    return null;
  const sameStore = [contact, ...contacts].filter(
    (item) =>
      item.opportunityId === contact.opportunityId &&
      item.address === contact.address &&
      item.businessName === contact.businessName,
  );
  // A suppressed alias of this number or published destination remains blocked.
  if (
    sameStore.some(
      (item) =>
        item.status === "SUPPRESSED" &&
        (phoneKey(item.phone) === phone ||
          item.publishedWhatsAppNumbers?.some(
            (number) => phoneKey(number) === phone,
          ) ||
          readSocialLinks(item.socialLinks)?.some(
            (link) =>
              link.platform === "WHATSAPP" && linkPhone(link.url) === phone,
          )),
    )
  )
    return null;
  const matches = sameStore
    .filter(publishedByBusiness)
    .flatMap((item) => [
      ...(readSocialLinks(item.socialLinks) ?? [])
        .filter((link) => link.platform === "WHATSAPP")
        .map((link) => ({
          item,
          url: link.url as string | null,
          phone: linkPhone(link.url),
        })),
      ...(item.provenance.sourceKey === "merchant.official_website"
        ? (item.publishedWhatsAppNumbers ?? [])
        : []
      ).map((number) => ({ item, url: null, phone: phoneKey(number) })),
    ]);
  const match = matches.find((item) => item.phone === phone);
  if (!match) return null;
  return Object.freeze({
    url: match.url,
    sourceUrl: match.item.provenance.url,
    sourceKey: match.item.provenance.sourceKey,
    recordId: match.item.provenance.recordId,
    observedAt: match.item.provenance.observedAt,
    rawHash: match.item.provenance.rawHash,
  });
}
