import { type IngestPageCommand, type PreparedIngestion, type SignalMapper } from "@signflow/opportunity-core";
export type IngestCommitResult = Readonly<{
    logicalSignals: number;
    opportunitiesCreated: number;
    quarantined: number;
    replayed: boolean;
}>;
export interface IngestPorts {
    commitAtomically(input: PreparedIngestion): Promise<IngestCommitResult>;
}
export declare function ingestPage(command: IngestPageCommand, ports: IngestPorts, mapper: SignalMapper): Promise<IngestCommitResult>;
//# sourceMappingURL=ingest-page.d.ts.map