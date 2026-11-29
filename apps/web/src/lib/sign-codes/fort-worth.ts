import type { SignCodeSource } from "./catalog";

/**
 * Fort Worth municipal conditions reviewed 2026-11-27 from the city's sign
 * permit page, the current §6.408 codification and the linked fee schedule.
 * OBSERVED evidence: .scratch/mockup-editor/evaluation/
 * fort-worth-sign-code-candidate-2026-11-27.md
 *
 * These are conditional review references, not a published legal snapshot, a
 * permit decision or a fee quote. The application could not fetch the official
 * pages live (HTTP 403); the values come from the reviewed source inspection
 * and still require the site's zoning, sign classification and dimensions.
 */
const SOURCES: readonly SignCodeSource[] = [
  {
    title: "Fort Worth §6.408 — attached on-premise sign standards",
    url: "https://codelibrary.amlegal.com/codes/ftworth/latest/ftworth_tx/0-0-0-38831",
  },
  {
    title: "Fort Worth sign permit requirements",
    url: "https://www.fortworthtexas.gov/departments/development-services/permits/sign",
  },
  {
    title: "Fort Worth sign fee schedule",
    url: "https://www.fortworthtexas.gov/files/assets/public/v/2/development-services/documents/applications/sign-fee-schedule.pdf",
  },
];

/** Conditional municipal reference for a Fort Worth sign location. */
export function fortWorthSignConditions() {
  return {
    status: "MUNICIPAL_REFERENCE" as const,
    scope: "MUNICIPAL_CONDITIONAL" as const,
    reviewedAt: "2026-11-27",
    sources: SOURCES.map((source) => ({ ...source })),
    maxArea:
      "§6.408: 10% of facade (cap 500 sq ft) for attached signs in E–K districts; confirm zoning and exceptions.",
    permit:
      "City sign permit required: $33 application plus display-area, height and electrical components.",
    height:
      "Roof signs: max 4 ft above roof/parapet; no single numeric wall-sign height.",
    summary: {
      applicability:
        "Fort Worth attached signs · Confirm zone, classification & exceptions",
      maxArea: {
        value: "10% facade; cap 500 sq ft",
        condition:
          "E–K districts; >15 ft: 1.5 sq ft/ft; 1,340 sq ft tenant cap",
      },
      permit: {
        value: "$33 + area/height/electrical",
        condition: "Separate permit per sign; total needs dimensions & amps",
      },
      height: {
        value: "Roof: max 4 ft above roof",
        condition: "No single wall height; check frontage, 3 ft projection",
      },
    },
    guidance: [
      "§6.408 governs attached on-premise signs in commercial/industrial districts E–K, subject to exceptions. Confirm the site's zoning district and sign classification before applying any numeric limit.",
      "Facade sign area is capped at 10% (500 sq ft); structures above 15 ft instead use 1.5 sq ft per linear foot of facade, and a tenant's total attached signage is capped at 1,340 sq ft.",
      "Attached sign length is at most 75% of building or space frontage (whichever is less); projection is at most 3 ft; roof signs may extend at most 4 ft above the roof or parapet.",
      "The city fee schedule lists a $33 application fee plus display-area, height-above-grade and electrical-amperage components; a total cannot be quoted without the actual sign dimensions, height and load.",
    ],
    limitations: [
      "Conditional Fort Worth reference: confirm city jurisdiction, zoning district, sign classification and any approved sign program. This is neither a permit approval nor a fee quote.",
      "The online codification may lag official legislation; the application could not fetch these official pages live, so the values come from a reviewed 2026-11-27 source inspection.",
    ],
  };
}
