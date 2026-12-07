import { afterEach, describe, expect, it, vi } from "vitest";
import { handleMerchantContactLookup } from "./merchant-contact-http";

let counter = 0;
function request(body: string, headers: Record<string, string> = {}) {
  return new Request("https://example.com/api/merchant-contacts", {
    method: "POST",
    headers: {
      origin: "https://example.com",
      "content-type": "application/json",
      "x-forwarded-for": `192.0.2.${++counter}`,
      ...headers,
    },
    body,
  });
}
afterEach(() => vi.useRealTimers());

describe("merchant contacts HTTP", () => {
  it("passes a read-only bounded lookup and returns private no-store traceable results", async () => {
    const lookup = vi.fn(async () => ({ results: [] }));
    const result = await handleMerchantContactLookup(
      request('{"opportunities":[]}'),
      { lookup },
    );
    expect(result.status).toBe(200);
    expect(await result.json()).toMatchObject({
      results: [],
      traceId: expect.any(String),
    });
    expect(result.headers.get("cache-control")).toBe("private, no-store");
    expect(lookup).toHaveBeenCalledWith([], expect.any(AbortSignal));
  });
  it("rejects cross-origin, missing origin, cross-site and non-JSON requests before lookup", async () => {
    const lookup = vi.fn();
    for (const [headers, status] of [
      [{ origin: "https://other.example.com" }, 403],
      [{ origin: "" }, 403],
      [{ "sec-fetch-site": "cross-site" }, 403],
      [{ "content-type": "text/plain" }, 415],
    ] as const)
      expect(
        (await handleMerchantContactLookup(request("{}", headers), { lookup }))
          .status,
      ).toBe(status);
    expect(lookup).not.toHaveBeenCalled();
  });
  it("enforces 64KB from declared and actual streamed bytes, JSON shape and batches of ten", async () => {
    const lookup = vi.fn(async () => ({ results: [] }));
    expect(
      (
        await handleMerchantContactLookup(
          request("{}", { "content-length": "65537" }),
          { lookup },
        )
      ).status,
    ).toBe(413);
    expect(
      (
        await handleMerchantContactLookup(request("x".repeat(65_537)), {
          lookup,
        })
      ).status,
    ).toBe(413);
    for (const body of [
      "bad",
      "{}",
      "null",
      '{"opportunities":{}}',
      JSON.stringify({ opportunities: Array(11).fill({}) }),
    ])
      expect(
        (await handleMerchantContactLookup(request(body), { lookup })).status,
      ).toBe(400);
    expect(
      (
        await handleMerchantContactLookup(
          request(JSON.stringify({ opportunities: Array(10).fill({}) })),
          { lookup },
        )
      ).status,
    ).toBe(200);
    expect(lookup).toHaveBeenCalledOnce();
  });
  it("uses a bounded merchant-specific thirty-per-minute request budget", async () => {
    vi.useFakeTimers();
    const lookup = vi.fn(async () => ({ results: [] }));
    const headers = { "x-forwarded-for": "192.0.2.240" };
    for (let i = 0; i < 30; i++)
      expect(
        (
          await handleMerchantContactLookup(
            request('{"opportunities":[]}', headers),
            { lookup },
          )
        ).status,
      ).toBe(200);
    const limited = await handleMerchantContactLookup(
      request('{"opportunities":[]}', headers),
      { lookup },
    );
    expect(limited.status).toBe(429);
    expect(await limited.json()).toMatchObject({
      code: "MERCHANT_CONTACTS_RATE_LIMITED",
    });
    await vi.advanceTimersByTimeAsync(60_001);
    expect(
      (
        await handleMerchantContactLookup(
          request('{"opportunities":[]}', headers),
          { lookup },
        )
      ).status,
    ).toBe(200);
    expect(lookup).toHaveBeenCalledTimes(31);
  });
  it("ends the whole request after 55 seconds even if the lookup ignores cancellation", async () => {
    vi.useFakeTimers();
    let received: AbortSignal | undefined;
    const pending = handleMerchantContactLookup(
      request('{"opportunities":[]}'),
      {
        lookup: async (_input, signal) => {
          received = signal;
          return new Promise(() => {});
        },
      },
    );
    await vi.advanceTimersByTimeAsync(54_999);
    expect(received?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const result = await pending;
    expect(result.status).toBe(504);
    expect(received?.aborted).toBe(true);
    expect(await result.json()).toMatchObject({
      code: "MERCHANT_CONTACTS_DEADLINE_EXCEEDED",
    });
  });
  it("returns validation and generic upstream failures without provider payloads", async () => {
    for (const [message, status, code] of [
      [
        "MERCHANT_CONTACTS_INPUT_INVALID",
        400,
        "MERCHANT_CONTACTS_INPUT_INVALID",
      ],
      ["QA_PRIVATE_PROVIDER_DETAIL", 502, "MERCHANT_CONTACTS_UNAVAILABLE"],
      [
        "MERCHANT_CONTACTS_CAPACITY_LIMITED",
        503,
        "MERCHANT_CONTACTS_CAPACITY_LIMITED",
      ],
    ] as const) {
      const result = await handleMerchantContactLookup(
        request('{"opportunities":[]}'),
        {
          lookup: async () => {
            throw new Error(message);
          },
        },
      );
      expect(result.status).toBe(status);
      const body = await result.json();
      expect(body).toMatchObject({ code });
      expect(JSON.stringify(body)).not.toContain("QA_PRIVATE_PROVIDER_DETAIL");
    }
  });
});
