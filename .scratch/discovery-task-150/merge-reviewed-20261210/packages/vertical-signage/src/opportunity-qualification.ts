import type { RawEvidenceRecord } from "@signflow/opportunity-core";

export type SignageLeadRole = "PRIMARY" | "CORROBORATING" | "EXCLUDED";

export type SignageLeadQualificationReason =
  | "DIRECT_SIGN_PERMIT"
  | "TERMINAL_SIGN_PERMIT"
  | "SIGNAGE_RELEVANT_CONSTRUCTION"
  | "NON_SIGNAGE_CONSTRUCTION"
  | "OCCUPANCY_CORROBORATION_ONLY"
  | "TARGET_CONSUMER_NAICS"
  | "NON_TARGET_NAICS"
  | "NON_STOREFRONT_ADDRESS"
  | "INVALID_SOURCE_RECORD"
  | "UNSUPPORTED_SOURCE";

export type SignageLeadQualification = Readonly<{
  role: SignageLeadRole;
  reason: SignageLeadQualificationReason;
}>;

const directSignPermit = Object.freeze({
  role: "PRIMARY",
  reason: "DIRECT_SIGN_PERMIT",
} satisfies SignageLeadQualification);

const terminalSignPermit = Object.freeze({
  role: "EXCLUDED",
  reason: "TERMINAL_SIGN_PERMIT",
} satisfies SignageLeadQualification);

const signageRelevantConstruction = Object.freeze({
  role: "PRIMARY",
  reason: "SIGNAGE_RELEVANT_CONSTRUCTION",
} satisfies SignageLeadQualification);

const nonSignageConstruction = Object.freeze({
  role: "EXCLUDED",
  reason: "NON_SIGNAGE_CONSTRUCTION",
} satisfies SignageLeadQualification);

const occupancyCorroboration = Object.freeze({
  role: "CORROBORATING",
  reason: "OCCUPANCY_CORROBORATION_ONLY",
} satisfies SignageLeadQualification);

const targetConsumerNaics = Object.freeze({
  role: "CORROBORATING",
  reason: "TARGET_CONSUMER_NAICS",
} satisfies SignageLeadQualification);

const nonTargetNaics = Object.freeze({
  role: "EXCLUDED",
  reason: "NON_TARGET_NAICS",
} satisfies SignageLeadQualification);

const nonStorefrontAddress = Object.freeze({
  role: "EXCLUDED",
  reason: "NON_STOREFRONT_ADDRESS",
} satisfies SignageLeadQualification);

const invalidSourceRecord = Object.freeze({
  role: "EXCLUDED",
  reason: "INVALID_SOURCE_RECORD",
} satisfies SignageLeadQualification);

const unsupportedSource = Object.freeze({
  role: "EXCLUDED",
  reason: "UNSUPPORTED_SOURCE",
} satisfies SignageLeadQualification);

const tradeOnlyWorkClass =
  /\b(?:plumb(?:ing)?|roof(?:ing)?|solar|utilit(?:y|ies)|mechanical|hvac)\b/i;

const tradeOnlyDescription =
  /\b(?:plumb(?:ing)?|roof(?:ing)?|rooftop\s+solar|solar\s+panels?|utilit(?:y|ies)|mechanical|hvac)\b/i;

const childTradePermitTypeCodes = new Set(["MP", "EP", "PP"]);

const childTradePermitTypeDescription =
  /\b(?:mechanical|electrical|plumbing)\s+permit\b/i;

const siteFacingConstructionDescription =
  /\b(?:tenant\s+improvement|tenant\s+finish(?:-?out)?|new\s+storefront|storefront|retail|restaurant|facade|build(?:-?out)?|interior\s+finish(?:-?out)?|exterior\s+alteration)\b/i;

const siteFacingPermitClass =
  /\b(?:tenant\s+(?:improvement|finish(?:-?out)?)|commercial\s+finish(?:-?out)?|retail\s+finish(?:-?out)?)\b/i;

const signageRelevantConstructionText =
  /\b(?:tenant\s+improvement|tenant\s+finish(?:-?out)?|new\s+storefront|storefront|retail|restaurant|bakery|facade|build(?:-?out)?|interior\s+finish(?:-?out)?|exterior\s+alteration)\b/i;

const nonStorefrontConstructionText =
  /\b(?:multi-?family|apartments?|dwelling\s+units?|common\s+areas?|stair(?:s|well|\s+treads?)?|elevators?|warehouses?|administrative\s+offices?|office\s+suites?)\b/i;

