import type {
  OpportunityRecord,
  SourceHealthApiRow,
} from "../../src/lib/opportunities/read-model";
import type { OpportunityWorkspaceCursor } from "../../src/lib/opportunities/query-service";

export type OpportunityPage = Readonly<{
  state?: "READY" | "EMPTY" | "SOURCE_DISABLED" | "SOURCE_DEGRADED";
  organization?: Readonly<{ id?: string; name: string; role: string }>;
  items: readonly OpportunityRecord[];
  sourceHealth?: readonly SourceHealthApiRow[];
  traceId?: string;
  nextCursor?: OpportunityWorkspaceCursor | null;
}>;

export async function loadAllOpportunityPages(
  requestPage: (
    cursor: OpportunityWorkspaceCursor | null,
  ) => Promise<OpportunityPage>,
  maxPages = 100,
): Promise<OpportunityPage> {
  const items: OpportunityRecord[] = [];
  const seenIds = new Set<string>();
  const seenCursors = new Set<string>();
  let cursor: OpportunityWorkspaceCursor | null = null;
  let firstPage: OpportunityPage | null = null;
  let lastPage: OpportunityPage | null = null;

  for (let pageNumber = 0; pageNumber < maxPages; pageNumber += 1) {
    const page = await requestPage(cursor);
    firstPage ??= page;
    lastPage = page;
    for (const item of page.items) {
      if (seenIds.has(item.id)) throw new Error("OPPORTUNITY_PAGE_DUPLICATE");
      seenIds.add(item.id);
      items.push(item);
    }

    const nextCursor = page.nextCursor ?? null;
    if (!nextCursor) {
      return Object.freeze({
        ...firstPage,
        items: Object.freeze(items),
        traceId: lastPage.traceId ?? firstPage.traceId,
        nextCursor: null,
      });
    }
    const cursorKey = `${nextCursor.createdAt}:${nextCursor.id}`;
    if (seenCursors.has(cursorKey)) {
      throw new Error("OPPORTUNITY_CURSOR_DID_NOT_ADVANCE");
    }
    seenCursors.add(cursorKey);
    cursor = nextCursor;
  }

  throw new Error("OPPORTUNITY_PAGE_LIMIT_EXCEEDED");
}
