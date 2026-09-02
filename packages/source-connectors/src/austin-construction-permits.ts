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
        "permit_number",
        "issue_date",
        "permit_class",
        "work_class",
      ],
      orderField: "issue_date",
      tieBreakerFields: ["project_id"],
      businessFieldMap: {
        permitNumber: "permit_number",
        issueDate: "issue_date",
        permitClass: "permit_class",
        workClass: "work_class",
      },
      requiredBusinessFields: [
        "permitNumber",
        "issueDate",
        "permitClass",
        "workClass",
      ],
      fieldValidators: {
        permitNumber: isNonBlankString,
        issueDate: isIsoDateString,
        permitClass: isNonBlankString,
        workClass: isNonBlankString,
      },
      sourceRecordId: (raw) => directString(raw, "project_id"),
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
