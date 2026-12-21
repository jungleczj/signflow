export type SourceSyncBatch = Readonly<{
  hasMoreSources: number;
  traceId: string;
}>;

export async function completeSourceSync(
  requestBatch: () => Promise<SourceSyncBatch>,
  maxBatches = 100,
): Promise<Readonly<{ batchesRun: number; traceId: string }>> {
  if (!Number.isSafeInteger(maxBatches) || maxBatches < 1) {
    throw new Error("SOURCE_SYNC_CONTINUATION_LIMIT_INVALID");
  }

  for (let batchesRun = 1; batchesRun <= maxBatches; batchesRun += 1) {
    const result = await requestBatch();
    if (
      !Number.isSafeInteger(result.hasMoreSources) ||
      result.hasMoreSources < 0
    ) {
      throw new Error("SOURCE_SYNC_RESPONSE_INVALID");
    }
    if (result.hasMoreSources === 0) {
      return Object.freeze({ batchesRun, traceId: result.traceId });
    }
  }

  throw new Error("SOURCE_SYNC_CONTINUATION_LIMIT");
}
