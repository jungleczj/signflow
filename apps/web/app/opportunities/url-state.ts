import type { ScoreBucket } from "./opportunity-data";

export type OpportunityUrlState = Readonly<{
  view: "map" | "list";
  query: string;
  bucket: ScoreBucket | "ALL";
  sort: "score-desc" | "newest" | "distance";
  selected?: string;
}>;

const validBuckets = new Set(["ALL", "HOT", "REVIEW", "NURTURE"]);
const validSorts = new Set(["score-desc", "newest", "distance"]);

export function readOpportunityUrlState(
  params: Pick<URLSearchParams, "get">,
): OpportunityUrlState {
  return {
    view: params.get("view") === "list" ? "list" : "map",
    query: params.get("q") ?? "",
    bucket: validBuckets.has(params.get("bucket") ?? "")
      ? (params.get("bucket") as OpportunityUrlState["bucket"])
      : "ALL",
    sort: validSorts.has(params.get("sort") ?? "")
      ? (params.get("sort") as OpportunityUrlState["sort"])
      : "score-desc",
    selected: params.get("selected") ?? undefined,
  };
}

export function opportunityUrl(state: OpportunityUrlState): string {
  const params = new URLSearchParams();
  params.set("view", state.view);
  if (state.query) params.set("q", state.query);
  if (state.bucket !== "ALL") params.set("bucket", state.bucket);
  params.set("sort", state.sort);
  if (state.selected) params.set("selected", state.selected);
  return `/opportunities?${params.toString()}`;
}
