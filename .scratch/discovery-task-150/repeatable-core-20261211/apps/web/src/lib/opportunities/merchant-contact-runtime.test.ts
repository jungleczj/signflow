import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createMerchantContactRuntime,
  requestMerchantSourceJson,
} from "./merchant-contact-runtime";
import { MERCHANT_USER_AGENT } from "./merchant-site-reader";

const input = {
  id: "qa-opportunity",
  organizationId: "qa-tenant",
  businessName: "QA Project",
  address: "QA Project Name",
  evidence: [
    { sourceKey: "austin.construction_permits.commercial", recordId: "123" },
  ],
};
const source = {
  project_id: "123",
  permit_location: "QA Juniper Coffee",
  description: "New tenant finish out for QA Juniper Coffee",
  original_address1: "100 Main St",
  original_city: "AUSTIN",
  original_state: "TX",
  original_zip: "78701",
};
const place = {
  type: "node",
  id: 1234,
  tags: {
    name: "QA Juniper Coffee",
    "addr:housenumber": "100",
    "addr:street": "Main Street",
    "addr:city": "Austin",
    "addr:postcode": "78701",
    website: "https://merchant.example.com/",
    phone: "512-555-0100",
  },
};
const html = `<script type="application/ld+json">${JSON.stringify({ "@type": "LocalBusiness", name: "QA Juniper Coffee", address: { streetAddress: "100 Main Street", addressLocality: "Austin", postalCode: "78701" }, telephone: "512-555-0100" })}</script>`;
const municipal =
  "https://data.austintexas.gov/resource/3syk-w9eu.json?$limit=1";
const directory = "https://maps.vk.com/osm/tools/overpass/api/interpreter";
const signal = () => new AbortController().signal;
function fixtures() {
  const fetch = vi.fn<typeof globalThis.fetch>(async (url) =>
    Response.json(
      String(url).includes("data.austintexas.gov")
        ? [source]
        : { elements: [place] },
    ),
  );
  const readWebsite = vi.fn(async (url: string) => ({
    state: "READY" as const,
    html,
    url,
  }));
  return { fetch, readWebsite };
}
afterEach(() => vi.useRealTimers());

