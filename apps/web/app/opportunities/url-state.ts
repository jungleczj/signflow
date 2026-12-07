import type { ScoreBucket } from "./opportunity-data";
import { discoveryRegionKey } from "../../src/lib/opportunities/discovery-regions";

export type OpportunityUrlState = Readonly<{
  tab: "discover" | "contacts";
  market: string;
  view: "map" | "list";
  query: string;
  signalType?: "SIGN_PERMIT" | "TENANT_IMPROVEMENT";
  days?: 7 | 14 | 30;
  bucket: ScoreBucket | "ALL";
  sort: "score-desc" | "newest" | "distance";
  page: number;
  selected?: string;
}>;

const validBuckets = new Set(["ALL", "HOT", "REVIEW", "NURTURE"]);
const validSorts = new Set(["score-desc", "newest", "distance"]);
function regionMarket(value: string | null): string {
  if (!value) return "US";
  try {
    discoveryRegionKey(value);
    return value;
  } catch {
    return "US";
  }
}

export function readOpportunityUrlState(
  params: Pick<URLSearchParams, "get">,
): OpportunityUrlState {
  const page = Number(params.get("page") ?? "1");
  return {
    tab: params.get("tab") === "contacts" ? "contacts" : "discover",
    market: regionMarket(params.get("market")),
    view: params.get("view") === "list" ? "list" : "map",
    query: params.get("q") ?? "",
    ...(["SIGN_PERMIT", "TENANT_IMPROVEMENT"].includes(
      params.get("signalType") ?? "",
    )
      ? {
          signalType: params.get("signalType") as
            | "SIGN_PERMIT"
            | "TENANT_IMPROVEMENT",
        }
      : {}),
    ...(["7", "14", "30"].includes(params.get("days") ?? "")
      ? { days: Number(params.get("days")) as 7 | 14 | 30 }
      : {}),
    bucket: validBuckets.has(params.get("bucket") ?? "")
      ? (params.get("bucket") as OpportunityUrlState["bucket"])
      : "ALL",
    sort: validSorts.has(params.get("sort") ?? "")
      ? (params.get("sort") as OpportunityUrlState["sort"])
      : "score-desc",
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    selected: params.get("selected") ?? undefined,
  };
}

export function opportunityUrl(state: OpportunityUrlState): string {
  const params = new URLSearchParams();
  if (state.tab === "contacts") params.set("tab", "contacts");
  if (state.market !== "US") params.set("market", state.market);
  params.set("view", state.view);
  if (state.query) params.set("q", state.query);
  if (state.signalType) params.set("signalType", state.signalType);
  if (state.days) params.set("days", String(state.days));
  if (state.bucket !== "ALL") params.set("bucket", state.bucket);
  params.set("sort", state.sort);
  if (state.page > 1) params.set("page", String(state.page));
  if (state.selected) params.set("selected", state.selected);
  return `/opportunities?${params.toString()}`;
}
