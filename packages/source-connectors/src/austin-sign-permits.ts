import type { ConnectorDependencies } from "./contract";
import {
  createSocrataConnector,
  isIsoDateString,
  isNonBlankString,
  isUsZipString,
} from "./socrata";

export function createAustinSignPermitsConnector(
  dependencies: ConnectorDependencies,
) {
  return createSocrataConnector(
    {
      sourceKey: "austin.sign_banner_permits",
      endpoint: "https://data.austintexas.gov/resource/8wgz-z8nv.json",
      datasetPage: "https://data.austintexas.gov/d/8wgz-z8nv",
      baseWhere: "permit_id is not null",
      select: [
        "permit_id",
        "permit_number",
        "permit_location_name",
        "permit_description",
        "permit_in_date",
        "permit_status",
        "permit_work_type",
        "city",
        "state",
        "zip_code",
        "latitude",
        "longitude",
      ],
      orderField: "permit_in_date",
      tieBreakerFields: ["permit_id"],
      businessFieldMap: {
        permitNumber: "permit_number",
        addressLine1: "permit_location_name",
        description: "permit_description",
        inDate: "permit_in_date",
        status: "permit_status",
        workType: "permit_work_type",
        city: "city",
        state: "state",
        zip: "zip_code",
        latitude: "latitude",
        longitude: "longitude",
      },
      requiredBusinessFields: [
        "permitNumber",
        "inDate",
        "status",
        "workType",
        "zip",
      ],
      optionalBusinessFields: [
        "addressLine1",
        "description",
        "city",
        "state",
        "latitude",
        "longitude",
      ],
      fieldValidators: {
        permitNumber: isNonBlankString,
        inDate: isIsoDateString,
        status: isNonBlankString,
        workType: isNonBlankString,
        zip: isUsZipString,
        addressLine1: isNonBlankString,
        description: isNonBlankString,
        city: isNonBlankString,
        state: (value) => typeof value === "string" && /^[A-Z]{2}$/.test(value),
        latitude: coordinateString(-90, 90),
        longitude: coordinateString(-180, 180),
      },
      sourceRecordId: (raw) => directString(raw, "permit_id"),
      recordQuery: (sourceRecordId) => ({ permit_id: sourceRecordId }),
      cursorValue: (raw) => observedString(raw, "inDate", "permit_in_date"),
      cursorTieBreakers: (raw) => {
        const value =
          directString(raw, "sourceRecordId") ?? directString(raw, "permit_id");
        return value ? [value] : undefined;
      },
    },
    dependencies,
  );
}

function coordinateString(minimum: number, maximum: number) {
  return (value: unknown) => {
    if (typeof value !== "string" || value.trim() === "") return false;
    const number = Number(value);
    return Number.isFinite(number) && number >= minimum && number <= maximum;
  };
}

function directString(
  raw: Record<string, unknown>,
  field: string,
): string | undefined {
  return typeof raw[field] === "string" ? raw[field] : undefined;
}

function observedString(
  raw: Record<string, unknown>,
  fixtureField: string,
  sourceField: string,
): string | undefined {
  const observed = raw.observed;
  const value =
    typeof observed === "object" &&
    observed !== null &&
    !Array.isArray(observed)
      ? (observed as Record<string, unknown>)[fixtureField]
      : raw[sourceField];
  return typeof value === "string" ? value : undefined;
}
