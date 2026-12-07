import type { OpportunityRecord } from "./read-model";

export type DiscoveryQueryInput = Readonly<{
  query: string;
  signalType?: "SIGN_PERMIT" | "TENANT_IMPROVEMENT";
  days?: 7 | 14 | 30;
  asOf?: string;
  bucket: "ALL" | "HOT" | "REVIEW" | "NURTURE";
  sort: "score-desc" | "newest" | "distance";
}>;

export function readDiscoveryQuery(
  params: URLSearchParams,
): DiscoveryQueryInput {
  const query = (params.get("q") ?? "").trim();
  const bucket = params.get("bucket") ?? "ALL";
  const sort = params.get("sort") ?? "score-desc";
  if (query.length > 200) throw new Error("DISCOVERY_QUERY_TOO_LONG");
  if (
    bucket !== "ALL" &&
    bucket !== "HOT" &&
    bucket !== "REVIEW" &&
    bucket !== "NURTURE"
  ) {
    throw new Error("DISCOVERY_BUCKET_INVALID");
  }
  if (sort !== "score-desc" && sort !== "newest" && sort !== "distance") {
    throw new Error("DISCOVERY_SORT_INVALID");
  }
  return { query, bucket, sort };
}

export function filterDiscoveryOpportunities(
  records: readonly OpportunityRecord[],
  input: DiscoveryQueryInput,
): OpportunityRecord[] {
  const query = input.query.trim().toLowerCase();
  return records
    .filter(
      (record) =>
        (input.bucket === "ALL" || record.bucket === input.bucket) &&
        (!input.signalType ||
          record.signal ===
            (input.signalType === "SIGN_PERMIT"
              ? "Sign permit"
              : "Tenant improvement")) &&
        (!input.days ||
          !input.asOf ||
          (Date.parse(record.signalDate) >=
            Date.parse(input.asOf) - input.days * 86400000 &&
            Date.parse(record.signalDate) <= Date.parse(input.asOf))) &&
        (!query ||
          [record.businessName, record.address, record.signal].some((value) =>
            value.toLowerCase().includes(query),
          )),
    )
    .sort((left, right) => {
      let comparison: number;
      if (input.sort === "distance") {
        comparison = compareNullableNumber(
          finiteNumber(left.distance),
          finiteNumber(right.distance),
          1,
        );
      } else if (input.sort === "newest") {
        comparison = compareNullableNumber(
          finiteNumber(Date.parse(left.signalDate)),
          finiteNumber(Date.parse(right.signalDate)),
          -1,
        );
      } else {
        comparison =
          compareNullableNumber(
            finiteNumber(left.score),
            finiteNumber(right.score),
            -1,
          ) ||
          compareNullableNumber(
            finiteNumber(Date.parse(left.signalDate)),
            finiteNumber(Date.parse(right.signalDate)),
            -1,
          );
      }
      return comparison || compareId(left.id, right.id);
    });
}

function finiteNumber(value: number | null): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function compareNullableNumber(
  left: number | null,
  right: number | null,
  direction: 1 | -1,
): number {
  if (left === null) return right === null ? 0 : 1;
  if (right === null) return -1;
  return (left - right) * direction;
}

function compareId(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}
