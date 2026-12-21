/**
 * Reviewed municipal official-source registry, keyed by jurisdiction.
 *
 * OUR DESIGN: this is the single source of truth for city-level links used by
 * discovery and verification. Statewide outdoor-advertising pages in catalog.ts
 * are context only and never substitute for a city sign ordinance.
 *
 * AUTHORIZED_CODE_HOST entries are commercial codifiers/legislative record
 * hosts that publish the named city's materials; they are not government
 * domains and must be checked with expectedMarkers before being relied on.
 */
export type MunicipalSourceRole = "CODE" | "PERMIT" | "FEE" | "CHECKLIST";
export type MunicipalSourceHostClass = "GOV" | "AUTHORIZED_CODE_HOST";

export type MunicipalSource = Readonly<{
  title: string;
  url: string;
  role: MunicipalSourceRole;
  hostClass: MunicipalSourceHostClass;
  expectedHost: string;
  /** Case-insensitive substrings expected in readable HTML; empty for PDFs. */
  expectedMarkers: readonly string[];
  reviewedAt: string;
  /** Whether the discovery worker may fetch this URL for candidate extraction. */
  checkForDiscovery: boolean;
}>;

export type MunicipalSourceRegistryEntry = Readonly<{
  jurisdictionKey: string;
  city: string;
  stateCode: string;
  sources: readonly MunicipalSource[];
  notes: string;
}>;

const FONTANA_SOURCES: readonly MunicipalSource[] = [
  {
    title: "Fontana §30-743 / §30-746 — Ordinance 1974 sign standards",
    url: "https://fontana.legistar.com/LegislationDetail.aspx?GUID=657B18C5-3186-4163-992B-C5DBF22FCA61&ID=7642599&Options=&Search=",
    role: "CODE",
    hostClass: "AUTHORIZED_CODE_HOST",
    expectedHost: "fontana.legistar.com",
    expectedMarkers: ["Fontana", "1974"],
    reviewedAt: "2026-11-22",
    checkForDiscovery: true,
  },
  {
    title: "Fontana current code — Ordinance 1974 codification record",
    url: "https://library.municode.com/ca/fontana/codes/zoning_and_development_code?nodeId=ZODECOTA",
    role: "CODE",
    hostClass: "AUTHORIZED_CODE_HOST",
    expectedHost: "library.municode.com",
    expectedMarkers: ["Fontana", "Zoning and Development Code"],
    reviewedAt: "2026-11-22",
    checkForDiscovery: true,
  },
  {
    title: "Fontana Design Review Sign Checklist",
    url: "https://www.fontanaca.gov/DocumentCenter/View/8255/Checklist-for-Signs",
    role: "CHECKLIST",
    hostClass: "GOV",
    expectedHost: "www.fontanaca.gov",
    expectedMarkers: ["Fontana", "Sign"],
    reviewedAt: "2026-11-22",
    checkForDiscovery: true,
  },
  {
    title: "Fontana January 2026 fees — sign items 1496–1500, 1514–1518",
    url: "https://www.fontanaca.gov/DocumentCenter/View/48598",
    role: "FEE",
    hostClass: "GOV",
    expectedHost: "www.fontanaca.gov",
    expectedMarkers: [],
    reviewedAt: "2026-11-22",
    checkForDiscovery: true,
  },
];

