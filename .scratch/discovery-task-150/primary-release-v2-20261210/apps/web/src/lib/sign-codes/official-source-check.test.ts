import { describe, expect, it, vi } from "vitest";

import { checkKnownOfficialSources } from "./official-source-check";

const html = (value: string) =>
  new Response(value, {
    status: 200,
    headers: { "content-type": "text/html" },
  });

describe("official source check", () => {
  it("checks Fort Worth municipal sources instead of substituting state sign law", async () => {
    const fetcher = vi.fn(async () => html("<p>Fort Worth sign permit</p>"));
    const result = await checkKnownOfficialSources(
      "US:TX:CITY:FORT_WORTH:GENERAL",
      fetcher as typeof fetch,
    );
    expect(result.outcome).toBe("PENDING_REVIEW");
    expect(result.sourceUrls).toHaveLength(2);
    expect(
      result.sourceUrls.some((url) => url.includes("fortworthtexas.gov")),
    ).toBe(true);
    expect(
      result.sourceUrls.some((url) => url.includes("codelibrary.amlegal.com")),
    ).toBe(true);
    expect(result.candidatePayload).toBeNull();
  });

  it("keeps extracted Fort Worth fields as an unpublished candidate", async () => {
    const fetcher = vi.fn(async (url: URL) =>
      html(
        url.hostname === "www.fortworthtexas.gov"
          ? "<h1>Sign permits</h1><p>City of Fort Worth sign permits are required for covered signs.</p>"
          : "<p>Attached signs may occupy no more than 10 percent of the facade with a cap of 500 square feet. Roof signs may extend no more than 4 feet above the roof.</p>",
      ),
    );
    const result = await checkKnownOfficialSources(
      "US:TX:CITY:FORT_WORTH:GENERAL",
      fetcher as typeof fetch,
    );
    expect(result.candidatePayload?.status).toBe("UNREVIEWED");
    expect(result.candidatePayload?.sourceSha256).toBe(result.sourceSha256);
    expect(result.candidatePayload?.fields.maxArea.excerpt).toContain(
      "10 percent",
    );
  });

  it("checks only catalogued HTTPS sources and records a review candidate", async () => {
    const fetcher = vi.fn(async () => html("<p>official source</p>"));
    const result = await checkKnownOfficialSources(
      "US:CA:FONTANA:GENERAL",
      fetcher as typeof fetch,
      new Date("2026-11-22T00:00:00Z"),
    );
    expect(fetcher).toHaveBeenCalledTimes(4);
    for (const [url, options] of fetcher.mock.calls as unknown as [
      URL,
      RequestInit,
    ][]) {
      expect(url.protocol).toBe("https:");
      expect(options.redirect).toBe("manual");
    }
    expect(result.outcome).toBe("PENDING_REVIEW");
    expect(result.sourceSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(result.allSourcesFetched).toBe(true);
    expect(result.nextCheckAt).toBe("2026-11-23T00:00:00.000Z");
  });

  it("never claims a published legal change from an unavailable source", async () => {
    const result = await checkKnownOfficialSources(
      "US:CA:FONTANA:GENERAL",
      vi.fn(async () => new Response(null, { status: 403 })) as typeof fetch,
    );
    expect(result).toMatchObject({
      outcome: "SOURCE_UNAVAILABLE",
      sourceSha256: null,
      allSourcesFetched: false,
      candidatePayload: null,
    });
  });

  it("follows a bounded same-host HTTPS move to the current official page", async () => {
    const fetcher = vi.fn(async (url: URL) =>
      url.searchParams.has("current")
        ? html("<p>Current official source</p>")
        : new Response(null, {
            status: 301,
            headers: { location: `${url.pathname}?current=1` },
          }),
    );
    const result = await checkKnownOfficialSources(
      "US:TX:CITY:FORT_WORTH:GENERAL",
      fetcher as typeof fetch,
    );
    expect(result.outcome).toBe("PENDING_REVIEW");
    expect(fetcher).toHaveBeenCalledTimes(4);
    expect(fetcher.mock.calls.every(([url]) => url.protocol === "https:")).toBe(
      true,
    );
  });

  it("does not follow an official source redirect to another host", async () => {
    const fetcher = vi.fn(
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: "https://unrelated.example/signs" },
        }),
    );
    const result = await checkKnownOfficialSources(
      "US:TX:CITY:FORT_WORTH:GENERAL",
      fetcher as typeof fetch,
    );
    expect(result.outcome).toBe("SOURCE_UNAVAILABLE");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("does not invent a source for an unknown jurisdiction", async () => {
    const fetcher = vi.fn();
    expect(
      await checkKnownOfficialSources(
        "US:XX:CITY:UNKNOWN:GENERAL",
        fetcher as typeof fetch,
      ),
    ).toMatchObject({ outcome: "NO_SOURCE_FOUND", sourceUrls: [] });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("does not pass off statewide advertising guidance as an unknown city's sign code", async () => {
    const fetcher = vi.fn(async () => html("<p>Texas statewide rule</p>"));
    const city = await checkKnownOfficialSources(
      "US:TX:CITY:ARLINGTON:GENERAL",
      fetcher as typeof fetch,
    );
    expect(city).toMatchObject({
      outcome: "NO_SOURCE_FOUND",
      sourceUrls: [],
      sourceSha256: null,
    });
    expect(fetcher).not.toHaveBeenCalled();
    const state = await checkKnownOfficialSources(
      "US:TX:STATE",
      fetcher as typeof fetch,
    );
    expect(state.sourceUrls.length).toBeGreaterThan(0);
    expect(state.outcome).toBe("PENDING_REVIEW");
  });

  it("marks a partial fetch as incomplete even when some bytes were hashed", async () => {
    let attempts = 0;
    const result = await checkKnownOfficialSources(
      "US:CA:FONTANA:GENERAL",
      vi.fn(async () =>
        ++attempts === 1
          ? html("<p>one source</p>")
          : new Response(null, { status: 403 }),
      ) as typeof fetch,
    );
    expect(result.sourceSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(result.allSourcesFetched).toBe(false);
    expect(result.outcome).toBe("SOURCE_UNAVAILABLE");
  });
});
