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
  const postalCode = normalizePostalCode(readString(record.data, "zip"));
  if (!postalCode || !/^\d{5}(?:-\d{4})?$/.test(postalCode)) {
    throw new Error("POSTAL_CODE_INVALID");
  }
  const latitude = readCoordinate(record.data.latitude);
  const longitude = readCoordinate(record.data.longitude);
  assertCoordinatePair(latitude, longitude);
  const addressLine1 = readAddress(record.data);
  const businessName = readBusinessName(
    record.sourceKey,
    record.data,
    addressLine1,
  );
  const city = readString(record.data, "city");
  const state = readString(record.data, "state");

  return Object.freeze({
    signalType,
    effectiveAt: normalizeEffectiveAt(effectiveValue),
    ...(businessName ? { businessName } : {}),
    ...(addressLine1 ? { addressLine1 } : {}),
    ...(city ? { city: normalizeWhitespace(city) } : {}),
    ...(state ? { state: normalizeWhitespace(state).toUpperCase() } : {}),
    postalCode,
    ...(typeof latitude === "number" && typeof longitude === "number"
      ? { latitude, longitude }
      : {}),
    evidence: Object.freeze({ ...record.data }),
  });
}

function readBusinessName(
  sourceKey: string,
  data: Readonly<Record<string, unknown>>,
  addressLine1: string | undefined,
): string | undefined {
  if (sourceKey === "texas.sales_tax_locations.austin") {
    const name = readString(data, "name");
    return name ? normalizeWhitespace(name) : undefined;
  }
  if (!addressLine1) return undefined;
  const prefix =
    sourceKey === "austin.sign_banner_permits"
      ? "Sign opportunity"
      : sourceKey === "austin.certificates_of_occupancy"
        ? "Occupancy opportunity"
        : "Commercial project";
  return `${prefix} at ${addressLine1}`;
}

function readAddress(
  data: Readonly<Record<string, unknown>>,
): string | undefined {
  const direct = readString(data, "addressLine1");
  if (direct) return normalizeWhitespace(direct);
  const combined = [
    readString(data, "addressNumber"),
    readString(data, "addressText"),
  ]
    .filter((value): value is string => Boolean(value))
    .join(" ");
  return combined ? normalizeWhitespace(combined) : undefined;
}

function readCoordinate(value: unknown): number | undefined {
  if (typeof value === "number") return value;
  if (typeof value !== "string" || value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function normalizePostalCode(value: string | undefined): string | undefined {
  if (!value) return undefined;
  return value.endsWith("-____") ? value.slice(0, 5) : value;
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
