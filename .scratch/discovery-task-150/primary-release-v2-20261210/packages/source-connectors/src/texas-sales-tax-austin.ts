import type { ConnectorDependencies } from "./contract";
import {
  createSocrataConnector,
  isIsoDateString,
  isNonBlankString,
  isUsZipString,
} from "./socrata";

export function createTexasSalesTaxAustinConnector(
  dependencies: ConnectorDependencies,
) {
  return createSocrataConnector(
    {
      sourceKey: "texas.sales_tax_locations.austin",
      endpoint: "https://data.texas.gov/resource/3kx8-uryv.json",
      datasetPage: "https://data.texas.gov/d/3kx8-uryv",
      baseWhere:
        "loc_city='AUSTIN' AND tp_number is not null AND loc_number is not null",
      select: [
        "tp_number",
        "loc_number",
        "loc_name",
        "first_sale_date",
        "address_number",
        "address_text",
        "loc_city",
        "loc_state",
        "loc_zip",
        "naics",
      ],
      orderField: "first_sale_date",
      tieBreakerFields: ["tp_number", "loc_number"],
      businessFieldMap: {
        name: "loc_name",
        firstSaleDate: "first_sale_date",
        addressNumber: "address_number",
        addressText: "address_text",
        city: "loc_city",
        state: "loc_state",
        zip: "loc_zip",
        naics: "naics",
      },
      requiredBusinessFields: ["name", "firstSaleDate", "zip", "naics"],
      optionalBusinessFields: ["addressNumber", "addressText", "city", "state"],
      fieldValidators: {
        name: isNonBlankString,
        firstSaleDate: isIsoDateString,
        zip: isUsZipString,
        naics: (value) => typeof value === "string" && /^\d{2,6}$/.test(value),
        addressNumber: isNonBlankString,
        addressText: isNonBlankString,
        city: isNonBlankString,
        state: (value) => typeof value === "string" && /^[A-Z]{2}$/.test(value),
      },
      sourceRecordId: (raw) => {
        const taxpayer = directString(raw, "tp_number");
        const location = directString(raw, "loc_number");
        return taxpayer && location ? `${taxpayer}:${location}` : undefined;
      },
      recordQuery: (sourceRecordId) => {
        const separator = sourceRecordId.lastIndexOf(":");
        if (separator < 1 || separator === sourceRecordId.length - 1) {
          throw new Error("SOURCE_RECORD_ID_INVALID");
        }
        return {
          tp_number: sourceRecordId.slice(0, separator),
          loc_number: sourceRecordId.slice(separator + 1),
        };
      },
      cursorValue: (raw) =>
        observedString(raw, "firstSaleDate", "first_sale_date"),
      cursorTieBreakers: (raw) => {
        const fixtureId = directString(raw, "sourceRecordId");
        if (fixtureId) {
          const separator = fixtureId.lastIndexOf(":");
          return separator > 0
            ? [fixtureId.slice(0, separator), fixtureId.slice(separator + 1)]
            : undefined;
        }
        const taxpayer = directString(raw, "tp_number");
        const location = directString(raw, "loc_number");
        return taxpayer && location ? [taxpayer, location] : undefined;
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