const storefrontOverrideText =
  /\b(?:retail|restaurant|bakery|storefront|facade|exterior\s+alteration)\b/i;

const excludedNonPhysicalNaics = new Set(["454110", "711510"]);

const nonStorefrontAddressText =
  /(?:^|\s)(?:APT|APARTMENT|PMB|TRLR|TRAILER)\b|(?:^|\s)#\s*\d{4,}\b/i;

const targetNaicsPrefixes = Object.freeze([
  "44",
  "45",
  "621",
  "622",
  "623",
  "71",
  "72",
  "811",
  "812",
]);

const terminalSignPermitStatus =
  /\b(?:final|installed|closed|expired|cancelled|canceled|withdrawn|void)\b/i;

export function qualifySignageLead(
  record: RawEvidenceRecord,
): SignageLeadQualification {
  switch (record.sourceKey) {
    case "austin.sign_banner_permits": {
      const status = readString(record.data, "status") ?? "";
      return terminalSignPermitStatus.test(status)
        ? terminalSignPermit
        : directSignPermit;
    }
    case "austin.construction_permits.commercial":
      return qualifyConstruction(record.data);
    case "austin.certificates_of_occupancy":
      return occupancyCorroboration;
    case "texas.sales_tax_locations.austin":
      return qualifySalesTaxLocation(record.data);
    default:
      return unsupportedSource;
  }
}

function qualifyConstruction(
  data: Readonly<Record<string, unknown>>,
): SignageLeadQualification {
  const permitClass = readString(data, "permitClass") ?? "";
  const permitTypeCode = readString(data, "permitTypeCode") ?? "";
  const permitTypeDescription = readString(data, "permitTypeDescription") ?? "";
  const workClass = readString(data, "workClass") ?? "";
  const description = readString(data, "description") ?? "";

  if (/\bsign(?:age)?\s+permit\b/i.test(permitClass)) {
    return directSignPermit;
  }

  if (
    childTradePermitTypeCodes.has(permitTypeCode.toUpperCase()) ||
    childTradePermitTypeDescription.test(permitTypeDescription)
  ) {
    return nonSignageConstruction;
  }

  if (
    tradeOnlyWorkClass.test(workClass) ||
    (tradeOnlyDescription.test(description) &&
      !siteFacingConstructionDescription.test(description))
  ) {
    return nonSignageConstruction;
  }

  const constructionText = `${permitClass} ${workClass} ${description}`;
  if (
    nonStorefrontConstructionText.test(constructionText) &&
    !storefrontOverrideText.test(constructionText)
  ) {
    return nonSignageConstruction;
  }

  return siteFacingPermitClass.test(permitClass) ||
    signageRelevantConstructionText.test(`${workClass} ${description}`)
    ? signageRelevantConstruction
    : nonSignageConstruction;
}

function qualifySalesTaxLocation(
  data: Readonly<Record<string, unknown>>,
): SignageLeadQualification {
  const name = readString(data, "name");
  const firstSaleDate = readString(data, "firstSaleDate");
  const naics = readString(data, "naics");
  if (
    !name ||
    !firstSaleDate ||
    !naics ||
    !/^\d{2,6}$/.test(naics) ||
    !isValidIsoDate(firstSaleDate)
  ) {
    return invalidSourceRecord;
  }

  if (excludedNonPhysicalNaics.has(naics)) {
    return nonTargetNaics;
  }

  const address = [
    readString(data, "addressNumber"),
    readString(data, "addressText"),
  ]
    .filter(Boolean)
    .join(" ");
  if (nonStorefrontAddressText.test(address)) {
    return nonStorefrontAddress;
  }

  return targetNaicsPrefixes.some((prefix) => naics.startsWith(prefix))
    ? targetConsumerNaics
    : nonTargetNaics;
}

function isValidIsoDate(value: string): boolean {
  const calendar = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (
    !calendar ||
    !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(
      value,
    )
  ) {
    return false;
  }
  const year = Number(calendar[1]);
  const month = Number(calendar[2]);
  const day = Number(calendar[3]);
  const exactDate = new Date(Date.UTC(year, month - 1, day));
  return (
    exactDate.getUTCFullYear() === year &&
    exactDate.getUTCMonth() === month - 1 &&
    exactDate.getUTCDate() === day &&
    !Number.isNaN(new Date(value).valueOf())
  );
}

function readString(
  data: Readonly<Record<string, unknown>>,
  key: string,
): string | undefined {
  const value = data[key];
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}
