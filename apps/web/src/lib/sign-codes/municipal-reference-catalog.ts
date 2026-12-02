import type { SignCodeSource } from "./catalog";
import { municipalSourcesFor } from "./municipal-source-registry.ts";

/**
 * Generic municipal three-field reference catalog.
 *
 * Adding a reviewed city means adding one data entry here. Runtime matching,
 * archive key selection and script imports all go through the same engine, so
 * no per-city or per-state module is needed.
 */

export type MunicipalReferenceField = Readonly<{
  value: string;
  condition: string;
}>;

export type MunicipalReferenceSummary = Readonly<{
  applicability: string;
  maxArea: MunicipalReferenceField;
  permit: MunicipalReferenceField;
  height: MunicipalReferenceField;
}>;

export type MunicipalReferenceFields = Readonly<{
  status: "MUNICIPAL_REFERENCE";
  scope: "MUNICIPAL_CONDITIONAL";
  reviewedAt: string;
  sources: readonly SignCodeSource[];
  maxArea: string;
  permit: string;
  height: string;
  summary: MunicipalReferenceSummary;
  guidance: readonly string[];
  limitations: readonly string[];
}>;

export type SelectedMunicipalReference = MunicipalReferenceFields &
  Readonly<{
    jurisdictionKey: string;
    stateCode: string;
    city: string;
  }>;

type SignTypeMatch = Readonly<{
  mode: "exact" | "includes";
  tokens: readonly string[];
}>;

type MunicipalReferenceVariant = Readonly<{
  jurisdictionKey: string;
  match?: SignTypeMatch;
  referenceTypes?: readonly string[];
  fields: MunicipalReferenceFields;
}>;

type MunicipalReferenceEntry = Readonly<{
  stateCode: string;
  city: string;
  /** Most specific variants first; the last variant without a match is the default. */
  variants: readonly MunicipalReferenceVariant[];
}>;

function sourcesFor(jurisdictionKey: string): readonly SignCodeSource[] {
  return municipalSourcesFor(jurisdictionKey).map(({ title, url }) => ({
    title,
    url,
  }));
}

function field(value: string, condition: string): MunicipalReferenceField {
  return { value, condition };
}

export function normalizeMunicipalCity(
  city: string | null | undefined,
): string | null {
  const normalized = city
    ?.normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");
  return normalized || null;
}

