import type {
  OpportunityRecord,
  OpportunityScoreBucket,
} from "../../src/lib/opportunities/read-model";

export type ScoreBucket = Exclude<
  OpportunityScoreBucket,
  "ARCHIVE" | "UNSCORED"
>;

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
        return nullableNumber(left.distance) - nullableNumber(right.distance);
      }
      if (input.sort === "newest") {
        return Date.parse(right.signalDate) - Date.parse(left.signalDate);
      }
      return (
        nullableScore(right.score) - nullableScore(left.score) ||
        left.businessName.localeCompare(right.businessName)
      );
    });
}

function nullableScore(value: number | null): number {
  return value ?? -1;
}

function nullableNumber(value: number | null): number {
  return value ?? Number.POSITIVE_INFINITY;
}
