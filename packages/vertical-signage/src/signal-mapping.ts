import {
  assertCoordinatePair,
  normalizeEffectiveAt,
  normalizeWhitespace,
  type NormalizedSignal,
  type RawEvidenceRecord,
} from "@signflow/opportunity-core";

const sourceTypes = {
  "austin.sign_banner_permits": "SIGN_PERMIT",
  "austin.construction_permits.commercial": "TENANT_IMPROVEMENT",
  "austin.certificates_of_occupancy": "CERTIFICATE_OF_OCCUPANCY",
  "texas.sales_tax_locations.austin": "NEW_BUSINESS_REGISTRATION",
} as const;

export function createSignageSignalMapperRegistry() {
  return Object.freeze({
    require(sourceKey: string) {
      if (!(sourceKey in sourceTypes)) {
        throw new Error("SIGNAGE_SOURCE_UNSUPPORTED");
      }
      return mapSignageSourceRecord;
    },
  });
}

export function mapSignageSourceRecord(
  record: RawEvidenceRecord,
): NormalizedSignal {
  const signalType = sourceTypes[record.sourceKey as keyof typeof sourceTypes];
  if (!signalType) {
    throw new Error("SIGNAGE_SOURCE_UNSUPPORTED");
  }
  const effectiveValue =
    readString(record.data, "inDate") ??
    readString(record.data, "issueDate") ??
    readString(record.data, "firstSaleDate");
  if (!effectiveValue) {
    throw new Error("EFFECTIVE_AT_REQUIRED");
  }
  const postalCode = readString(record.data, "zip");
  if (!postalCode || !/^\d{5}(?:-\d{4})?$/.test(postalCode)) {
    throw new Error("POSTAL_CODE_INVALID");
  }
  const latitude = record.data.latitude;
  const longitude = record.data.longitude;
  assertCoordinatePair(latitude, longitude);
  const businessName =
    record.sourceKey === "texas.sales_tax_locations.austin"
      ? readString(record.data, "name")
      : undefined;

  return Object.freeze({
    signalType,
    effectiveAt: normalizeEffectiveAt(effectiveValue),
    ...(businessName
      ? { businessName: normalizeWhitespace(businessName) }
      : {}),
    postalCode,
    ...(typeof latitude === "number" && typeof longitude === "number"
      ? { latitude, longitude }
      : {}),
    evidence: Object.freeze({ ...record.data }),
  });
}

function readString(
  record: Readonly<Record<string, unknown>>,
  key: string,
): string | undefined {
  const value = record[key];
  return typeof value === "string" && value.trim().length > 0
    ? value
    : undefined;
}
