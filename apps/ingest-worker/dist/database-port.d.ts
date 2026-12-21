import type { IngestPorts } from "./ingest-page";
export type DatabaseFunctionExecutor = (functionName: "private.ingest_and_materialize_source_page", arguments_: Readonly<Record<string, unknown>>) => Promise<readonly unknown[]>;
export declare function createDatabaseIngestPorts(execute: DatabaseFunctionExecutor): IngestPorts;
//# sourceMappingURL=database-port.d.ts.map