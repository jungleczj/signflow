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
        "permit_in_date",
        "permit_status",
        "permit_work_type",
        "zip_code",
      ],
      orderField: "permit_in_date",
      tieBreakerFields: ["permit_id"],
      businessFieldMap: {
        permitNumber: "permit_number",
        inDate: "permit_in_date",
        status: "permit_status",
        workType: "permit_work_type",
        zip: "zip_code",
      },
      requiredBusinessFields: [
        "permitNumber",
        "inDate",
        "status",
        "workType",
        "zip",
      ],
      fieldValidators: {
        permitNumber: isNonBlankString,
        inDate: isIsoDateString,
        status: isNonBlankString,
        workType: isNonBlankString,
        zip: isUsZipString,
      },
      sourceRecordId: (raw) => directString(raw, "permit_id"),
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
