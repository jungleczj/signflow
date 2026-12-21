import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";
import { mergePublicOpportunityRecords } from "../../src/lib/sources/public-opportunity-catalog";

export type PublicOpportunityPage = Readonly<{
  items: readonly OpportunityRecord[];
  totalCount?: number;
  snapshotAt?: string;
  scope?: "catalog";
  sourceCount: number;
  completedSources: number;
  degradedSources: readonly string[];
  quarantined: number;
  rawRecords?: number;
  qualifiedRecords?: number;
  filteredRecords?: number;
  nextCursor: string | null;
  traceId: string;
}>;

export async function loadAllPublicOpportunityBatches(
  requestBatch: (cursor: string | null) => Promise<PublicOpportunityPage>,
  onProgress: (page: PublicOpportunityPage) => void = () => {},
  maxPages = 100,
): Promise<PublicOpportunityPage> {
  const items: OpportunityRecord[] = [];
  const itemIndexes = new Map<string, number>();
  const seenCursors = new Set<string>();
  let cursor: string | null = null;
  let quarantined = 0;
  let rawRecords = 0;
  let qualifiedRecords = 0;
  let filteredRecords = 0;

  for (let pageNumber = 0; pageNumber < maxPages; pageNumber += 1) {
    const page = await requestBatch(cursor);
    for (const item of page.items) {
      const existingIndex = itemIndexes.get(item.id);
      if (existingIndex === undefined) {
        itemIndexes.set(item.id, items.length);
        items.push(item);
      } else {
        items[existingIndex] = mergePublicOpportunityRecords(
          items[existingIndex]!,
          item,
        );
      }
    }
    quarantined += page.quarantined;
    rawRecords += page.rawRecords ?? page.items.length;
    qualifiedRecords += page.qualifiedRecords ?? page.items.length;
    filteredRecords += page.filteredRecords ?? 0;
    const accumulated = Object.freeze({
      ...page,
      items: Object.freeze([...items]),
      quarantined,
      rawRecords,
      qualifiedRecords,
      filteredRecords,
    });
    onProgress(accumulated);

    if (!page.nextCursor) return accumulated;
    if (seenCursors.has(page.nextCursor)) {
      throw new Error("PUBLIC_OPPORTUNITY_CURSOR_DID_NOT_ADVANCE");
    }
    seenCursors.add(page.nextCursor);
    cursor = page.nextCursor;
  }

  throw new Error("PUBLIC_OPPORTUNITY_PAGE_LIMIT_EXCEEDED");
}
