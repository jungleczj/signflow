import type { SignCodeSource } from "./catalog";

/**
 * Fontana municipal conditions reviewed 2026-11-22.
 * OBSERVED: city's January 2026 fee schedule and current Planning checklist.
 * Official Ordinance 1974 Exhibit A contains §§30-743/746; the current official
 * comparative table records its 2025-09-09 codification. The exhibit was readable
 * in official indexed excerpts; direct retrieval returned 410, and the current
 * Municode section returned no readable body. These are conditional references,
 * not a complete current-code audit or an address/zoning approval.
 */
const SOURCES: readonly SignCodeSource[] = [
  {
    title: "Fontana §30-743 / §30-746 — Ordinance 1974 sign standards",
    url: "https://fontana.legistar.com/LegislationDetail.aspx?GUID=657B18C5-3186-4163-992B-C5DBF22FCA61&ID=7642599&Options=&Search=",
  },
  {
    title: "Fontana current code — Ordinance 1974 codification record",
    url: "https://library.municode.com/ca/fontana/codes/zoning_and_development_code?nodeId=ZODECOTA",
  },
  {
    title: "Fontana Design Review Sign Checklist",
    url: "https://www.fontanaca.gov/DocumentCenter/View/8255/Checklist-for-Signs",
  },
  {
    title: "Fontana January 2026 fees — sign items 1496–1500, 1514–1518",
    url: "https://www.fontanaca.gov/DocumentCenter/View/48598",
  },
];

export function isFontanaWallSignCandidate(
  signType: string | null | undefined,
): boolean {
  const type = signType
    ?.toLowerCase()
    .replace(/\(beta\)/g, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return [
    "wall sign",
    "wall signs",
    "channel letters",
    "channel letter",
    "channel shape",
    "dimensional letters",
    "single letter",
    "singleletter",
    "cabinet/lightbox sign",
  ].includes(type ?? "");
}

/** Type names suggest a possible wall installation; they never establish zoning. */
export function fontanaSignConditions(signType?: string | null) {
  const wall = isFontanaWallSignCandidate(signType);
  return {
    status: "MUNICIPAL_REFERENCE" as const,
    scope: "MUNICIPAL_CONDITIONAL" as const,
    reviewedAt: "2026-11-22",
    sources: SOURCES.map((source) => ({ ...source })),
    maxArea: wall
      ? "If a commercial wall sign: 1 sq ft per linear ft of business frontage; 100/150 sq ft caps by frontage."
      : "Limits vary by zoning and sign type — Fontana Tables 30-742–745.",
    height: wall
      ? "Wall signs must not extend above the eave line; letter-height conditions also apply."
      : "Height varies by sign type and zoning — Fontana Tables 30-742–745.",
    permit: wall
      ? "City sign review; $105 wall permit + $71 issuance; other fees extra."
      : "City sign review; permit and plan-check fees depend on sign type.",
    summary: wall
      ? {
          applicability: "Commercial wall signs · Confirm zone / sign program",
          maxArea: {
            value: "1 sq ft / frontage ft",
            condition: "<100 ft: cap 100 sq ft · ≥100 ft: cap 150 sq ft",
          },
          permit: {
            value: "$105 + $71",
            condition: "Wall permit + issuance · Extra fees apply",
          },
          height: {
            value: "At/below eave line",
            condition: "Letter-height rules apply",
          },
        }
      : {
          applicability:
            "Fontana permanent signs · Confirm zone / sign program",
          maxArea: { value: "By sign type", condition: "Tables 30-742–745" },
          permit: {
            value: "City sign review",
            condition: "Fees depend on sign type",
          },
          height: { value: "By sign type", condition: "Tables 30-742–745" },
        },
    guidance: wall
      ? [
          "For nonresidential C-1/C-2/RMU/FBC wall signs, frontage below 100 ft has a 100 sq ft cap; frontage of 100 ft or more has a combined primary/secondary cap of 150 sq ft. Downtown and approved sign programs can differ.",
          "Multi-tenant commercial frontage below 50 ft: letters are limited to the greater of 24 inches or 70% of adjacent surface height. Wall projection is limited to 12 inches (§30-746(f)).",
          "The 2026 fee schedule separately lists a $195 wall-sign plan check and $71 plan-check issuance item; planning, electrical and other applicable charges are not included in the permit items above.",
        ]
      : [
          "Fontana permanent-sign standards distinguish residential, commercial/mixed-use, industrial and public uses; select the actual zoning and sign classification before applying a numeric limit.",
          "The city sign checklist requires the site, building elevations, sign dimensions, materials and illumination; the applicable ordinance or approved sign program governs review.",
        ],
    limitations: [
      "Conditional city reference: confirm city jurisdiction, zoning, frontage and any approved sign program; this is not a permit approval or a total fee quote.",
    ],
  };
}
