import type { SignalMapper } from "@signflow/opportunity-core";
import type { SourceConnector } from "@signflow/source-connectors";
import type { IngestPorts } from "./ingest-page";
import { type RunSourceCommand } from "./run-source";
import type { SourceRunTelemetry } from "./telemetry";
export interface SourceRegistry {
    requireEnabled(sourceKey: string): SourceConnector;
}
export interface SignalMapperRegistry {
    require(sourceKey: string): SignalMapper;
}
export declare function createIngestWorker(dependencies: {
    sourceRegistry: SourceRegistry;
    mapperRegistry: SignalMapperRegistry;
    ports: IngestPorts;
    telemetry: SourceRunTelemetry;
}): Readonly<{
    run(command: RunSourceCommand): Promise<import("./run-source").RunSourceResult>;
}>;
//# sourceMappingURL=main.d.ts.map