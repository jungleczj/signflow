import { sha256 } from "./hash";
import { ingestionCommandHash } from "./idempotency";
import type {
  NormalizedSignal,
  QuarantinedEvidenceRecord,
  RawEvidenceRecord,
  SignalMapper,
} from "./normalization";

export type IngestPageCommand = Readonly<{
  organizationId: string;
  actorUserId: string;
  sourceDefinitionId: string;
  sourceKey: string;
  records: readonly RawEvidenceRecord[];
  quarantinedRecords?: readonly QuarantinedEvidenceRecord[];
  nextCursor?: string;
  idempotencyKey: string;
  traceId: string;
}>;

export type PreparedIngestRecord = Readonly<{
  raw: RawEvidenceRecord;
  signal: NormalizedSignal;
}>;

export type PreparedQuarantineRecord = Readonly<{
  raw: RawEvidenceRecord | QuarantinedEvidenceRecord;
  reason: string;
}>;

export type PreparedIngestion = Readonly<{
  organizationId: string;
  actorUserId: string;
  sourceDefinitionId: string;
  sourceKey: string;
  records: readonly PreparedIngestRecord[];
  quarantinedRecords: readonly PreparedQuarantineRecord[];
  quarantined: number;
  nextCursor?: string;
  idempotencyKey: string;
  commandHash: string;
  traceId: string;
}>;

export function prepareIngestion(
  command: IngestPageCommand,
  mapper: SignalMapper,
): PreparedIngestion {
  assertRequired(command.organizationId, "ORGANIZATION_ID_REQUIRED");
  assertRequired(command.actorUserId, "ACTOR_USER_ID_REQUIRED");
  assertRequired(command.sourceDefinitionId, "SOURCE_DEFINITION_ID_REQUIRED");
  assertRequired(command.sourceKey, "SOURCE_KEY_REQUIRED");
  assertRequired(command.idempotencyKey, "IDEMPOTENCY_KEY_REQUIRED");
  assertRequired(command.traceId, "TRACE_ID_REQUIRED");

  const records: PreparedIngestRecord[] = [];
  const quarantinedRecords: PreparedQuarantineRecord[] = (
    command.quarantinedRecords ?? []
  ).map((raw) => {
    assertRawEvidence(raw, command.sourceKey, false);
    return Object.freeze({ raw, reason: raw.reason });
  });
  for (const raw of command.records) {
    assertRawEvidence(raw, command.sourceKey, true);
    try {
      records.push(Object.freeze({ raw, signal: mapper(raw) }));
    } catch (error) {
      quarantinedRecords.push(
        Object.freeze({
          raw,
          reason:
            error instanceof Error ? error.message : "NORMALIZATION_FAILED",
        }),
      );
    }
  }

  return Object.freeze({
    ...command,
    records: Object.freeze(records),
    quarantinedRecords: Object.freeze(quarantinedRecords),
    quarantined: quarantinedRecords.length,
    commandHash: ingestionCommandHash(command),
  });
}

function assertRawEvidence(
  raw: RawEvidenceRecord | QuarantinedEvidenceRecord,
  sourceKey: string,
  requireRecordId: boolean,
): void {
  if (raw.sourceKey !== sourceKey) {
    throw new Error("SOURCE_KEY_MISMATCH");
  }
  if (
    (requireRecordId && !raw.sourceRecordId?.trim()) ||
    !raw.sourceUrl.startsWith("https://") ||
    Number.isNaN(Date.parse(raw.observedAt))
  ) {
    throw new Error("RAW_EVIDENCE_INVALID");
  }
  if (sha256(raw.rawEnvelope) !== raw.rawHash) {
    throw new Error("RAW_HASH_MISMATCH");
  }
}

function assertRequired(value: string, error: string): void {
  if (value.trim().length === 0) {
    throw new Error(error);
  }
}
