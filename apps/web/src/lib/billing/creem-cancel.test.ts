import { describe, expect, it, vi } from "vitest";

import { createCreemCancelPort } from "./creem-cancel";
import type { CreemRuntimeConfig } from "./creem-runtime";

const config: CreemRuntimeConfig = {
  environment: "live",
  apiKey: "creem_live_fake",
  webhookSecret: "whsec_fake",
  apiBase: "https://api.creem.io/v1",
};

describe("createCreemCancelPort", () => {
  it("cancels immediately on the active provider with a server-only key", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 })) as unknown as typeof fetch;
    await createCreemCancelPort(config, fetchMock).cancel("sub_test_1");
    const [url, init] = vi.mocked(fetchMock).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.creem.io/v1/subscriptions/sub_test_1/cancel");
    expect(JSON.parse(String(init.body))).toEqual({ mode: "immediate" });
    const headers = init.headers as Record<string, string>;
    expect(headers["x-api-key"]).toBe(config.apiKey);
  });

  it("rejects an invalid subscription id without a request", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 })) as unknown as typeof fetch;
    await expect(
      createCreemCancelPort(config, fetchMock).cancel("bad_id"),
    ).rejects.toThrowError("CANCEL_SUBSCRIPTION_INVALID_ID");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
