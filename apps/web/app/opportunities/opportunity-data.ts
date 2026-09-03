export type ScoreBucket = "HOT" | "REVIEW" | "NURTURE";

export type OpportunityRecord = Readonly<{
  id: string;
  businessName: string;
  address: string;
  signal: string;
  signalDate: string;
  distance: string;
  score: number;
  bucket: ScoreBucket;
  sourceCount: number;
  assignee: string | null;
  coordinates: Readonly<{ x: number; y: number }>;
  evidence: readonly Readonly<{
    source: string;
    recordId: string;
    observedAt: string;
    url: string;
    rawHash: string;
    license: string;
  }>[];
}>;

export const opportunities: readonly OpportunityRecord[] = Object.freeze([
  {
    id: "opp-ritual",
    businessName: "Ritual Coffee",
    address: "1700 S Lamar Blvd, Austin, TX",
    signal: "Tenant improvement",
    signalDate: "Yesterday",
    distance: "2.4 mi",
    score: 88,
    bucket: "HOT",
    sourceCount: 2,
    assignee: "Maya Chen",
    coordinates: { x: 61, y: 43 },
    evidence: [
      {
        source: "Austin construction permits",
        recordId: "2026-11482-CI",
        observedAt: "Sep 2, 2026 · 8:16 AM CDT",
        url: "https://data.austintexas.gov/",
        rawHash: "sha256:91e9…76ad",
        license: "Public domain",
      },
      {
        source: "Austin certificates of occupancy",
        recordId: "CO-2026-8821",
        observedAt: "Sep 2, 2026 · 8:17 AM CDT",
        url: "https://data.austintexas.gov/",
        rawHash: "sha256:531c…10bf",
        license: "Public domain",
      },
    ],
  },
  {
    id: "opp-aster",
    businessName: "Aster Skin",
    address: "1209 E 6th St, Austin, TX",
    signal: "Future opening",
    signalDate: "3 days ago",
    distance: "4.1 mi",
    score: 76,
    bucket: "HOT",
    sourceCount: 2,
    assignee: null,
    coordinates: { x: 72, y: 31 },
    evidence: [
      {
        source: "Texas sales tax permits",
        recordId: "TX-884119",
        observedAt: "Aug 31, 2026 · 2:04 PM CDT",
        url: "https://data.texas.gov/",
        rawHash: "sha256:8bc1…0a61",
        license: "Open data",
      },
    ],
  },
  {
    id: "opp-nori",
    businessName: "Nori Veterinary",
    address: "4601 Airport Blvd, Austin, TX",
    signal: "Sign variance",
    signalDate: "Today",
    distance: "7.8 mi",
    score: 64,
    bucket: "REVIEW",
    sourceCount: 1,
    assignee: "Alex Rivera",
    coordinates: { x: 43, y: 65 },
    evidence: [
      {
        source: "Austin sign permits",
        recordId: "SGN-2026-04177",
        observedAt: "Sep 3, 2026 · 7:42 AM CDT",
        url: "https://data.austintexas.gov/",
        rawHash: "sha256:fa71…c991",
        license: "Public domain",
      },
    ],
  },
  {
    id: "opp-palma",
    businessName: "Palma Market",
    address: "2802 Guadalupe St, Austin, TX",
    signal: "New business registration",
    signalDate: "5 days ago",
    distance: "3.2 mi",
    score: 52,
    bucket: "NURTURE",
    sourceCount: 1,
    assignee: null,
    coordinates: { x: 34, y: 28 },
    evidence: [],
  },
]);

export function filterAndSortOpportunities(
  records: readonly OpportunityRecord[],
  input: Readonly<{
    query: string;
    bucket: ScoreBucket | "ALL";
    sort: "score-desc" | "newest" | "distance";
  }>,
): readonly OpportunityRecord[] {
  const query = input.query.trim().toLocaleLowerCase("en-US");
  return [...records]
    .filter(
      (record) =>
        (input.bucket === "ALL" || record.bucket === input.bucket) &&
        (!query ||
          `${record.businessName} ${record.address} ${record.signal}`
            .toLocaleLowerCase("en-US")
            .includes(query)),
    )
    .sort((left, right) => {
      if (input.sort === "distance") {
        return (
          Number.parseFloat(left.distance) - Number.parseFloat(right.distance)
        );
      }
      if (input.sort === "newest") {
        return left.signalDate.localeCompare(right.signalDate);
      }
      return (
        right.score - left.score ||
        left.businessName.localeCompare(right.businessName)
      );
    });
}