describe("merchant source transport", () => {
  it("permits only the existing CO and Texas tax gov endpoints with the same JSON bounds", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json([]));
    for (const url of [
      "https://data.austintexas.gov/resource/f9mz-m6dy.json?$limit=1",
      "https://data.texas.gov/resource/3kx8-uryv.json?$limit=1",
    ]) {
      expect(
        await requestMerchantSourceJson(url, undefined, signal(), fetch),
      ).toEqual({ status: 200, body: [] });
    }
    for (const url of [
      "https://data.texas.gov/resource/other.json",
      "https://data.austintexas.gov/resource/3kx8-uryv.json",
      "https://data.texas.gov/resource/f9mz-m6dy.json",
    ])
      await expect(
        requestMerchantSourceJson(url, undefined, signal(), fetch),
      ).rejects.toThrow("MERCHANT_SOURCE_URL_DENIED");
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("only requests fixed municipal/directory endpoints with identified, nonredirecting JSON requests", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ fixture: true }),
    );
    for (const [url, body] of [
      [municipal, undefined],
      ["https://data.austintexas.gov/resource/8wgz-z8nv.json", undefined],
      [directory, "data=fixture"],
    ] as const) {
      expect(
        await requestMerchantSourceJson(url, body, signal(), fetch),
      ).toEqual({ status: 200, body: { fixture: true } });
    }
    expect(fetch.mock.calls[0]?.[1]).toMatchObject({
      method: "GET",
      redirect: "error",
      cache: "no-store",
      headers: {
        "user-agent": MERCHANT_USER_AGENT,
        accept: "application/json",
      },
    });
    expect(fetch.mock.calls[2]?.[1]).toMatchObject({
      method: "POST",
      body: "data=fixture",
      headers: { "content-type": "application/x-www-form-urlencoded" },
    });
    for (const [url, body] of [
      ["https://example.com/resource/3syk-w9eu.json", undefined],
      ["https://data.austintexas.gov/resource/other.json", undefined],
      ["https://data.austintexas.gov/resource/3syk-w9eu.json", "data=x"],
      ["https://user@data.austintexas.gov/resource/3syk-w9eu.json", undefined],
      [
        "https://maps.vk.com/osm/tools/overpass/api/interpreter?redirect=x",
        "data=x",
      ],
      [directory, undefined],
    ] as const)
      await expect(
        requestMerchantSourceJson(url, body, signal(), fetch),
      ).rejects.toThrow("MERCHANT_SOURCE_URL_DENIED");
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("bounds declared/streamed source bytes and rejects non-JSON responses", async () => {
    for (const response of [
      new Response("{}", {
        headers: {
          "content-type": "application/json",
          "content-length": "2097153",
        },
      }),
      new Response('"' + "x".repeat(2_097_152) + '"', {
        headers: { "content-type": "application/json" },
      }),
      new Response("<html>provider detail</html>", {
        headers: { "content-type": "text/html" },
      }),
    ]) {
      await expect(
        requestMerchantSourceJson(
          municipal,
          undefined,
          signal(),
          async () => response,
        ),
      ).rejects.toThrow();
    }
    expect(
      await requestMerchantSourceJson(
        municipal,
        undefined,
        signal(),
        async () => new Response("private provider detail", { status: 503 }),
      ),
    ).toEqual({ status: 503, body: null });
  });

  it.each([
    [municipal, undefined, 8_000],
    [directory, "data=x", 20_000],
  ] as const)(
    "ends a nonresponsive source at its deadline: %s",
    async (url, body, deadline) => {
      vi.useFakeTimers();
      const pending = requestMerchantSourceJson(
        url,
        body,
        signal(),
        async () => new Promise<Response>(() => {}),
      );
      const assertion = expect(pending).rejects.toThrow();
      await vi.advanceTimersByTimeAsync(deadline);
      await assertion;
    },
  );
});

