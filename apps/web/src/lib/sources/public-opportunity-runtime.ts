import {
  createSourceConnectorRegistry,
  type HttpClient,
} from "@signflow/source-connectors";

import type { PublicOpportunityDependencies } from "./public-opportunity-service";

export function createPublicOpportunityRuntime(
  now: () => Date = () => new Date(),
): PublicOpportunityDependencies {
  const registry = createSourceConnectorRegistry({
    http: createHttpClient(),
    observedAt: now().toISOString(),
    sleep: abortableSleep,
    random: Math.random,
    requestTimeoutMilliseconds: 8_000,
  });
  return Object.freeze({
    now,
    fetchPage(sourceKey, input) {
      return registry.requireEnabled(sourceKey).fetchPage(input);
    },
  });
}

function createHttpClient(): HttpClient {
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
        headers: selectedHeaders(response.headers),
      };
    },
  };
}

function selectedHeaders(headers: Headers): Readonly<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const name of ["content-type", "etag", "last-modified"]) {
    const value = headers.get(name);
    if (value) result[name] = value;
  }
  return Object.freeze(result);
}

async function abortableSleep(milliseconds: number, signal: AbortSignal) {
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
