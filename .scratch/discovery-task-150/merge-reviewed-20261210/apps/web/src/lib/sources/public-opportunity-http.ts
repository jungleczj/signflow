import type { PublicOpportunityBatch } from "./public-opportunity-service";
import { collectPublicOpportunityCatalog } from "./public-opportunity-catalog";
import {
  filterDiscoveryOpportunities,
  readDiscoveryQuery,
  type DiscoveryQueryInput,
} from "../opportunities/discovery-query";

export type PublicOpportunityHttpDependencies = Readonly<{
  load: (command: {
    cursor: string | null;
    limit: number;
    traceId: string;
    signal: AbortSignal;
    snapshotAt: string;
    completeCandidates?: boolean;
  }) => Promise<PublicOpportunityBatch>;
  now?: () => Date;
  traceId?: () => string;
}>;

const PUBLIC_CANDIDATE_LIMIT = 500;

type PublicResultCursor = Readonly<{
  version: 1;
  snapshotAt: string;
  offset: number;
  queryKey?: string;
}>;

const DEFAULT_QUERY_KEY = canonicalDiscoveryQuery({
  query: "",
  bucket: "ALL",
  sort: "score-desc",
});

export async function handlePublicOpportunityList(
  request: Request,
  dependencies: PublicOpportunityHttpDependencies,
): Promise<Response> {
  const traceId = dependencies.traceId?.() ?? crypto.randomUUID();
  const headers = {
    "cache-control": "public, s-maxage=60, stale-while-revalidate=300",
    "x-trace-id": traceId,
  };
  try {
    const url = new URL(request.url);
    const catalogScope = url.searchParams.get("scope") === "catalog";
    if (url.searchParams.has("scope") && !catalogScope)
      throw new Error("DISCOVERY_SCOPE_INVALID");
    if (catalogScope && url.searchParams.has("cursor"))
      throw new Error("PUBLIC_OPPORTUNITY_CURSOR_INVALID");
    const limit = readPageSize(url.searchParams.get("limit"));
    const query = readDiscoveryQuery(url.searchParams);
    const queryKey = canonicalDiscoveryQuery(
      query,
      url.searchParams.get("region"),
    );
    const cursor = readResultCursor(url.searchParams.get("cursor"));
    if (cursor && (cursor.queryKey ?? DEFAULT_QUERY_KEY) !== queryKey) {
      throw new Error("PUBLIC_OPPORTUNITY_CURSOR_INVALID");
    }
    const snapshotAt =
      cursor?.snapshotAt ??
      (dependencies.now ?? (() => new Date()))().toISOString();
    const result = await collectPublicOpportunityCatalog((rawCursor) =>
      dependencies.load({
        cursor: rawCursor,
        limit: PUBLIC_CANDIDATE_LIMIT,
        traceId,
        signal: request.signal,
        snapshotAt,
        completeCandidates: true,
      }),
    );
    const matches = filterDiscoveryOpportunities(result.items, query);
    if (catalogScope && matches.length > 1000)
      return Response.json(
        { code: "DISCOVERY_CATALOG_LIMIT_EXCEEDED", traceId },
        { status: 422, headers },
      );
    const offset = cursor?.offset ?? 0;
    if (offset > matches.length) {
      throw new Error("PUBLIC_OPPORTUNITY_CURSOR_INVALID");
    }
    const items = catalogScope
      ? matches
      : matches.slice(offset, offset + limit);
    const nextOffset = offset + items.length;
    const nextCursor =
      nextOffset < matches.length
        ? encodeResultCursor({
            version: 1,
            snapshotAt,
            offset: nextOffset,
            queryKey,
          })
        : null;
    return Response.json(
      {
        ...result,
        ...(catalogScope ? { scope: "catalog" } : {}),
        items,
        totalCount: matches.length,
        snapshotAt,
        nextCursor,
        traceId,
      },
      { status: 200, headers },
    );
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (
      code === "PUBLIC_OPPORTUNITY_CURSOR_INVALID" ||
      code === "PUBLIC_OPPORTUNITY_LIMIT_INVALID" ||
      code === "DISCOVERY_QUERY_TOO_LONG" ||
      code === "DISCOVERY_BUCKET_INVALID" ||
      code === "DISCOVERY_SORT_INVALID" ||
      code === "DISCOVERY_SCOPE_INVALID"
    ) {
      return Response.json({ code, traceId }, { status: 400, headers });
    }
    return Response.json(
      { code: "PUBLIC_OPPORTUNITY_QUERY_FAILED", traceId },
      { status: 502, headers },
    );
  }
}

function readPageSize(value: string | null): number {
  const limit = Number(value ?? "20");
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    throw new Error("PUBLIC_OPPORTUNITY_LIMIT_INVALID");
  }
  return limit;
}

function encodeResultCursor(cursor: PublicResultCursor): string {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

function canonicalDiscoveryQuery(
  input: DiscoveryQueryInput,
  region: string | null = null,
): string {
  return JSON.stringify([
    input.query.toLowerCase(),
    input.bucket,
    input.sort,
    ...(region ? [region] : []),
  ]);
}

function readResultCursor(value: string | null): PublicResultCursor | null {
  if (!value) return null;
  try {
    if (value.length > 4096) throw new Error();
    const parsed = JSON.parse(
      Buffer.from(value, "base64url").toString("utf8"),
    ) as Partial<PublicResultCursor>;
    const offset = parsed.offset;
    if (
      parsed.version !== 1 ||
      typeof parsed.snapshotAt !== "string" ||
      Number.isNaN(Date.parse(parsed.snapshotAt)) ||
      !Number.isSafeInteger(offset) ||
      offset === undefined ||
      offset < 1 ||
      (parsed.queryKey !== undefined && typeof parsed.queryKey !== "string")
    ) {
      throw new Error();
    }
    return Object.freeze({
      version: 1,
      snapshotAt: parsed.snapshotAt,
      offset,
      ...(parsed.queryKey === undefined ? {} : { queryKey: parsed.queryKey }),
    });
  } catch {
    throw new Error("PUBLIC_OPPORTUNITY_CURSOR_INVALID");
  }
}
