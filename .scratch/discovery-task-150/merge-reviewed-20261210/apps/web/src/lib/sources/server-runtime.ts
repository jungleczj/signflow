import {
  createDatabaseIngestPorts,
  createIngestWorker,
  type SourceRunTelemetry,
} from "@signflow/ingest-worker";
import {
  createSourceConnectorRegistry,
  type HttpClient,
} from "@signflow/source-connectors";
import { createSignageSignalMapperRegistry } from "@signflow/vertical-signage";

import type { SourceSyncDependencies } from "./sync-service";
import {
  createSupabaseSourcePort,
  type SupabaseRpcClientLike,
} from "./supabase-source-port";

export function createSourceSyncServerRuntime(
  supabase: SupabaseRpcClientLike,
  now: () => Date = () => new Date(),
): SourceSyncDependencies {
  const sourcePort = createSupabaseSourcePort(supabase);
  const sourceRegistry = createSourceConnectorRegistry({
    http: createFetchHttpClient(),
    observedAt: now().toISOString(),
    sleep: abortableSleep,
    random: Math.random,
    requestTimeoutMilliseconds: 20_000,
  });
  const worker = createIngestWorker({
    sourceRegistry,
    mapperRegistry: createSignageSignalMapperRegistry(),
    ports: createDatabaseIngestPorts(sourcePort.executeIngestion),
    telemetry: silentTelemetry,
  });

  return Object.freeze({
    now,
    loadSourceStates: sourcePort.loadSourceStates,
    recordSourceFailure: sourcePort.recordSourceFailure,
    runSource: worker.run,
  });
}

function createFetchHttpClient(): HttpClient {
  return {
    async request(url, { signal }) {
      const response = await fetch(url, {
        method: "GET",
        headers: { accept: "application/json" },
        cache: "no-store",
        signal,
      });
      const text = await response.text();
      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        throw new Error("SOURCE_RESPONSE_INVALID");
      }
      return {
        status: response.status,
        body,
        headers: selectedEvidenceHeaders(response.headers),
      };
    },
  };
}

function selectedEvidenceHeaders(
  headers: Headers,
): Readonly<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const name of [
    "content-type",
    "etag",
    "last-modified",
    "x-soda2-data-out-of-date",
    "x-soda2-fields",
    "x-soda2-types",
  ]) {
    const value = headers.get(name);
    if (value) result[name] = value;
  }
  return Object.freeze(result);
}

async function abortableSleep(
  milliseconds: number,
  signal: AbortSignal,
): Promise<void> {
  if (signal.aborted) throw signal.reason;
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(resolve, milliseconds);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timeout);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}

const silentTelemetry: SourceRunTelemetry = Object.freeze({
  record() {},
});
