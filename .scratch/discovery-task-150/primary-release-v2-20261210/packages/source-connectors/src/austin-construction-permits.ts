import type { ConnectorDependencies } from "./contract";
import {
  createSocrataConnector,
  isIsoDateString,
  isNonBlankString,
} from "./socrata";

export function createAustinConstructionPermitsConnector(
  dependencies: ConnectorDependencies,
) {
  return createSocrataConnector(
    {
      sourceKey: "austin.construction_permits.commercial",
      endpoint: "https://data.austintexas.gov/resource/3syk-w9eu.json",
      datasetPage: "https://data.austintexas.gov/d/3syk-w9eu",
      baseWhere: "project_id is not null AND permit_class_mapped='Commercial'",
      select: [
        "project_id",
        "masterpermitnum",
        "permittype",
        "permit_type_desc",
        "permit_number",
        "issue_date",
        "permit_class",
        "work_class",
        "permit_location",
        "description",
        "original_city",
        "original_state",
        "original_zip",
      ],
      orderField: "issue_date",
      tieBreakerFields: ["project_id"],
      businessFieldMap: {
        projectId: "project_id",
        masterPermitNumber: "masterpermitnum",
        permitTypeCode: "permittype",
        permitTypeDescription: "permit_type_desc",
        permitNumber: "permit_number",
        issueDate: "issue_date",
        permitClass: "permit_class",
        workClass: "work_class",
        addressLine1: "permit_location",
        description: "description",
        city: "original_city",
        state: "original_state",
        zip: "original_zip",
      },
      requiredBusinessFields: [
        "permitNumber",
        "issueDate",
        "permitClass",
        "workClass",
      ],
      optionalBusinessFields: [
        "projectId",
        "masterPermitNumber",
        "permitTypeCode",
        "permitTypeDescription",
        "addressLine1",
        "description",
        "city",
        "state",
        "zip",
      ],
      fieldValidators: {
        projectId: isNonBlankString,
        masterPermitNumber: isNonBlankString,
        permitTypeCode: isNonBlankString,
        permitTypeDescription: isNonBlankString,
        permitNumber: isNonBlankString,
        issueDate: isIsoDateString,
        permitClass: isNonBlankString,
        workClass: isNonBlankString,
        addressLine1: isNonBlankString,
        description: isNonBlankString,
        city: isNonBlankString,
        state: (value) => typeof value === "string" && /^[A-Z]{2}$/.test(value),
        zip: (value) =>
          typeof value === "string" && /^\d{5}(?:-\d{4}|-____)?$/.test(value),
      },
      sourceRecordId: (raw) => directString(raw, "project_id"),
      recordQuery: (sourceRecordId) => ({ project_id: sourceRecordId }),
      cursorValue: (raw) => observedString(raw, "issueDate", "issue_date"),
      cursorTieBreakers: (raw) => {
        const value =
          directString(raw, "sourceRecordId") ??
          directString(raw, "project_id");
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
