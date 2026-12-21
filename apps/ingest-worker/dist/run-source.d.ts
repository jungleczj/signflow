import type { SignalMapper } from "@signflow/opportunity-core";
import type { SourceConnector } from "@signflow/source-connectors";
import { type IngestCommitResult, type IngestPorts } from "./ingest-page";
import type { SourceRunTelemetry } from "./telemetry";
export type RunSourceCommand = Readonly<{
    organizationId: string;
    actorUserId: string;
    sourceDefinitionId: string;
    sourceKey: string;
    cursor?: string;
    priorCursors?: readonly string[];
    limit: number;
    idempotencyKey: string;
    traceId: string;
    signal: AbortSignal;
}>;
export type RunSourceDependencies = IngestPorts & Readonly<{
    connector: SourceConnector;
    mapper: SignalMapper;
    telemetry: SourceRunTelemetry;
}>;
export type RunSourceResult = IngestCommitResult & Readonly<{
    nextCursor: string | null;
}>;
export declare function runSource(command: RunSourceCommand, dependencies: RunSourceDependencies): Promise<RunSourceResult>;
//# sourceMappingURL=run-source.d.ts.map