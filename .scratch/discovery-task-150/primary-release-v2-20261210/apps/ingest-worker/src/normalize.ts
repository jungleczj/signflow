import type {
  PreparedIngestion,
  PreparedQuarantineRecord,
} from "@signflow/opportunity-core";

export function toDatabaseRecords(prepared: PreparedIngestion) {
  return [
    ...prepared.records.map(({ raw, signal }) => ({
      sourceRecordId: raw.sourceRecordId,
      sourceUrl: raw.sourceUrl,
      observedAt: raw.observedAt,
      rawHash: raw.rawHash,
      licenseDecision: raw.licenseDecision,
      responseHeaders: raw.responseHeaders,
      rawPayload: raw.rawEnvelope,
      signal,
    })),
    ...prepared.quarantinedRecords.map(serializeQuarantined),
  ];
}

function serializeQuarantined({ raw, reason }: PreparedQuarantineRecord) {
  return {
    ...(raw.sourceRecordId ? { sourceRecordId: raw.sourceRecordId } : {}),
    sourceUrl: raw.sourceUrl,
    observedAt: raw.observedAt,
    rawHash: raw.rawHash,
    licenseDecision: raw.licenseDecision,
    responseHeaders: raw.responseHeaders,
    rawPayload: raw.rawEnvelope,
    quarantineReason: reason,
  };
}
