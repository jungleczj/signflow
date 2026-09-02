import { createAustinCertificatesOfOccupancyConnector } from "./austin-certificates-of-occupancy";
import { createAustinConstructionPermitsConnector } from "./austin-construction-permits";
import { createAustinSignPermitsConnector } from "./austin-sign-permits";
import type { ConnectorDependencies, SourceConnector } from "./contract";
import { createTexasSalesTaxAustinConnector } from "./texas-sales-tax-austin";

export const disabledSourceKeys = Object.freeze([
  "texas.tabc.pending_original_applications",
  "google.places",
] as const);

export function createSourceConnectorRegistry(
  dependencies: ConnectorDependencies,
) {
  const enabled = new Map<string, SourceConnector>([
    connectorEntry(createAustinSignPermitsConnector(dependencies)),
    connectorEntry(createAustinConstructionPermitsConnector(dependencies)),
    connectorEntry(createAustinCertificatesOfOccupancyConnector(dependencies)),
    connectorEntry(createTexasSalesTaxAustinConnector(dependencies)),
  ]);
  const disabled = new Set<string>(disabledSourceKeys);

  return Object.freeze({
    requireEnabled(sourceKey: string): SourceConnector {
      if (disabled.has(sourceKey)) {
        throw new Error("SOURCE_DISABLED");
      }
      const connector = enabled.get(sourceKey);
      if (!connector) {
        throw new Error("SOURCE_NOT_REGISTERED");
      }
      return connector;
    },
  });
}

function connectorEntry(connector: SourceConnector): [string, SourceConnector] {
  return [connector.sourceKey, connector];
}
