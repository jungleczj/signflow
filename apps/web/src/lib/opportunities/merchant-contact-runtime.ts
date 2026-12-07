import { createHash } from "node:crypto";
import { enrichMerchantContacts } from "./merchant-contact-service";
import {
  createMerchantSiteReader,
  MERCHANT_USER_AGENT,
} from "./merchant-site-reader";
import type {
  MerchantOpportunity,
  MerchantContactResult,
} from "./merchant-contact-types";

type Result = { results: readonly MerchantContactResult[] };
type Dependencies = {
  fetch?: typeof globalThis.fetch;
  readWebsite?: ReturnType<typeof createMerchantSiteReader>["read"];
  now?: () => Date;
};
const MAX_SOURCE_BYTES = 2_097_152;
const DIRECTORY_ENDPOINT =
  "https://maps.vk.com/osm/tools/overpass/api/interpreter";
const POSITIVE_STATES = new Set([
  "RELEVANT_PERSON",
  "BUSINESS_CHANNEL",
  "WEBSITE_ONLY",
]);

function waitFor<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () =>
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
    if (signal.aborted) {
      abort();
      return;
    }
    signal.addEventListener("abort", abort, { once: true });
    work.then(
      (value) => {
        signal.removeEventListener("abort", abort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", abort);
        reject(error);
      },
    );
  });
}

function deadline(parent: AbortSignal, milliseconds: number) {
  const controller = new AbortController();
  const timer = setTimeout(
    () =>
      controller.abort(
        new DOMException("Merchant lookup deadline", "TimeoutError"),
      ),
    milliseconds,
  );
  timer.unref?.();
  return {
    signal: AbortSignal.any([parent, controller.signal]),
    dispose: () => clearTimeout(timer),
  };
}

export async function requestMerchantSourceJson(
  input: string,
  body: string | undefined,
  parentSignal: AbortSignal,
  fetch: typeof globalThis.fetch = globalThis.fetch,
): Promise<{ status: number; body: unknown }> {
  const url = new URL(input);
  const municipal =
    body === undefined &&
    ((url.origin === "https://data.austintexas.gov" &&
      /^\/resource\/(?:8wgz-z8nv|3syk-w9eu|f9mz-m6dy)\.json$/.test(
        url.pathname,
      )) ||
      (url.origin === "https://data.texas.gov" &&
        url.pathname === "/resource/3kx8-uryv.json"));
  const directory = url.href === DIRECTORY_ENDPOINT && body !== undefined;
  if (
    (!municipal && !directory) ||
    url.username ||
    url.password ||
    url.port ||
    url.hash
  )
    throw new Error("MERCHANT_SOURCE_URL_DENIED");
  const scope = deadline(parentSignal, municipal ? 8_000 : 20_000);
  try {
    scope.signal.throwIfAborted();
    const response = await waitFor(
      fetch(url.href, {
        method: directory ? "POST" : "GET",
        body,
        headers: {
          accept: "application/json",
          "user-agent": MERCHANT_USER_AGENT,
          ...(directory
            ? { "content-type": "application/x-www-form-urlencoded" }
            : {}),
        },
        cache: "no-store",
        redirect: "error",
        signal: scope.signal,
      }),
      scope.signal,
    );
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      return { status: response.status, body: null };
    }
    if (
      response.redirected ||
      Number(response.headers.get("content-length") ?? 0) > MAX_SOURCE_BYTES ||
      !/^application\/(?:[a-z0-9.+-]*\+)?json(?:\s*;|$)/i.test(
        response.headers.get("content-type") ?? "",
      )
    ) {
      void response.body?.cancel().catch(() => {});
      throw new Error("MERCHANT_SOURCE_RESPONSE_INVALID");
    }
    const reader = response.body?.getReader();
    if (!reader) throw new Error("MERCHANT_SOURCE_RESPONSE_INVALID");
    let bytes = 0,
      text = "";
    const decoder = new TextDecoder();
    try {
      while (true) {
        const chunk = await waitFor(reader.read(), scope.signal);
        if (chunk.done) break;
        bytes += chunk.value.byteLength;
        if (bytes > MAX_SOURCE_BYTES)
          throw new Error("MERCHANT_SOURCE_RESPONSE_TOO_LARGE");
        text += decoder.decode(chunk.value, { stream: true });
      }
      text += decoder.decode();
    } catch (error) {
      void reader.cancel().catch(() => {});
      throw error;
    } finally {
      reader.releaseLock();
    }
    try {
      return { status: response.status, body: JSON.parse(text) as unknown };
    } catch {
      throw new Error("MERCHANT_SOURCE_RESPONSE_INVALID");
    }
  } finally {
    scope.dispose();
  }
}

