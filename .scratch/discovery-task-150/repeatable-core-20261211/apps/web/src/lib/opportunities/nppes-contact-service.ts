import { createHash } from "node:crypto";

import type { OpportunityContactCandidate } from "./contact-read-model";

export type NppesContactLookupInput = Readonly<{
  opportunityId: string;
  organizationId: string;
  businessName: string;
  address: string;
}>;
export type NppesContactEvidence = OpportunityContactCandidate["provenance"];
export type NppesContactLookupResult = Readonly<{
  contacts: readonly (OpportunityContactCandidate & {
    organizationId: string;
  })[];
  contactEvidence: readonly NppesContactEvidence[];
  state: "FOUND" | "NO_MATCH";
}>;
type Dependencies = Readonly<{
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
  now?: () => Date;
  signal?: AbortSignal;
}>;
type PostalAddress = Readonly<{
  street: string;
  city: string;
  state: string;
  zip: string;
}>;

// Official API 2.1 / NPI-2 / LOCATION schema verified against the API page's
// own documentation bundle, without querying provider records (2026-12-03):
// https://npiregistry.cms.hhs.gov/api-page
// Public, free FOIA dissemination basis (never outreach consent):
// https://www.cms.gov/medicare/regulations-guidance/administrative-simplification/data-dissemination
const ENDPOINT = "https://npiregistry.cms.hhs.gov/api/";
const US_STATES = new Set(
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(
    " ",
  ),
);

