import { describe, expect, it } from "vitest";
import {
  completedContactSourceKeys,
  researchMerchantContacts,
} from "./merchant-contact-request";
import { opportunityTestRecord } from "./opportunity.test-fixture";

function records(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    ...opportunityTestRecord(`qa-${index}`),
    evidence: [],
  }));
}
describe("automatic catalog contact matching", () => {
  it("researches linked occupancy and sales-tax merchant records as well as permits", async () => {
    const input = records(1);
    const record = {
      ...input[0]!,
      evidence: [
        {
          ...opportunityTestRecord("qa-source").evidence[0]!,
          sourceKey: "austin.certificates_of_occupancy",
          recordId: "123",
        },
        {
          ...opportunityTestRecord("qa-source").evidence[0]!,
          sourceKey: "texas.sales_tax_locations.austin",
          recordId: "12345678901:00001",
        },
      ],
    };
    let references: unknown = [];
    await researchMerchantContacts([record], {
      signal: new AbortController().signal,
      onResult: () => {},
      onProgress: () => {},
      request: async (items) => {
        references = items[0]!.evidence;
        return { results: [] };
      },
    });
    expect(references).toEqual([
      { sourceKey: "austin.certificates_of_occupancy", recordId: "123" },
      {
        sourceKey: "texas.sales_tax_locations.austin",
        recordId: "12345678901:00001",
      },
    ]);
  });
  it("stops after two unavailable batches and leaves remaining opportunities unprocessed", async () => {
    let calls = 0;
    const processed: string[] = [];
    const progress: number[] = [];
    await researchMerchantContacts(records(35), {
      signal: new AbortController().signal,
      onResult: (record) => processed.push(record.id),
      onProgress: (count) => progress.push(count),
      request: async () => {
        calls++;
        throw new Error("offline");
      },
    });
    expect(calls).toBe(2);
    expect(processed).toHaveLength(20);
    expect(progress.at(-1)).toBe(20);
  });
  it("continues independent record checks after a successful response reports source failures", async () => {
    let calls = 0;
    let checked = 0;
    await researchMerchantContacts(records(35), {
      signal: new AbortController().signal,
      onResult: () => {},
      onProgress: (value) => {
        checked = value;
      },
      request: async (items) => {
        calls++;
        return {
          results: items.map((item, index) => ({
            opportunityId: item.id,
            state: index === 0 ? "IDENTITY_UNKNOWN" : "SOURCE_UNAVAILABLE",
            contacts: [],
            contactEvidence: [],
            merchantName: null,
            website: null,
            checkedAt: "2026-12-03T12:00:00Z",
            purchasingAuthority: "UNCONFIRMED",
          })),
        };
      },
    });
    expect(calls).toBe(4);
    expect(checked).toBe(35);
  });
  it("processes every opportunity in bounded batches without per-row actions", async () => {
    const input = records(23),
      sizes: number[] = [],
      seen: string[] = [],
      progress: number[] = [];
    await researchMerchantContacts(input, {
      signal: new AbortController().signal,
      onResult: (record) => {
        seen.push(record.id);
      },
      onProgress: (count) => progress.push(count),
      request: async (items) => {
        sizes.push(items.length);
        return {
          results: items.map((item) => ({
            opportunityId: item.id,
            state: "IDENTITY_UNKNOWN",
            contacts: [],
            contactEvidence: [],
            merchantName: null,
            website: null,
            checkedAt: "2026-12-03T12:00:00Z",
            purchasingAuthority: "UNCONFIRMED",
          })),
        };
      },
    });
    expect(sizes).toEqual([10, 10, 3]);
    expect(seen).toEqual(input.map((item) => item.id));
    expect(progress).toEqual([0, 10, 20, 23]);
  });
  it("keeps earlier results, records a failed batch honestly and does not retry in a loop", async () => {
    let calls = 0;
    const states: string[] = [];
    await researchMerchantContacts(records(11), {
      signal: new AbortController().signal,
      onResult: (_record, result) => states.push(result.state),
      onProgress: () => {},
      request: async () => {
        calls++;
        throw new Error("upstream failed");
      },
    });
    expect(calls).toBe(2);
    expect(states).toEqual(Array(11).fill("SOURCE_UNAVAILABLE"));
  });
  it("cancels before another batch and ignores foreign or duplicate result IDs", async () => {
    const controller = new AbortController(),
      seen: string[] = [];
    let calls = 0;
    await expect(
      researchMerchantContacts(records(11), {
        signal: controller.signal,
        onResult: (record) => {
          seen.push(record.id);
          controller.abort();
        },
        onProgress: () => {},
        request: async () => {
          calls++;
          return {
            results: [
              { opportunityId: "foreign", state: "RELEVANT_PERSON" },
              {
                opportunityId: "qa-0",
                state: "IDENTITY_UNKNOWN",
                contacts: [],
                contactEvidence: [],
                merchantName: null,
                website: null,
                checkedAt: "2026-12-03T12:00:00Z",
                purchasingAuthority: "UNCONFIRMED",
              },
            ],
          };
        },
      }),
    ).rejects.toThrow();
    expect(calls).toBe(1);
    expect(seen).toEqual(["qa-0"]);
  });
});

