import { filterDiscoveryOpportunities } from "../../src/lib/opportunities/discovery-query";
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
    signalType?: "SIGN_PERMIT" | "TENANT_IMPROVEMENT";
    days?: 7 | 14 | 30;
    asOf?: string;
    bucket: ScoreBucket | "ALL";
    sort: "score-desc" | "newest" | "distance";
  }>,
): readonly OpportunityRecord[] {
  return filterDiscoveryOpportunities(records, input);
}