export async function lookupNppesOrganizationContacts(
  value: unknown,
  dependencies: Dependencies = {},
): Promise<NppesContactLookupResult> {
  const input = readInput(value);
  const address = parseAddress(input.address);
  const url = new URL(ENDPOINT);
  url.search = new URLSearchParams({
    version: "2.1",
    enumeration_type: "NPI-2",
    organization_name: input.businessName,
    city: address.city,
    state: address.state,
    postal_code: address.zip,
    limit: "20",
  }).toString();
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (dependencies.signal?.aborted) controller.abort();
  dependencies.signal?.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(abort, 8000);
  let records: unknown[];
  try {
    const response = await (dependencies.fetch ?? fetch)(url.href, {
      method: "GET",
      redirect: "error",
      cache: "no-store",
      headers: { accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok || response.redirected) throw new Error();
    const payload: unknown = await response.json();
    if (!isObject(payload) || "Errors" in payload) throw new Error();
    if (payload.result_count === 0 && payload.results === undefined) {
      records = [];
    } else if (Array.isArray(payload.results)) {
      records = payload.results;
    } else {
      throw new Error();
    }
  } catch {
    throw new Error("PUBLIC_CONTACTS_UPSTREAM_FAILED");
  } finally {
    clearTimeout(timeout);
    dependencies.signal?.removeEventListener("abort", abort);
  }
  const observedAt = (dependencies.now ?? (() => new Date()))().toISOString();
  const contacts: (OpportunityContactCandidate & { organizationId: string })[] =
    [];
  const seen = new Set<string>();
  for (const record of records.slice(0, 20)) {
    if (
      !isObject(record) ||
      record.enumeration_type !== "NPI-2" ||
      !isObject(record.basic) ||
      record.basic.status !== "A"
    )
      continue;
    const npi =
      typeof record.number === "number" || typeof record.number === "string"
        ? String(record.number)
        : "";
    if (!/^\d{10}$/.test(npi)) continue;
    const names = [record.basic.organization_name];
    if (Array.isArray(record.other_names)) {
      for (const alternate of record.other_names) {
        if (isObject(alternate)) names.push(alternate.organization_name);
      }
    }
    const matchedName = names.find(
      (name) =>
        typeof name === "string" &&
        normalizeOrganization(name) ===
          normalizeOrganization(input.businessName),
    );
    if (typeof matchedName !== "string" || !Array.isArray(record.addresses))
      continue;
    for (const location of record.addresses) {
      if (!isMatchingLocation(location, address)) continue;
      const phone = location.telephone_number.trim();
      // Deliberately project before hashing. Never retain personal names,
      // authorized officials, mailing contacts, endpoints, or the raw response.
      const subset = {
        npi,
        organizationName: matchedName,
        location: {
          address_purpose: "LOCATION",
          country_code: "US",
          address_1: location.address_1,
          address_2:
            typeof location.address_2 === "string" ? location.address_2 : "",
          city: location.city,
          state: location.state,
          postal_code: location.postal_code,
          telephone_number: phone,
        },
      };
      const rawHash = `sha256:${createHash("sha256").update(JSON.stringify(subset)).digest("hex")}`;
      if (seen.has(rawHash)) continue;
      seen.add(rawHash);
      const provenance: NppesContactEvidence = {
        sourceKey: "cms.nppes.organizations",
        recordId: npi,
        url: `https://npiregistry.cms.hhs.gov/provider-view/${npi}`,
        observedAt,
        rawHash,
        license: "PUBLIC_DOMAIN",
      };
      contacts.push({
        id: `${input.opportunityId}:nppes:${npi}:${rawHash.slice(7, 19)}`,
        opportunityId: input.opportunityId,
        organizationId: input.organizationId,
        businessName: input.businessName,
        address: input.address,
        name: null,
        role: "Organization office",
        email: null,
        phone,
        status: "UNVERIFIED",
        permission: "PUBLIC_SOURCE",
        provenance,
      });
    }
  }
  return {
    contacts,
    contactEvidence: contacts.map((contact) => contact.provenance),
    state: contacts.length ? "FOUND" : "NO_MATCH",
  };
}

function readInput(value: unknown): NppesContactLookupInput {
  if (!isObject(value)) throw new Error("PUBLIC_CONTACTS_INPUT_INVALID");
  const read = (key: string, max: number): string => {
    const text = value[key];
    if (
      typeof text !== "string" ||
      !text.trim() ||
      text.length > max ||
      /[\u0000-\u001f\u007f]/.test(text)
    )
      throw new Error("PUBLIC_CONTACTS_INPUT_INVALID");
    return text.trim();
  };
  const input = {
    opportunityId: read("opportunityId", 160),
    organizationId: read("organizationId", 160),
    businessName: read("businessName", 200),
    address: read("address", 500),
  };
  if (
    /^(?:Business opportunity|Commercial project|Sign opportunity|Occupancy opportunity)\b/i.test(
      input.businessName,
    ) ||
    !normalizeOrganization(input.businessName)
  )
    throw new Error("PUBLIC_CONTACTS_INPUT_INVALID");
  parseAddress(input.address);
  return input;
}

function parseAddress(value: string): PostalAddress {
  const match = /^(.+),\s*([^,]+),\s*([A-Za-z]{2})\s+(\d{5})(?:-\d{4})?$/.exec(
    value,
  );
  if (
    !match ||
    !/^\d+[A-Za-z]?(?:-\d+)?\s+\S/.test(match[1]!.trim()) ||
    !US_STATES.has(match[3]!.toUpperCase())
  )
    throw new Error("PUBLIC_CONTACTS_INPUT_INVALID");
  return {
    street: match[1]!.trim(),
    city: match[2]!.trim(),
    state: match[3]!.toUpperCase(),
    zip: match[4]!,
  };
}

function normalizeOrganization(value: string): string {
  return value
    .normalize("NFKC")
    .toUpperCase()
    .replace(/[.'’]/g, "")
    .replace(/&/g, " AND ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(
      /(?:\s+(?:LLC|INC|INCORPORATED|CORP|CORPORATION|PLLC|LLP|LTD|LIMITED))+$/,
      "",
    );
}

function normalizedWords(value: string): string {
  return value
    .normalize("NFKC")
    .toUpperCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function normalizeStreet(value: string): string {
  const abbreviations: Record<string, string> = {
    STREET: "ST",
    ROAD: "RD",
    AVENUE: "AVE",
    BOULEVARD: "BLVD",
    DRIVE: "DR",
    LANE: "LN",
    COURT: "CT",
    CIRCLE: "CIR",
    HIGHWAY: "HWY",
    PARKWAY: "PKWY",
    NORTH: "N",
    SOUTH: "S",
    EAST: "E",
    WEST: "W",
    NORTHEAST: "NE",
    NORTHWEST: "NW",
    SOUTHEAST: "SE",
    SOUTHWEST: "SW",
    SUITE: "UNIT",
    STE: "UNIT",
    APARTMENT: "UNIT",
    APT: "UNIT",
    BUILDING: "BLDG",
  };
  return normalizedWords(value.replace(/#/g, " UNIT "))
    .split(" ")
    .map((word) => abbreviations[word] ?? word)
    .join(" ");
}

function isMatchingLocation(
  value: unknown,
  address: PostalAddress,
): value is Record<string, unknown> & { telephone_number: string } {
  if (
    !isObject(value) ||
    value.address_purpose !== "LOCATION" ||
    value.country_code !== "US"
  )
    return false;
  if (
    !["address_1", "city", "state", "postal_code", "telephone_number"].every(
      (key) => typeof value[key] === "string",
    )
  )
    return false;
  if (
    value.address_2 !== undefined &&
    value.address_2 !== null &&
    typeof value.address_2 !== "string"
  )
    return false;
  const street = `${value.address_1} ${value.address_2 ?? ""}`;
  return (
    normalizeStreet(street) === normalizeStreet(address.street) &&
    normalizedWords(String(value.city)) === normalizedWords(address.city) &&
    normalizedWords(String(value.state)) === address.state &&
    /^\d{5}(?:\d{4}|-\d{4})?$/.test(String(value.postal_code)) &&
    String(value.postal_code).slice(0, 5) === address.zip &&
    typeof value.telephone_number === "string" &&
    /^[+\d().\s-]{7,30}(?:\s*(?:x|ext\.?)\s*\d+)?$/i.test(
      value.telephone_number.trim(),
    ) &&
    value.telephone_number.replace(/\D/g, "").length >= 7
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
