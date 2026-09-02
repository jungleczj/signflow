import { sha256 } from "./hash";
import type {
  QuarantinedEvidenceRecord,
  RawEvidenceRecord,
} from "./normalization";

export type IngestCommandIdentity = Readonly<{
  organizationId: string;
  actorUserId: string;
  sourceDefinitionId: string;
  sourceKey: string;
  idempotencyKey: string;
  nextCursor?: string;
  records: readonly RawEvidenceRecord[];
  quarantinedRecords?: readonly QuarantinedEvidenceRecord[];
}>;

export function ingestionCommandHash(command: IngestCommandIdentity): string {
  return sha256([
    command.organizationId,
    command.actorUserId,
    command.sourceDefinitionId,
    command.sourceKey,
    command.nextCursor ?? null,
    command.records.map((record) => [
      record.sourceRecordId,
      record.rawHash,
    ]),
    (command.quarantinedRecords ?? []).map((record) => [
      record.sourceRecordId ?? null,
      record.rawHash,
      record.reason,
    ]),
  ]);
}