describe("merchant runtime cache", () => {
  it("runs real enrichment, coalesces identical pending commands and does not expose the tenant key", async () => {
    const deps = fixtures();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fetch = vi.fn<typeof globalThis.fetch>(async (url, init) => {
      await gate;
      return deps.fetch(url, init);
    });
    const runtime = createMerchantContactRuntime({ ...deps, fetch });
    const first = runtime.lookup([input], signal());
    const second = runtime.lookup([input], signal());
    release();
    const [a, b] = await Promise.all([first, second]);
    expect(a.results[0]).toMatchObject({
      state: "BUSINESS_CHANNEL",
      merchantName: "QA Juniper Coffee",
    });
    expect(b).toEqual(a);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(deps.readWebsite).toHaveBeenCalledOnce();
    expect(JSON.stringify(a)).not.toContain("qa-tenant");
    await runtime.lookup([input], signal());
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("hashes the complete command, isolating tenant and changed opportunity/source inputs", async () => {
    const deps = fixtures();
    const runtime = createMerchantContactRuntime(deps);
    for (const value of [
      input,
      { ...input, organizationId: "qa-tenant-other" },
      { ...input, businessName: "QA Other Project" },
      {
        ...input,
        evidence: [
          ...input.evidence,
          { sourceKey: "qa.other", recordId: "456" },
        ],
      },
    ])
      await runtime.lookup([value], signal());
    expect(deps.fetch).toHaveBeenCalledTimes(8);
  });

  it("expires matched results after six hours and uncertain/source failure results after thirty seconds", async () => {
    let at = Date.parse("2026-12-03T00:00:00Z");
    const deps = fixtures();
    const runtime = createMerchantContactRuntime({
      ...deps,
      now: () => new Date(at),
    });
    await runtime.lookup([input], signal());
    at += 6 * 60 * 60 * 1000 - 1;
    await runtime.lookup([input], signal());
    expect(deps.fetch).toHaveBeenCalledTimes(2);
    at += 2;
    await runtime.lookup([input], signal());
    expect(deps.fetch).toHaveBeenCalledTimes(4);
    const failedFetch = vi.fn<typeof globalThis.fetch>(
      async () => new Response(null, { status: 503 }),
    );
    const failed = createMerchantContactRuntime({
      ...deps,
      fetch: failedFetch,
      now: () => new Date(at),
    });
    expect((await failed.lookup([input], signal())).results[0]?.state).toBe(
      "SOURCE_UNAVAILABLE",
    );
    at += 29_999;
    await failed.lookup([input], signal());
    expect(failedFetch).toHaveBeenCalledOnce();
    at += 2;
    await failed.lookup([input], signal());
    expect(failedFetch).toHaveBeenCalledTimes(2);
  });

  it("evicts settled cache entries after 200 distinct commands", async () => {
    const deps = fixtures();
    const runtime = createMerchantContactRuntime(deps);
    for (let index = 0; index < 201; index++)
      await runtime.lookup([{ ...input, id: `qa-${index}` }], signal());
    await runtime.lookup([{ ...input, id: "qa-200" }], signal());
    expect(deps.fetch).toHaveBeenCalledTimes(402);
    await runtime.lookup([{ ...input, id: "qa-0" }], signal());
    expect(deps.fetch).toHaveBeenCalledTimes(404);
  });

  it("cancels only one coalesced waiter and rejects oversized batches before source I/O", async () => {
    const deps = fixtures();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fetch = vi.fn<typeof globalThis.fetch>(async (url, init) => {
      await gate;
      return deps.fetch(url, init);
    });
    const runtime = createMerchantContactRuntime({ ...deps, fetch });
    const controller = new AbortController();
    const first = runtime.lookup([input], controller.signal);
    const rejection = expect(first).rejects.toThrow();
    const second = runtime.lookup([input], signal());
    controller.abort();
    await rejection;
    release();
    expect((await second).results[0]?.state).toBe("BUSINESS_CHANNEL");
    await expect(
      runtime.lookup(Array(11).fill(input), signal()),
    ).rejects.toThrow("MERCHANT_CONTACTS_INPUT_INVALID");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("starts fresh work when the final waiter cancels immediately before a retry", async () => {
    const deps = fixtures();
    let calls = 0;
    const fetch = vi.fn<typeof globalThis.fetch>(async (url, init) => {
      if (++calls === 1) return new Promise<Response>(() => {});
      return deps.fetch(url, init);
    });
    const runtime = createMerchantContactRuntime({ ...deps, fetch });
    const controller = new AbortController();
    const cancelled = runtime.lookup([input], controller.signal);
    const rejection = expect(cancelled).rejects.toThrow();
    controller.abort();
    await rejection;
    const retry = runtime.lookup([input], signal());
    expect((await retry).results[0]?.state).toBe("BUSINESS_CHANNEL");
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("bounds pending entries too and releases their capacity when all callers cancel", async () => {
    const deps = fixtures();
    const fetch = vi.fn<typeof globalThis.fetch>(
      async () => new Promise<Response>(() => {}),
    );
    const runtime = createMerchantContactRuntime({ ...deps, fetch });
    const controllers = Array.from(
      { length: 200 },
      () => new AbortController(),
    );
    const pending = controllers.map((controller, index) =>
      runtime
        .lookup([{ ...input, id: `qa-pending-${index}` }], controller.signal)
        .catch(() => null),
    );
    await expect(
      runtime.lookup([{ ...input, id: "qa-over-capacity" }], signal()),
    ).rejects.toThrow("MERCHANT_CONTACTS_CAPACITY_LIMITED");
    expect(fetch).toHaveBeenCalledTimes(200);
    controllers.forEach((controller) => controller.abort());
    await Promise.all(pending);
    fetch.mockImplementation(deps.fetch);
    expect((await runtime.lookup([input], signal())).results[0]?.state).toBe(
      "BUSINESS_CHANNEL",
    );
  });
});