export function createMerchantContactRuntime(dependencies: Dependencies = {}) {
  const now = dependencies.now ?? (() => new Date());
  const fetch = dependencies.fetch ?? globalThis.fetch;
  const readWebsite =
    dependencies.readWebsite ?? createMerchantSiteReader().read;
  const cache = new Map<
    string,
    {
      expiresAt: number;
      value?: Result;
      pending?: Promise<Result>;
      controller?: AbortController;
      waiters: number;
    }
  >();

  async function lookup(
    opportunities: readonly MerchantOpportunity[],
    signal: AbortSignal,
  ): Promise<Result> {
    signal.throwIfAborted();
    if (!Array.isArray(opportunities) || opportunities.length > 10)
      throw new Error("MERCHANT_CONTACTS_INPUT_INVALID");
    // Tenant identity only contributes to the digest. No raw command, tenant key,
    // page HTML or source response is retained in this process-local cache.
    const snapshot = structuredClone(opportunities);
    const key = createHash("sha256")
      .update("merchant-contacts:v1:")
      .update(JSON.stringify(snapshot))
      .digest("hex");
    const at = now().getTime();
    for (const [entryKey, entry] of cache)
      if (!entry.pending && entry.expiresAt <= at) cache.delete(entryKey);
    let entry = cache.get(key);
    if (entry) {
      cache.delete(key);
      cache.set(key, entry);
    }
    if (!entry) {
      if (cache.size >= 200) {
        const settled = [...cache].find(([, value]) => !value.pending);
        if (!settled) throw new Error("MERCHANT_CONTACTS_CAPACITY_LIMITED");
        cache.delete(settled[0]);
      }
      const controller = new AbortController();
      const scope = deadline(controller.signal, 55_000);
      entry = { expiresAt: Infinity, controller, waiters: 0 };
      cache.set(key, entry);
      const current = entry;
      current.pending = waitFor(
        enrichMerchantContacts(
          { opportunities: snapshot, signal: scope.signal },
          {
            now,
            readWebsite,
            json: (url, body, sourceSignal) =>
              requestMerchantSourceJson(url, body, sourceSignal, fetch),
          },
        ),
        scope.signal,
      )
        .then(
          (result) => {
            current.value = structuredClone(result);
            current.expiresAt =
              now().getTime() +
              (result.results.length > 0 &&
              result.results.every((item) => POSITIVE_STATES.has(item.state))
                ? 6 * 60 * 60 * 1000
                : 30_000);
            current.pending = undefined;
            current.controller = undefined;
            return result;
          },
          (error) => {
            if (cache.get(key) === current) cache.delete(key);
            throw error;
          },
        )
        .finally(scope.dispose);
    }
    if (entry.value) return structuredClone(entry.value);
    entry.waiters += 1;
    try {
      return structuredClone(await waitFor(entry.pending!, signal));
    } finally {
      entry.waiters -= 1;
      if (!entry.waiters && entry.pending) entry.controller?.abort();
    }
  }
  return { lookup };
}

export const merchantContactRuntime = createMerchantContactRuntime();
