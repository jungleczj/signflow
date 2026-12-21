import { createHash } from "node:crypto";
import { enrichMerchantContacts } from "./merchant-contact-service";
import { requestMerchantSourceJson } from "./merchant-contact-runtime";
import { createMerchantSiteReader } from "./merchant-site-reader";
import { matchMerchantPlace } from "./merchant-site-match";
import { merchantDirectoryWorker } from "./merchant-directory-worker";
import { findTabsProjectContacts } from "./tdlr-tabs-contact-service";
import type {
  MerchantContactResult,
  MerchantOpportunity,
  MerchantPlace,
  MerchantSite,
} from "./merchant-contact-types";

const keys = ["merchant.overture", "merchant.alltheplaces"];
function delay(signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(new Error("MERCHANT_DIRECTORY_CANCELLED"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, 3000);
    timer.unref?.();
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
  });
}

async function publicDirectory(sites: readonly MerchantSite[], signal: AbortSignal) {
  let recordIds: string[] | undefined;
  for (let attempt = 0; attempt < 100; attempt++) {
    signal.throwIfAborted();
    const reply = await merchantDirectoryWorker.call(
      "lookup",
      sites,
      recordIds,
    );
    if (reply.state === "FAILED")
      throw new Error("MERCHANT_DIRECTORY_SOURCE_UNAVAILABLE");
    if (reply.state === "PENDING") {
      await delay(signal);
      continue;
    }
    if (recordIds === undefined) {
      recordIds = [];
      for (const site of sites) {
        const candidates =
          reply.results.find((row) => row.opportunityId === site.opportunityId)
            ?.places ?? [];
        for (const candidate of candidates) {
          if (
            candidate.contactState === "NOT_REQUESTED" &&
            matchMerchantPlace(site, [candidate.place]).state === "MATCHED"
          )
            recordIds.push(candidate.recordId);
        }
      }
      recordIds = [...new Set(recordIds)].slice(0, 120);
      if (recordIds.length) continue;
    }
    const places: MerchantPlace[] = [];
    for (const row of reply.results)
      for (const candidate of row.places) {
        if (
          candidate.contactState === "READY" &&
          candidate.place?.source &&
          keys.includes(candidate.place.source.sourceKey)
        )
          places.push(candidate.place);
      }
    return {
      places,
      completedSourceKeys: (reply.sources ?? [])
        .filter((source) =>
          ["READY", "NO_RELEVANT_BRAND"].includes(source.state),
        )
        .map((source) =>
          source.provider === "OVERTURE"
            ? keys[0]!
            : source.provider === "ALLTHEPLACES"
              ? keys[1]!
              : "",
        )
        .filter(Boolean),
    };
  }
  throw new Error("MERCHANT_DIRECTORY_DEADLINE");
}

async function directory(sites: readonly MerchantSite[], signal: AbortSignal) {
  const results = await Promise.allSettled([publicDirectory(sites,signal),findTabsProjectContacts(sites,signal)]);
  const values = results.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
  if (!values.length) throw new Error("MERCHANT_DIRECTORY_SOURCE_UNAVAILABLE");
  return {places:values.flatMap(value=>value.places),completedSourceKeys:[...new Set(values.flatMap(value=>value.completedSourceKeys))]};
}

type Research = (
  items: readonly MerchantOpportunity[],
  signal: AbortSignal,
) => Promise<{ results: readonly MerchantContactResult[] }>;
export function createMerchantDirectoryRuntime(
  dependencies: { research?: Research } = {},
) {
  const reader = createMerchantSiteReader();
  const research: Research =
    dependencies.research ??
    ((opportunities, signal) =>
      enrichMerchantContacts(
        { opportunities, signal },
        {
          now: () => new Date(),
          json: (url, body, signal) =>
            requestMerchantSourceJson(url, body, signal),
          readWebsite: reader.read,
          directory,
        },
      ));
  const jobs = new Map<
    string,
    {
      value?: { results: readonly MerchantContactResult[] };
      error?: boolean;
      expires: number;
    }
  >();
  async function lookup(
    items: readonly MerchantOpportunity[],
    signal: AbortSignal,
  ) {
    signal.throwIfAborted();
    if (
      !Array.isArray(items) ||
      items.length > 10 ||
      new Set(items.map((item) => item.organizationId)).size > 1
    )
      throw new Error("MERCHANT_CONTACTS_INPUT_INVALID");
    const key = createHash("sha256")
      .update(JSON.stringify(items))
      .digest("hex");
    for (const [key, value] of jobs)
      if (value.expires < Date.now()) jobs.delete(key);
    let job = jobs.get(key);
    if (!job) {
      if (jobs.size >= 200)
        throw new Error("MERCHANT_CONTACTS_CAPACITY_LIMITED");
      const current: {
        value?: { results: readonly MerchantContactResult[] };
        error?: boolean;
        expires: number;
      } = { expires: Date.now() + 360_000 };
      job = current;
      jobs.set(key, current);
      void research(structuredClone(items), AbortSignal.timeout(330_000)).then(
        (value) => {
          current.value = value;
          current.expires = Date.now() + 300_000;
        },
        () => {
          current.error = true;
          current.expires = Date.now() + 30_000;
        },
      );
    }
    if (job.error) throw new Error("MERCHANT_DIRECTORY_UNAVAILABLE");
    return job.value
      ? { pending: false, ...structuredClone(job.value) }
      : { pending: true, retryAfterMs: 5000, results: [] };
  }
  return { lookup };
}
export const merchantDirectoryRuntime = createMerchantDirectoryRuntime();
