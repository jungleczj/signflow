import { describe, expect, it, vi } from "vitest";

import { checkKnownOfficialSources } from "./official-source-check";

const html = (value: string) =>
  new Response(value, {
    status: 200,
    headers: { "content-type": "text/html" },
  });

describe("official source check", () => {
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
    });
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
