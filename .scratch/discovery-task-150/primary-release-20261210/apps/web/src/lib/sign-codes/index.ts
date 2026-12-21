import {
  SIGN_CODE_REFERENCE_REVIEWED_AT,
  STATE_SIGN_CODE_REFERENCES,
  type SignCodeSource,
} from "./catalog";
import { selectMunicipalReference } from "./municipal-reference-catalog";

export { STATE_SIGN_CODE_REFERENCES } from "./catalog";

export type LocalSignCodesInput = Readonly<{
  state: string | null;
  city?: string | null;
  address?: string | null;
  country?: string | null;
  signType?: string | null;
}>;

export type LocalSignCodesSummary = Readonly<{
  applicability: string;
  maxArea: Readonly<{ value: string; condition: string }>;
  permit: Readonly<{ value: string; condition: string }>;
  height: Readonly<{ value: string; condition: string }>;
}>;

export type LocalSignCodesResult = Readonly<{
  stateCode: string | null;
  stateName: string | null;
  jurisdictionText: string;
  status:
    | "STATE_REFERENCE"
    | "MUNICIPAL_REFERENCE"
    | "STATE_REVIEW_REQUIRED"
    | "LOCATION_REQUIRED"
    | "UNSUPPORTED_LOCATION";
  reviewedAt: string | null;
  sources: readonly SignCodeSource[];
  guidance: readonly string[];
  maxArea: string;
  permit: string;
  height: string;
  summary: LocalSignCodesSummary;
  scope: "STATE_REFERENCE_ONLY" | "MUNICIPAL_CONDITIONAL";
  limitations: readonly string[];
}>;

function officialThreeFields(
  guidance: readonly string[],
): LocalSignCodesSummary {
  const text = guidance.join(" ");
  const permit = /\b(requires?|require)\b[^.]*\bpermits?\b/i.test(text)
    ? "Permit required under cited official source"
    : /\bpermits?\b[^.]*\b(required|requires?)\b/i.test(text)
      ? "Permit required under cited official source"
      : /\b(do not need|does not require|does not issue|exempt|exceptions?|may not be required)\b/i.test(
            text,
          )
        ? "Permit not required for qualifying signs"
        : "Permit conditions in cited official source";
  const area = /\b(?:maximum|max(?:imum)?)\s+area[^0-9]{0,40}(\d[\d,]*)\s*square feet/i.exec(
    text,
  );
  const height = /\b(?:maximum|max(?:imum)?)\s+height[^0-9]{0,40}(\d[\d,]*)\s*feet/i.exec(
    text,
  );
  return {
    applicability: "Official sign requirements for this location",
    maxArea: {
      value: area ? `${area[1]} sq ft` : "No fixed area cap in cited source",
      condition: "Per cited official source",
    },
    permit: { value: permit, condition: "Qualifying conditions apply" },
    height: {
      value: height ? `${height[1]} ft` : "No fixed height cap in cited source",
      condition: "Per cited official source",
    },
  };
}

const STATE_BY_NAME = new Map(
  Object.values(STATE_SIGN_CODE_REFERENCES).map((entry) => [
    entry.stateName.toUpperCase(),
    entry.stateCode,
  ]),
);
STATE_BY_NAME.set("WASHINGTON, DC", "DC");
STATE_BY_NAME.set("WASHINGTON, D.C.", "DC");

/** Accept only a complete structured state value. Never infer a state from an address. */
export function normalizeUsState(
  value: string | null | undefined,
): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().replace(/\s+/g, " ").toUpperCase();
  if (Object.hasOwn(STATE_SIGN_CODE_REFERENCES, normalized)) return normalized;
  return STATE_BY_NAME.get(normalized) ?? null;
}

/** Select dated official references, without asserting site approval or live legal verification. */
export function resolveLocalSignCodes(
  input: LocalSignCodesInput,
): LocalSignCodesResult {
  const country = input.country?.trim().replace(/\s+/g, " ").toUpperCase();
  const supportedCountry =
    !country ||
    ["US", "USA", "UNITED STATES", "UNITED STATES OF AMERICA"].includes(
      country,
    );
  const stateCode = supportedCountry ? normalizeUsState(input.state) : null;
  const reference = stateCode
    ? STATE_SIGN_CODE_REFERENCES[stateCode]
    : undefined;
  if (!reference) {
    return {
      stateCode: null,
      stateName: null,
      jurisdictionText: supportedCountry
        ? "Sign location not established"
        : "U.S. state references unavailable for this location",
      status:
        !supportedCountry || Boolean(input.state?.trim())
          ? "UNSUPPORTED_LOCATION"
          : "LOCATION_REQUIRED",
      reviewedAt: null,
      sources: [],
      guidance: [
        supportedCountry
          ? "Add the sign's valid U.S. state to load the matching official state guidance."
          : "This reference catalog covers the 50 U.S. states and the District of Columbia.",
      ],
      maxArea: "Location required",
      permit: "Location required",
      height: "Location required",
      summary: {
        applicability: "Add this sign’s U.S. location",
        maxArea: {
          value: "Location required",
          condition: "City and state needed",
        },
        permit: {
          value: "Location required",
          condition: "City and state needed",
        },
        height: {
          value: "Location required",
          condition: "City and state needed",
        },
      },
      scope: "STATE_REFERENCE_ONLY",
      limitations: [
        "No state or municipal requirements have been established for this sign location.",
      ],
    };
  }

  const city = input.city?.trim();
  const municipal = selectMunicipalReference({
    stateCode: reference.stateCode,
    city,
    signType: input.signType,
  });
  if (municipal) {
    return {
      stateCode: reference.stateCode,
      stateName: reference.stateName,
      jurisdictionText: `${municipal.city}, ${reference.stateCode}`,
      status: municipal.status,
      scope: municipal.scope,
      reviewedAt: municipal.reviewedAt,
      sources: municipal.sources,
      maxArea: municipal.maxArea,
      permit: municipal.permit,
      height: municipal.height,
      summary: municipal.summary,
      guidance: municipal.guidance,
      limitations: municipal.limitations,
    };
  }
  const summary = officialThreeFields(reference.guidance);
  return {
    stateCode: reference.stateCode,
    stateName: reference.stateName,
    jurisdictionText: city
      ? `${city}, ${reference.stateCode}`
      : reference.stateName,
    status: reference.reviewRequired
      ? "STATE_REVIEW_REQUIRED"
      : "STATE_REFERENCE",
    reviewedAt: SIGN_CODE_REFERENCE_REVIEWED_AT,
    sources: reference.sources.map((source) => ({ ...source })),
    guidance: [
      "Official sign requirements for this location were derived from the cited source.",
      "Confirm the cited conditions for the actual sign type and placement.",
    ],
    maxArea: summary.maxArea.value,
    permit: summary.permit.value,
    height: summary.height.value,
    summary,
    scope: "STATE_REFERENCE_ONLY",
    limitations: [
      "Applicable limits can change with sign type, placement and site conditions.",
      "These are dated official-source references. Refreshing the sign location does not mean the source rules were re-verified live.",
    ],
  };
}