function normalizeSignType(
  signType: string | null | undefined,
): string | null {
  const normalized = signType
    ?.toLowerCase()
    .replace(/\(beta\)/g, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return normalized || null;
}

function matchesSignType(
  match: SignTypeMatch,
  signType: string | null | undefined,
): boolean {
  const normalized = normalizeSignType(signType);
  if (!normalized) return false;
  return match.mode === "exact"
    ? match.tokens.includes(normalized)
    : match.tokens.some((token) => normalized.includes(token));
}

const FONTANA_SOURCES = sourcesFor("US:CA:FONTANA:GENERAL");
const FORT_WORTH_SOURCES = sourcesFor("US:TX:CITY:FORT_WORTH:GENERAL");
const SANDY_SOURCES = sourcesFor("US:UT:CITY:SANDY:GENERAL");

const FONTANA_WALL_FIELDS: MunicipalReferenceFields = {
  status: "MUNICIPAL_REFERENCE",
  scope: "MUNICIPAL_CONDITIONAL",
  reviewedAt: "2026-11-22",
  sources: FONTANA_SOURCES,
  maxArea:
    "If a commercial wall sign: 1 sq ft per linear ft of business frontage; 100/150 sq ft caps by frontage.",
  height:
    "Wall signs must not extend above the eave line; letter-height conditions also apply.",
  permit:
    "City sign review; $105 wall permit + $71 issuance; other fees extra.",
  summary: {
    applicability: "Commercial wall signs · Confirm zone / sign program",
    maxArea: field(
      "1 sq ft / frontage ft",
      "<100 ft: cap 100 sq ft · ≥100 ft: cap 150 sq ft",
    ),
    permit: field("$105 + $71", "Wall permit + issuance · Extra fees apply"),
    height: field("At/below eave line", "Letter-height rules apply"),
  },
  guidance: [
    "For nonresidential C-1/C-2/RMU/FBC wall signs, frontage below 100 ft has a 100 sq ft cap; frontage of 100 ft or more has a combined primary/secondary cap of 150 sq ft. Downtown and approved sign programs can differ.",
    "Multi-tenant commercial frontage below 50 ft: letters are limited to the greater of 24 inches or 70% of adjacent surface height. Wall projection is limited to 12 inches (§30-746(f)).",
    "The 2026 fee schedule separately lists a $195 wall-sign plan check and $71 plan-check issuance item; planning, electrical and other applicable charges are not included in the permit items above.",
  ],
  limitations: [
    "Conditional city reference: confirm city jurisdiction, zoning, frontage and any approved sign program; this is not a permit approval or a total fee quote.",
  ],
};

const FONTANA_GENERAL_FIELDS: MunicipalReferenceFields = {
  status: "MUNICIPAL_REFERENCE",
  scope: "MUNICIPAL_CONDITIONAL",
  reviewedAt: "2026-11-22",
  sources: FONTANA_SOURCES,
  maxArea: "Limits vary by zoning and sign type — Fontana Tables 30-742–745.",
  height: "Height varies by sign type and zoning — Fontana Tables 30-742–745.",
  permit:
    "City sign review; permit and plan-check fees depend on sign type.",
  summary: {
    applicability: "Fontana permanent signs · Confirm zone / sign program",
    maxArea: field("By sign type", "Tables 30-742–745"),
    permit: field("City sign review", "Fees depend on sign type"),
    height: field("By sign type", "Tables 30-742–745"),
  },
  guidance: [
    "Fontana permanent-sign standards distinguish residential, commercial/mixed-use, industrial and public uses; select the actual zoning and sign classification before applying a numeric limit.",
    "The city sign checklist requires the site, building elevations, sign dimensions, materials and illumination; the applicable ordinance or approved sign program governs review.",
  ],
  limitations: [
    "Conditional city reference: confirm city jurisdiction, zoning, frontage and any approved sign program; this is not a permit approval or a total fee quote.",
  ],
};

const FORT_WORTH_FIELDS: MunicipalReferenceFields = {
  status: "MUNICIPAL_REFERENCE",
  scope: "MUNICIPAL_CONDITIONAL",
  reviewedAt: "2026-11-27",
  sources: FORT_WORTH_SOURCES,
  maxArea:
    "§6.408: 10% of facade (cap 500 sq ft) for attached signs in E–K districts; confirm zoning and exceptions.",
  permit:
    "City sign permit required: $33 application plus display-area, height and electrical components.",
  height:
    "Roof signs: max 4 ft above roof/parapet; no single numeric wall-sign height.",
  summary: {
    applicability:
      "Fort Worth attached signs · Confirm zone, classification & exceptions",
    maxArea: field(
      "10% facade; cap 500 sq ft",
      "E–K districts; >15 ft: 1.5 sq ft/ft; 1,340 sq ft tenant cap",
    ),
    permit: field(
      "$33 + area/height/electrical",
      "Separate permit per sign; total needs dimensions & amps",
    ),
    height: field(
      "Roof: max 4 ft above roof",
      "No single wall height; check frontage, 3 ft projection",
    ),
  },
  guidance: [
    "§6.408 governs attached on-premise signs in commercial/industrial districts E–K, subject to exceptions. Confirm the site's zoning district and sign classification before applying any numeric limit.",
    "Facade sign area is capped at 10% (500 sq ft); structures above 15 ft instead use 1.5 sq ft per linear foot of facade, and a tenant's total attached signage is capped at 1,340 sq ft.",
    "Attached sign length is at most 75% of building or space frontage (whichever is less); projection is at most 3 ft; roof signs may extend at most 4 ft above the roof or parapet.",
    "The city fee schedule lists a $33 application fee plus display-area, height-above-grade and electrical-amperage components; a total cannot be quoted without the actual sign dimensions, height and load.",
  ],
  limitations: [
    "Conditional Fort Worth reference: confirm city jurisdiction, zoning district, sign classification and any approved sign program. This is neither a permit approval nor a fee quote.",
    "The online codification may lag official legislation; the application could not fetch these official pages live, so the values come from a reviewed 2026-11-27 source inspection.",
  ],
};

const SANDY_PYLON_FIELDS: MunicipalReferenceFields = {
  status: "MUNICIPAL_REFERENCE",
  scope: "MUNICIPAL_CONDITIONAL",
  reviewedAt: "2026-11-30",
  sources: SANDY_SOURCES,
  maxArea:
    "§21-26-12 Attachment B: 100 sq ft + 1 sq ft per frontage ft over 100 ft, capped at 200 sq ft for qualifying I-15 pylon signs.",
  permit:
    "§21-26-2: permit required to erect, install, paint or change the face of a permanent sign; noncommercial opinion signs are exempt.",
  height:
    "§21-26-7: max 25 ft above the nearest traveled I-15 lane or frontage road, whichever is greater.",
  summary: {
    applicability: "Sandy I-15 pylon signs · Confirm frontage & classification",
    maxArea: field(
      "Up to 200 sq ft",
      "I-15 pylon formula: 100 + 1 sq ft per frontage ft over 100 ft",
    ),
    permit: field(
      "Permit required",
      "Permanent signs; noncommercial opinion signs exempt",
    ),
    height: field(
      "25 ft",
      "Measured from nearest freeway lane or frontage road, whichever is greater",
    ),
  },
  guidance: [
    "Sandy City Code §21-26-2 requires a sign permit for new, added, enlarged or face-changed signs; permits expire after 180 days unless tied to a building permit.",
    "Sandy City Code §21-26-7 allows qualifying I-15 parcels a pylon sign no taller than 25 ft above the nearest traveled freeway lane or frontage road, whichever is greater.",
    "Sandy City Code §21-26-12 and Attachment B size a qualifying freeway pylon sign at 100 sq ft plus 1 sq ft per lineal ft of frontage beyond 100 ft, up to 200 sq ft; pylon use also requires at least 7 acres or 300 ft of frontage and a 30 ft setback.",
    "The city's official sign page confirms that permanent signs require a permit and links the Cityworks application; no numeric fee was imported because the Utah city fee schedule was not directly verified.",
  ],
  limitations: [
    "Conditional Sandy reference: confirm city jurisdiction, zoning, sign classification, I-15 eligibility, frontage and any approved sign program. This is neither a permit approval nor a fee quote.",
    "The Municode codification may lag official legislation and direct live retrieval returned 403; values come from a reviewed 2026-11-30 source inspection.",
    "Sandy, Oregon fee figures are not applicable to Sandy, Utah and are not included.",
  ],
};

const SANDY_GENERAL_FIELDS: MunicipalReferenceFields = {
  ...SANDY_PYLON_FIELDS,
  maxArea:
    "I-15 pylon signs cap at 200 sq ft under §21-26-12 Attachment B; other sign types vary by zoning and classification.",
  height:
    "Pylon signs cap at 25 ft under §21-26-7; other signs vary by type and zoning.",
  summary: {
    ...SANDY_PYLON_FIELDS.summary,
    applicability: "Sandy permanent signs · Confirm zone & classification",
  },
};

export const MUNICIPAL_REFERENCE_CATALOG: readonly MunicipalReferenceEntry[] = [
  {
    stateCode: "CA",
    city: "Fontana",
    variants: [
      {
        jurisdictionKey: "US:CA:FONTANA:COMMERCIAL_WALL",
        match: {
          mode: "exact",
          tokens: [
            "wall sign",
            "wall signs",
            "channel letters",
            "channel letter",
            "channel shape",
            "dimensional letters",
            "single letter",
            "singleletter",
            "cabinet/lightbox sign",
          ],
        },
        referenceTypes: ["COMMERCIAL_WALL"],
        fields: FONTANA_WALL_FIELDS,
      },
      {
        jurisdictionKey: "US:CA:FONTANA:GENERAL",
        fields: FONTANA_GENERAL_FIELDS,
      },
    ],
  },
  {
    stateCode: "TX",
    city: "Fort Worth",
    variants: [
      {
        jurisdictionKey: "US:TX:CITY:FORT_WORTH:GENERAL",
        fields: FORT_WORTH_FIELDS,
      },
    ],
  },
  {
    stateCode: "UT",
    city: "Sandy",
    variants: [
      {
        jurisdictionKey: "US:UT:CITY:SANDY:FREEWAY_PYLON",
        match: {
          mode: "includes",
          tokens: ["pylon", "pole sign", "freeway pylon", "freeway facing"],
        },
        fields: SANDY_PYLON_FIELDS,
      },
      {
        jurisdictionKey: "US:UT:CITY:SANDY:GENERAL",
        fields: SANDY_GENERAL_FIELDS,
      },
    ],
  },
];

export type MunicipalReferenceInput = Readonly<{
  stateCode: string | null | undefined;
  city: string | null | undefined;
  signType?: string | null;
  referenceType?: string | null;
}>;

function selection(
  entry: MunicipalReferenceEntry,
  variant: MunicipalReferenceVariant,
): SelectedMunicipalReference {
  return {
    jurisdictionKey: variant.jurisdictionKey,
    stateCode: entry.stateCode,
    city: entry.city,
    ...variant.fields,
  };
}

function entryFor(
  stateCode: string | null | undefined,
  city: string | null | undefined,
): MunicipalReferenceEntry | null {
  const normalizedCity = normalizeMunicipalCity(city);
  if (!stateCode || !normalizedCity) return null;
  return (
    MUNICIPAL_REFERENCE_CATALOG.find(
      (entry) =>
        entry.stateCode === stateCode.toUpperCase() &&
        normalizeMunicipalCity(entry.city) === normalizedCity,
    ) ?? null
  );
}

/** Generic selection used by the resolver, archive reader and import scripts. */
export function selectMunicipalReference(
  input: MunicipalReferenceInput,
): SelectedMunicipalReference | null {
  const entry = entryFor(input.stateCode, input.city);
  if (!entry) return null;

  const referenceType = input.referenceType?.trim().toUpperCase();
  if (referenceType) {
    const byReferenceType = entry.variants.find((variant) =>
      variant.referenceTypes?.includes(referenceType),
    );
    if (byReferenceType) return selection(entry, byReferenceType);
  }

  const bySignType = entry.variants.find(
    (variant) =>
      variant.match && matchesSignType(variant.match, input.signType),
  );
  if (bySignType) return selection(entry, bySignType);

  const fallback = entry.variants.find(
    (variant) => !variant.match && !variant.referenceTypes?.length,
  );
  return fallback ? selection(entry, fallback) : null;
}

export function municipalJurisdictionKeyFor(
  input: MunicipalReferenceInput,
): string | null {
  return selectMunicipalReference(input)?.jurisdictionKey ?? null;
}

export function municipalReferenceForJurisdictionKey(
  jurisdictionKey: string,
): SelectedMunicipalReference | null {
  for (const entry of MUNICIPAL_REFERENCE_CATALOG) {
    const variant = entry.variants.find(
      (candidate) => candidate.jurisdictionKey === jurisdictionKey,
    );
    if (variant) return selection(entry, variant);
  }
  return null;
}
