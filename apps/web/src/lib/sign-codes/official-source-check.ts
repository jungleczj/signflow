import { createHash } from "node:crypto";

import { STATE_SIGN_CODE_REFERENCES } from "./catalog";
import { fontanaSignConditions } from "./fontana";

const MAX_BYTES = 12 * 1024 * 1024;
const TIMEOUT_MS = 15_000;

export type OfficialSourceCheck = Readonly<{
  outcome: "PENDING_REVIEW" | "NO_SOURCE_FOUND" | "SOURCE_UNAVAILABLE";
  sourceUrls: readonly string[];
  sourceSha256: string | null;
  allSourcesFetched: boolean;
  checkedAt: string;
  nextCheckAt: string;
}>;

function officialUrls(jurisdictionKey: string): readonly string[] {
  if (jurisdictionKey.startsWith("US:CA:FONTANA:"))
    return fontanaSignConditions(null).sources.map((source) => source.url);
  const state = /^US:([A-Z]{2}):/.exec(jurisdictionKey)?.[1];
  return state
    ? (STATE_SIGN_CODE_REFERENCES[state]?.sources.map((source) => source.url) ??
        [])
    : [];
}

async function digestOfficialUrl(
  rawUrl: string,
  fetcher: typeof fetch,
): Promise<string | null> {
  const url = new URL(rawUrl);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(
      url.hostname,
    )
  )
    return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetcher(url, {
      redirect: "manual",
      signal: controller.signal,
      cache: "no-store",
      headers: { "user-agent": "SignFlow-source-review/1.0" },
    });
    if (!response.ok || response.status >= 300 || !response.body) return null;
    const size = Number(response.headers.get("content-length"));
    if (Number.isFinite(size) && size > MAX_BYTES) return null;
    const hash = createHash("sha256");
    let read = 0;
    const reader = response.body.getReader();
    while (true) {
      const { done, value: chunk } = await reader.read();
      if (done) break;
      read += chunk.byteLength;
      if (read > MAX_BYTES) {
        await reader.cancel();
        return null;
      }
      hash.update(chunk);
    }
    return hash.digest("hex");
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * A source-byte change is not a verified legal rule. This check never parses,
 * publishes or updates a rule; the stored result is a review candidate.
 */
export async function checkKnownOfficialSources(
  jurisdictionKey: string,
  fetcher: typeof fetch = fetch,
  now = new Date(),
): Promise<OfficialSourceCheck> {
  const sourceUrls = officialUrls(jurisdictionKey);
  const checkedAt = now.toISOString();
  const nextCheckAt = new Date(
    now.getTime() + 24 * 60 * 60 * 1000,
  ).toISOString();
  if (!sourceUrls.length)
    return {
      outcome: "NO_SOURCE_FOUND",
      sourceUrls,
      sourceSha256: null,
      allSourcesFetched: false,
      checkedAt,
      nextCheckAt,
    };
  const digests = await Promise.all(
    sourceUrls.map((url) => digestOfficialUrl(url, fetcher)),
  );
  const good = digests.flatMap((digest, index) =>
    digest ? [[sourceUrls[index], digest] as const] : [],
  );
  const sourceSha256 = good.length
    ? createHash("sha256").update(JSON.stringify(good)).digest("hex")
    : null;
  const allSourcesFetched = good.length === sourceUrls.length;
  return {
    outcome: allSourcesFetched ? "PENDING_REVIEW" : "SOURCE_UNAVAILABLE",
    sourceUrls,
    sourceSha256,
    allSourcesFetched,
    checkedAt,
    nextCheckAt,
  };
}
