import { describe, expect, it, vi } from "vitest";
import { handlePermitContactLookup } from "./permit-contact-http";

let requestNumber = 0;
function request(body: string, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/permit-contacts", {
    method: "POST",
    headers: {
      origin: "http://localhost",
      "content-type": "application/json",
      "x-forwarded-for": `192.0.2.${++requestNumber}`,
      ...headers,
    },
    body,
  });
}
describe("public permit-contact HTTP", () => {
  it("passes a bounded public record lookup and returns its result without tenant writes", async () => {
    const lookup = vi.fn(async () => ({ results: [] }));
    const response = await handlePermitContactLookup(
      request('{"opportunities":[]}'),
      { lookup },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ results: [] });
    expect(lookup).toHaveBeenCalledOnce();
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
  it("rejects cross-origin and non-JSON requests before calling the provider", async () => {
    const lookup = vi.fn();
    expect(
      (
        await handlePermitContactLookup(
          request("{}", { origin: "https://example.com" }),
          { lookup },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await handlePermitContactLookup(
          request("{}", { "content-type": "text/plain" }),
          { lookup },
        )
      ).status,
    ).toBe(415);
    expect(lookup).not.toHaveBeenCalled();
  });
  it("bounds streamed input, malformed JSON and opportunity count", async () => {
    const lookup = vi.fn();
    expect(
      (await handlePermitContactLookup(request("x".repeat(65537)), { lookup }))
        .status,
    ).toBe(413);
    for (const value of [
      "bad-json",
      "{}",
      JSON.stringify({ opportunities: Array(21).fill({}) }),
    ])
      expect(
        (await handlePermitContactLookup(request(value), { lookup })).status,
      ).toBe(400);
    expect(lookup).not.toHaveBeenCalled();
  });
  it("reports domain validation without exposing provider response details", async () => {
    for (const [message, status, code] of [
      ["PERMIT_CONTACTS_INPUT_INVALID", 400, "PERMIT_CONTACTS_INPUT_INVALID"],
      ["PRIVATE_PROVIDER_PAYLOAD", 502, "PERMIT_CONTACTS_UNAVAILABLE"],
    ] as const) {
      const response = await handlePermitContactLookup(
        request('{"opportunities":[]}'),
        {
          lookup: async () => {
            throw new Error(message);
          },
        },
      );
      expect(response.status).toBe(status);
      expect(await response.json()).toMatchObject({ code });
    }
  });
});