it("waits for directory preparation without reporting a false empty result", async () => {
  let calls = 0;
  const seen: string[] = [];
  const waits: number[] = [];
  await researchMerchantContacts(records(1), {
    signal: new AbortController().signal,
    onResult: (_record, result) => seen.push(result.state),
    onProgress: () => {},
    wait: async (milliseconds) => {
      waits.push(milliseconds);
    },
    request: async () => {
      calls++;
      return calls === 1
        ? { pending: true, retryAfterMs: 5000, results: [] }
        : {
            pending: false,
            results: [
              {
                opportunityId: "qa-0",
                state: "NO_PUBLIC_MATCH",
                contacts: [],
                contactEvidence: [],
                merchantName: null,
                website: null,
                checkedAt: "2026-12-04T12:00:00Z",
                purchasingAuthority: "UNCONFIRMED",
              },
            ],
          };
    },
  });
  expect(calls).toBe(2);
  expect(waits).toEqual([5000]);
  expect(seen).toEqual(["NO_PUBLIC_MATCH"]);
});

it("bounds pending polling and preserves existing results rather than emitting unavailable or no-match", async () => {
  let calls = 0;
  const seen: unknown[] = [];
  await researchMerchantContacts(records(1), {
    signal: new AbortController().signal,
    maxPendingPolls: 2,
    wait: async () => {},
    onResult: (_record, result) => seen.push(result),
    onProgress: () => {},
    request: async () => {
      calls++;
      return { pending: true, retryAfterMs: 5000, results: [] };
    },
  });
  expect(calls).toBe(3);
  expect(seen).toEqual([]);
});

it("aborts pending polling before another request or result is emitted", async () => {
  const controller = new AbortController();
  let calls = 0;
  const seen: unknown[] = [];
  await expect(
    researchMerchantContacts(records(1), {
      signal: controller.signal,
      wait: async () => {
        controller.abort();
      },
      onResult: (_record, result) => seen.push(result),
      onProgress: () => {},
      request: async () => {
        calls++;
        return { pending: true, retryAfterMs: 5000, results: [] };
      },
    }),
  ).rejects.toThrow();
  expect(calls).toBe(1);
  expect(seen).toEqual([]);
});

it("replaces only explicitly completed provider sources and preserves other providers", () => {
  const result = {
    opportunityId: "qa",
    state: "SOURCE_UNAVAILABLE" as const,
    contacts: [],
    contactEvidence: [],
    merchantName: null,
    website: null,
    checkedAt: "2026-12-04T12:00:00Z",
    purchasingAuthority: "UNCONFIRMED" as const,
    completedSourceKeys: [
      "merchant.overture",
      "merchant.osm",
      "invented.source",
    ],
  };
  expect(
    completedContactSourceKeys(result, [
      "merchant.overture",
      "merchant.alltheplaces",
    ]),
  ).toEqual(["merchant.overture"]);
  const { completedSourceKeys: _completed, ...legacy } = result;
  expect(
    completedContactSourceKeys(legacy, [
      "merchant.overture",
      "merchant.alltheplaces",
    ]),
  ).toEqual([]);
});
