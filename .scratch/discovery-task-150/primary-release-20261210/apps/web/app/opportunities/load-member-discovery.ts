import type {
  OpportunityRecord,
  SourceHealthApiRow,
} from "../../src/lib/opportunities/read-model";

export type MemberDiscoveryResponse = Readonly<{
  state?: "READY" | "EMPTY" | "SOURCE_DISABLED" | "SOURCE_DEGRADED";
  organization?: Readonly<{ name: string; role: string }>;
  items?: readonly OpportunityRecord[];
  sourceHealth?: readonly SourceHealthApiRow[];
  scope?: string;
  snapshotAt?: string;
  traceId?: string;
  code?: string;
  resource?: string;
}>;

export async function loadMemberDiscovery(
  request: (url: string, init?: RequestInit) => Promise<Response>,
  signal: AbortSignal,
  options: {
    allowRefresh?: () => boolean;
    onRefreshing?: (value: boolean) => void;
    regionKey?: string;
  } = {},
) {
  async function read() {
    const response = await request(
      "/api/opportunities/discover" +
        (options.regionKey
          ? `?${new URLSearchParams({ region: options.regionKey })}`
          : ""),
      {
        cache: "no-store",
        credentials: "same-origin",
        signal,
      },
    );
    const body = (await response.json()) as MemberDiscoveryResponse;
    signal.throwIfAborted();
    return { response, body, refreshNotice: undefined };
  }
  const initial = await read();
  if (
    !initial.response.ok ||
    initial.body.scope !== "discovery" ||
    !Array.isArray(initial.body.items) ||
    initial.body.items.length > 0 ||
    initial.body.state === "SOURCE_DISABLED" ||
    (initial.body.sourceHealth?.length &&
      initial.body.sourceHealth.every(
        (source) => source.source_status !== "enabled",
      )) ||
    options.allowRefresh?.() === false
  )
    return initial;

  options.onRefreshing?.(true);
  let hasMoreSources = 0;
  try {
    const response = await request("/api/sources/sync?mode=recent", {
      method: "POST",
      credentials: "same-origin",
      signal,
    });
    const body = (await response.json()) as MemberDiscoveryResponse & {
      hasMoreSources?: number;
    };
    signal.throwIfAborted();
    if (response.status === 401 || response.status === 403)
      return { response, body, refreshNotice: null };
    if (!response.ok) throw new Error("SOURCE_SYNC_REQUEST_FAILED");
    hasMoreSources = body.hasMoreSources ?? 0;
  } catch {
    signal.throwIfAborted();
    return {
      ...initial,
      body: { ...initial.body, state: "SOURCE_DEGRADED" as const },
      refreshNotice:
        "Recent opportunities could not be refreshed. Retry with Refresh opportunities; previously collected evidence has been kept.",
    };
  } finally {
    options.onRefreshing?.(false);
  }
  // A successful write is not a successful readback. Let transport/parse errors
  // reach the page's error state instead of turning them into an empty success.
  const result = await read();
  return {
    ...result,
    refreshNotice: hasMoreSources
      ? "Recent records were checked, but some updates remain incomplete. Available results are shown; try refreshing later."
      : null,
  };
}
