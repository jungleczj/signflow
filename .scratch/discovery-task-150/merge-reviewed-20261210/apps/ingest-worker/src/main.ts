import type { SignalMapper } from "@signflow/opportunity-core";
import type { SourceConnector } from "@signflow/source-connectors";

import type { IngestPorts } from "./ingest-page";
import { runSource, type RunSourceCommand } from "./run-source";
import type { SourceRunTelemetry } from "./telemetry";

export interface SourceRegistry {
  requireEnabled(sourceKey: string): SourceConnector;
}

export interface SignalMapperRegistry {
  require(sourceKey: string): SignalMapper;
}

export function createIngestWorker(dependencies: {
  sourceRegistry: SourceRegistry;
  mapperRegistry: SignalMapperRegistry;
  ports: IngestPorts;
  telemetry: SourceRunTelemetry;
}) {
  return Object.freeze({
    run(command: RunSourceCommand) {
      return runSource(command, {
        connector: dependencies.sourceRegistry.requireEnabled(
          command.sourceKey,
        ),
        mapper: dependencies.mapperRegistry.require(command.sourceKey),
        telemetry: dependencies.telemetry,
        commitAtomically: dependencies.ports.commitAtomically,
      });
    },
  });
}
