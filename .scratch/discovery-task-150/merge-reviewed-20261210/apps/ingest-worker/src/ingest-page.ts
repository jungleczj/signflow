import {
  prepareIngestion,
  type IngestPageCommand,
  type PreparedIngestion,
  type SignalMapper,
} from "@signflow/opportunity-core";

export type IngestCommitResult = Readonly<{
  logicalSignals: number;
  opportunitiesCreated: number;
  quarantined: number;
  replayed: boolean;
}>;

export interface IngestPorts {
  commitAtomically(input: PreparedIngestion): Promise<IngestCommitResult>;
}

export async function ingestPage(
  command: IngestPageCommand,
  ports: IngestPorts,
  mapper: SignalMapper,
): Promise<IngestCommitResult> {
  const prepared = prepareIngestion(command, mapper);
  return Object.freeze(await ports.commitAtomically(prepared));
}