const FORT_WORTH_SOURCES: readonly MunicipalSource[] = [
  {
    title: "Fort Worth §6.408 — attached on-premise sign standards",
    url: "https://codelibrary.amlegal.com/codes/ftworth/latest/ftworth_tx/0-0-0-38831",
    role: "CODE",
    hostClass: "AUTHORIZED_CODE_HOST",
    expectedHost: "codelibrary.amlegal.com",
    expectedMarkers: ["Fort Worth", "6.408"],
    reviewedAt: "2026-11-27",
    checkForDiscovery: true,
  },
  {
    title: "Fort Worth sign permit requirements",
    url: "https://www.fortworthtexas.gov/departments/development-services/permits/sign",
    role: "PERMIT",
    hostClass: "GOV",
    expectedHost: "www.fortworthtexas.gov",
    expectedMarkers: ["Fort Worth", "Sign Permit"],
    reviewedAt: "2026-11-27",
    checkForDiscovery: true,
  },
  {
    title: "Fort Worth sign fee schedule",
    url: "https://www.fortworthtexas.gov/files/assets/public/v/2/development-services/documents/applications/sign-fee-schedule.pdf",
    role: "FEE",
    hostClass: "GOV",
    expectedHost: "www.fortworthtexas.gov",
    expectedMarkers: [],
    reviewedAt: "2026-11-27",
    checkForDiscovery: false,
  },
];

const SANDY_SOURCES: readonly MunicipalSource[] = [
  {
    title: "Sandy City Code ch. 21-26 — Signage and Outdoor Advertising",
    url: "https://library.municode.com/ut/sandy/codes/city_code?nodeId=COOR_TIT21LADECO_CH21-26SIOUAD",
    role: "CODE",
    hostClass: "AUTHORIZED_CODE_HOST",
    expectedHost: "library.municode.com",
    expectedMarkers: ["21-26-7", "Interstate 15"],
    reviewedAt: "2026-11-30",
    checkForDiscovery: false,
  },
  {
    title: "Sandy City sign permit requirements",
    url: "https://sandy.utah.gov/signs",
    role: "PERMIT",
    hostClass: "GOV",
    expectedHost: "sandy.utah.gov",
    expectedMarkers: [],
    reviewedAt: "2026-11-30",
    checkForDiscovery: true,
  },
];

export const MUNICIPAL_SOURCE_REGISTRY: readonly MunicipalSourceRegistryEntry[] =
  [
    {
      jurisdictionKey: "US:CA:FONTANA:GENERAL",
      city: "Fontana",
      stateCode: "CA",
      sources: FONTANA_SOURCES,
      notes: "Reviewed 2026-11-22 conditional wall-sign references; not a permit decision.",
    },
    {
      jurisdictionKey: "US:CA:FONTANA:COMMERCIAL_WALL",
      city: "Fontana",
      stateCode: "CA",
      sources: FONTANA_SOURCES,
      notes: "Same reviewed city sources, narrowed to a commercial wall-sign candidate.",
    },
    {
      jurisdictionKey: "US:TX:CITY:FORT_WORTH:GENERAL",
      city: "Fort Worth",
      stateCode: "TX",
      sources: FORT_WORTH_SOURCES,
      notes: "Reviewed 2026-11-27 conditional references; live app fetch returned 403.",
    },
    {
      jurisdictionKey: "US:UT:CITY:SANDY:GENERAL",
      city: "Sandy",
      stateCode: "UT",
      sources: SANDY_SOURCES,
      notes: "Reviewed 2026-11-30 conditional I-15 pylon references; Municode fetch returned 403 and the city page is client-rendered.",
    },
    {
      jurisdictionKey: "US:UT:CITY:SANDY:FREEWAY_PYLON",
      city: "Sandy",
      stateCode: "UT",
      sources: SANDY_SOURCES,
      notes: "Same reviewed Sandy sources, narrowed to a qualifying freeway pylon sign.",
    },
  ];

export function municipalSourcesFor(
  jurisdictionKey: string,
): readonly MunicipalSource[] {
  return (
    MUNICIPAL_SOURCE_REGISTRY.find(
      (entry) => entry.jurisdictionKey === jurisdictionKey,
    )?.sources ?? []
  );
}

export function municipalCheckUrlsFor(
  jurisdictionKey: string,
): readonly string[] {
  return municipalSourcesFor(jurisdictionKey)
    .filter((source) => source.checkForDiscovery)
    .map((source) => source.url);
}
