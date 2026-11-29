import { createHash } from "node:crypto";

import { STATE_SIGN_CODE_REFERENCES } from "./catalog";
import { fontanaSignConditions } from "./fontana";
import {
  extractSignCodeCandidate,
  type SignCodeCandidate,
} from "./candidate-extract";

const MAX_BYTES = 12 * 1024 * 1024;
const TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 2;
const CITY_OFFICIAL_SOURCES: Readonly<Record<string, readonly string[]>> = {
  "US:TX:CITY:FORT_WORTH:GENERAL": [
    "https://www.fortworthtexas.gov/departments/development-services/permits/sign",
    "https://codelibrary.amlegal.com/codes/ftworth/latest/ftworth_tx/0-0-0-38831",
  ],
};

export type OfficialSourceCheck = Readonly<{
  outcome: "PENDING_REVIEW" | "NO_SOURCE_FOUND" | "SOURCE_UNAVAILABLE";
  sourceUrls: readonly string[];
  sourceSha256: string | null;
  allSourcesFetched: boolean;
  candidatePayload?: SignCodeCandidate | null;
  checkedAt: string;
  nextCheckAt: string;
}>;

function officialUrls(jurisdictionKey: string): readonly string[] {
  if (CITY_OFFICIAL_SOURCES[jurisdictionKey])
    return CITY_OFFICIAL_SOURCES[jurisdictionKey];
  if (jurisdictionKey.startsWith("US:CA:FONTANA:"))
    return fontanaSignConditions(null).sources.map((source) => source.url);
  // A statewide outdoor-advertising source cannot establish an unknown
  // municipality's wall-sign limits. Only state requests may use that catalog.
  const state = /^US:([A-Z]{2}):STATE$/.exec(jurisdictionKey)?.[1];
  return state
    ? (STATE_SIGN_CODE_REFERENCES[state]?.sources.map((source) => source.url) ??
        [])
    : [];
}

async function digestOfficialUrl(
  rawUrl: string,
  fetcher: typeof fetch,
): Promise<Readonly<{ hash: string; text: string | null }> | null> {
  const origin = new URL(rawUrl);
  if (!safeOfficialUrl(origin)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    let url = origin;
    let response: Response | null = null;
    for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
      response = await fetcher(url, {
        redirect: "manual",
        signal: controller.signal,
        cache: "no-store",
        headers: { "user-agent": "SignFlow-source-review/1.0" },
      });
      if (![301, 302, 303, 307, 308].includes(response.status)) break;
      const location = response.headers.get("location");
      if (!location || redirects === MAX_REDIRECTS) return null;
      const next = new URL(location, url);
      if (!safeOfficialUrl(next) || next.hostname !== origin.hostname)
        return null;
      url = next;
    }
    if (!response) return null;
    if (!response.ok || response.status >= 300 || !response.body) return null;
    const size = Number(response.headers.get("content-length"));
    if (Number.isFinite(size) && size > MAX_BYTES) return null;
    const hash = createHash("sha256");
    const html = /^(text\/html|application\/xhtml\+xml)(?:;|$)/i.test(
      response.headers.get("content-type") ?? "",
    );
    const chunks: Uint8Array[] = [];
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
      if (html) chunks.push(chunk);
    }
    const rawText = html
      ? new TextDecoder().decode(Buffer.concat(chunks))
      : null;
    const text =
      rawText
        ?.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&(?:nbsp|amp|lt|gt|quot|#39);/gi, " ")
        .replace(/\s+/g, " ")
        .trim() ?? null;
    return { hash: hash.digest("hex"), text };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function safeOfficialUrl(url: URL): boolean {
  return (
    url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    !url.port &&
    !/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(
      url.hostname,
    )
  );
}

/**
 * A source-byte change is not a verified legal rule. Any extracted values
 * remain unpublished review candidates until independently verified.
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
      candidatePayload: null,
      checkedAt,
      nextCheckAt,
    };
  const digests = await Promise.all(
    sourceUrls.map((url) => digestOfficialUrl(url, fetcher)),
  );
  const good = digests.flatMap((digest, index) =>
    digest ? [[sourceUrls[index], digest.hash] as const] : [],
  );
  const sourceSha256 = good.length
    ? createHash("sha256").update(JSON.stringify(good)).digest("hex")
    : null;
  const allSourcesFetched = good.length === sourceUrls.length;
  const outcome = allSourcesFetched ? "PENDING_REVIEW" : "SOURCE_UNAVAILABLE";
  const candidatePayload = extractSignCodeCandidate(
    jurisdictionKey,
    { outcome, sourceSha256, allSourcesFetched },
    digests.flatMap((digest, index) =>
      digest?.text ? [{ url: sourceUrls[index]!, text: digest.text }] : [],
    ),
  );
  return {
    outcome,
    sourceUrls,
    sourceSha256,
    allSourcesFetched,
    candidatePayload,
    checkedAt,
    nextCheckAt,
  };
}
