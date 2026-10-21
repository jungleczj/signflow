import type { PublicOpportunityBatch } from "./public-opportunity-service";
import { collectPublicOpportunityCatalog } from "./public-opportunity-catalog";

export type PublicOpportunityHttpDependencies = Readonly<{
  load: (command: {
    cursor: string | null;
    limit: number;
    traceId: string;
    signal: AbortSignal;
    snapshotAt: string;
  }) => Promise<PublicOpportunityBatch>;
  now?: () => Date;
  traceId?: () => string;
}>;

const PUBLIC_CANDIDATE_LIMIT = 500;

type PublicResultCursor = Readonly<{
  version: 1;
  snapshotAt: string;
  offset: number;
}>;

export async function handlePublicOpportunityList(
  request: Request,
  dependencies: PublicOpportunityHttpDependencies,
): Promise<Response> {
  const traceId = (dependencies.traceId ?? crypto.randomUUID)();
  const headers = {
    "cache-control": "public, s-maxage=60, stale-while-revalidate=300",
    "x-trace-id": traceId,
  };
  try {
    const url = new URL(request.url);
    const limit = readPageSize(url.searchParams.get("limit"));
    const cursor = readResultCursor(url.searchParams.get("cursor"));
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
      }),
    );
    const offset = cursor?.offset ?? 0;
    if (offset > result.items.length) {
      throw new Error("PUBLIC_OPPORTUNITY_CURSOR_INVALID");
    }
    const items = result.items.slice(offset, offset + limit);
    const nextOffset = offset + items.length;
    const nextCursor =
      nextOffset < result.items.length
        ? encodeResultCursor({ version: 1, snapshotAt, offset: nextOffset })
        : null;
    return Response.json(
      {
        ...result,
        items,
        totalCount: result.items.length,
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
      code === "PUBLIC_OPPORTUNITY_LIMIT_INVALID"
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

function readResultCursor(value: string | null): PublicResultCursor | null {
  if (!value) return null;
  try {
    if (value.length > 1024) throw new Error();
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
      offset < 1
    ) {
      throw new Error();
    }
    return Object.freeze({
      version: 1,
      snapshotAt: parsed.snapshotAt,
      offset,
    });
  } catch {
    throw new Error("PUBLIC_OPPORTUNITY_CURSOR_INVALID");
  }
}
