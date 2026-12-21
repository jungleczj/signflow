import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";
import type {
  MerchantContactResult,
  MerchantOpportunity,
} from "../../src/lib/opportunities/merchant-contact-types";
const states = new Set([
  "RELEVANT_PERSON",
  "BUSINESS_CHANNEL",
  "WEBSITE_ONLY",
  "IDENTITY_UNKNOWN",
  "AMBIGUOUS",
  "NO_PUBLIC_MATCH",
  "SOURCE_UNAVAILABLE",
  "ROBOTS_DENIED",
]);

export function completedContactSourceKeys(
  result: MerchantContactResult,
  allowed: readonly string[],
): string[] {
  const explicit = (
    result as MerchantContactResult & {
      completedSourceKeys?: readonly string[];
    }
  ).completedSourceKeys;
  const keys = Array.isArray(explicit)
    ? explicit
    : result.contactEvidence.map((source) => source.sourceKey);
  return [...new Set(keys.filter((key) => allowed.includes(key)))];
}
export async function researchMerchantContacts(
  records: readonly OpportunityRecord[],
  dependencies: {
    signal: AbortSignal;
    request: (
      items: readonly MerchantOpportunity[],
      signal: AbortSignal,
    ) => Promise<unknown>;
    onResult: (
      record: OpportunityRecord,
      result: MerchantContactResult,
    ) => void;
    onProgress: (checked: number) => void;
    onPending?: () => void;
    maxPendingPolls?: number;
    wait?: (milliseconds: number, signal: AbortSignal) => Promise<void>;
  },
): Promise<void> {
  dependencies.onProgress(0);
  let unavailableBatches = 0;
  for (let offset = 0; offset < records.length; offset += 10) {
    dependencies.signal.throwIfAborted();
    const batch = records.slice(offset, offset + 10);
    const items = batch.map((record) => ({
      id: record.id,
      organizationId: record.organizationId,
      businessName: record.businessName,
      address: record.address,
      evidence: record.evidence
        .filter(
          (e) =>
            [
              "austin.sign_banner_permits",
              "austin.construction_permits.commercial",
              "austin.certificates_of_occupancy",
              "texas.sales_tax_locations.austin",
            ].includes(e.sourceKey) &&
            (e.sourceKey === "texas.sales_tax_locations.austin"
              ? /^\d{1,20}:\d{1,20}$/
              : /^\d{1,20}$/
            ).test(e.recordId),
        )
        .slice(0, 4)
        .map(({ sourceKey, recordId }) => ({ sourceKey, recordId })),
    }));
    let results: unknown[] = [];
    let requestFailed = false;
    try {
      let body = (await dependencies.request(items, dependencies.signal)) as {
        results?: unknown[];
        pending?: boolean;
        retryAfterMs?: number;
      };
      let pendingPolls = 0;
      while (body?.pending === true) {
        dependencies.onPending?.();
        if (pendingPolls++ >= (dependencies.maxPendingPolls ?? 24)) return;
        const delay =
          typeof body.retryAfterMs === "number" &&
          Number.isFinite(body.retryAfterMs)
            ? Math.max(1000, Math.min(body.retryAfterMs, 10000))
            : 5000;
        await (dependencies.wait ?? waitForRetry)(delay, dependencies.signal);
        dependencies.signal.throwIfAborted();
        body = (await dependencies.request(
          items,
          dependencies.signal,
        )) as typeof body;
      }
      if (!Array.isArray(body?.results))
        throw new Error("MERCHANT_RESPONSE_INVALID");
      results = body.results;
    } catch {
      dependencies.signal.throwIfAborted();
      requestFailed = true;
    }
    for (const record of batch) {
      dependencies.signal.throwIfAborted();
      const candidates = results.filter(
        (value) =>
          value &&
          typeof value === "object" &&
          (value as MerchantContactResult).opportunityId === record.id,
      );
      const result =
        candidates.length === 1
          ? (candidates[0] as MerchantContactResult)
          : undefined;
      const valid =
        result &&
        states.has(result.state) &&
        Array.isArray(result.contacts) &&
        Array.isArray(result.contactEvidence) &&
        result.purchasingAuthority === "UNCONFIRMED" &&
        Number.isFinite(Date.parse(result.checkedAt)) &&
        (result.merchantName === null ||
          typeof result.merchantName === "string") &&
        (result.website === null || typeof result.website === "string");
      dependencies.onResult(
        record,
        valid
          ? result
          : {
              opportunityId: record.id,
              state: "SOURCE_UNAVAILABLE",
              contacts: [],
              contactEvidence: [],
              merchantName: null,
              website: null,
              checkedAt: new Date().toISOString(),
              purchasingAuthority: "UNCONFIRMED",
            },
      );
    }
    dependencies.onProgress(Math.min(offset + batch.length, records.length));
    unavailableBatches = requestFailed ? unavailableBatches + 1 : 0;
    // A failing application endpoint pauses the queue. Per-record source
    // failures are independent: keep processing other records so a transient
    // directory timeout cannot starve valid merchants later in the catalog.
    if (unavailableBatches >= 2) return;
  }
}

function waitForRetry(
  milliseconds: number,
  signal: AbortSignal,
): Promise<void> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason ?? new Error("ABORTED"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, milliseconds);
    signal.addEventListener("abort", abort, { once: true });
  });
}
