import type { OpportunityRecord } from "../opportunities/read-model";
import type { PublicOpportunityBatch } from "./public-opportunity-service";

const MAX_RAW_BATCHES = 20;

export async function collectPublicOpportunityCatalog(
  requestBatch: (cursor: string | null) => Promise<PublicOpportunityBatch>,
  maxBatches = MAX_RAW_BATCHES,
): Promise<PublicOpportunityBatch> {
  const items: OpportunityRecord[] = [];
  const itemIndexes = new Map<string, number>();
  const seenCursors = new Set<string>();
  const degradedSources = new Set<
    PublicOpportunityBatch["degradedSources"][number]
  >();
  let cursor: string | null = null;
  let quarantined = 0;
  let rawRecords = 0;
  let qualifiedRecords = 0;
  let filteredRecords = 0;
  let latest: PublicOpportunityBatch | null = null;

  for (let batchNumber = 0; batchNumber < maxBatches; batchNumber += 1) {
    const batch = await requestBatch(cursor);
    latest = batch;
    quarantined += batch.quarantined;
    rawRecords += batch.rawRecords;
    qualifiedRecords += batch.qualifiedRecords;
    filteredRecords += batch.filteredRecords;
    for (const source of batch.degradedSources) degradedSources.add(source);
    for (const item of batch.items) {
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

    if (!batch.nextCursor) {
      return Object.freeze({
        ...batch,
        items: Object.freeze(sortPublicOpportunities(items)),
        degradedSources: Object.freeze([...degradedSources]),
        quarantined,
        rawRecords,
        qualifiedRecords,
        filteredRecords,
        nextCursor: null,
      });
    }
    if (seenCursors.has(batch.nextCursor)) {
      throw new Error("PUBLIC_OPPORTUNITY_CURSOR_DID_NOT_ADVANCE");
    }
    seenCursors.add(batch.nextCursor);
    cursor = batch.nextCursor;
  }

  if (!latest) throw new Error("PUBLIC_OPPORTUNITY_CATALOG_EMPTY");
  throw new Error("PUBLIC_OPPORTUNITY_BATCH_LIMIT_EXCEEDED");
}

export function mergePublicOpportunityRecords(
  current: OpportunityRecord,
  incoming: OpportunityRecord,
): OpportunityRecord {
  const evidence = new Map(
    current.evidence.map((item) => [evidenceKey(item), item] as const),
  );
  for (const item of incoming.evidence) {
    const key = evidenceKey(item);
    if (!evidence.has(key)) evidence.set(key, item);
  }
  const mergedEvidence = Object.freeze([...evidence.values()]);
  const sourceCount = new Set(mergedEvidence.map((item) => item.sourceKey))
    .size;
  const scoreBreakdown = mergeScoreBreakdown(
    current.scoreBreakdown,
    incoming.scoreBreakdown,
    sourceCount,
  );
  const score = scoreBreakdown
    ? Math.max(
        0,
        Math.min(
          100,
          scoreBreakdown.intent +
            scoreBreakdown.timing +
            scoreBreakdown.fit +
            scoreBreakdown.reachability +
            scoreBreakdown.corroboration -
            scoreBreakdown.penalty,
        ),
      )
    : Math.max(current.score ?? 0, incoming.score ?? 0) || null;
  const representative =
    (incoming.scoreBreakdown?.intent ?? 0) >
    (current.scoreBreakdown?.intent ?? 0)
      ? incoming
      : current;
  const alternate = representative === current ? incoming : current;

  return Object.freeze({
    ...representative,
    id: current.id,
    businessName: isGenericBusinessName(representative.businessName)
      ? alternate.businessName
      : representative.businessName,
    signalDate:
      new Date(incoming.signalDate) > new Date(current.signalDate)
        ? incoming.signalDate
        : current.signalDate,
    latitude: representative.latitude ?? alternate.latitude,
    longitude: representative.longitude ?? alternate.longitude,
    evidence: mergedEvidence,
    sourceCount,
    score,
    bucket: score === null ? "UNSCORED" : scoreBucket(score),
    scoreBreakdown,
  });
}

function sortPublicOpportunities(
  items: readonly OpportunityRecord[],
): OpportunityRecord[] {
  return [...items].sort(
    (left, right) =>
      (right.score ?? -1) - (left.score ?? -1) ||
      right.signalDate.localeCompare(left.signalDate) ||
      left.id.localeCompare(right.id),
  );
}

function isGenericBusinessName(value: string): boolean {
  return /^(Sign opportunity|Commercial project|Occupancy opportunity|Business opportunity)\b/i.test(
    value,
  );
}

function evidenceKey(item: OpportunityRecord["evidence"][number]): string {
  return `${item.recordId}:${item.rawHash}`;
}

function mergeScoreBreakdown(
  current: OpportunityRecord["scoreBreakdown"],
  incoming: OpportunityRecord["scoreBreakdown"],
  sourceCount: number,
): OpportunityRecord["scoreBreakdown"] {
  if (!current) return incoming;
  if (!incoming) return current;
  return Object.freeze({
    intent: Math.max(current.intent, incoming.intent),
    timing: Math.max(current.timing, incoming.timing),
    fit: Math.max(current.fit, incoming.fit),
    reachability: Math.max(current.reachability, incoming.reachability),
    corroboration:
      sourceCount > 1
        ? 10
        : Math.max(current.corroboration, incoming.corroboration),
    penalty: Math.max(current.penalty, incoming.penalty),
  });
}

function scoreBucket(score: number): OpportunityRecord["bucket"] {
  if (score >= 75) return "HOT";
  if (score >= 55) return "REVIEW";
  if (score >= 35) return "NURTURE";
  return "ARCHIVE";
}
