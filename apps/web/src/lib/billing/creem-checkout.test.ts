import { describe, expect, it, vi } from "vitest";

import { createCreemCheckout, CreemCheckoutError } from "./creem-checkout";
import type { CreemRuntimeConfig } from "./creem-runtime";

const config: CreemRuntimeConfig = {
  environment: "sandbox",
  apiKey: "creem_test_fake",
  webhookSecret: "whsec_fake",
  apiBase: "https://test-api.creem.io/v1",
};

const input = {
  productId: "prod_signflow_starter_monthly",
  checkoutRef: `pci_${"a".repeat(32)}`,
  successUrl: "https://signflow.cn/billing?billing_refresh=1",
};

describe("createCreemCheckout", () => {
  it("creates a hosted checkout server-side with only the opaque reference", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({ id: "ch_test_1", checkout_url: "https://creem.io/checkout/ch_test_1" }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ) as unknown as typeof fetch;

    const session = await createCreemCheckout(config, input, fetchMock);
    expect(session).toEqual({
      checkoutUrl: "https://creem.io/checkout/ch_test_1",
      checkoutId: "ch_test_1",
    });
    const [url, init] = vi.mocked(fetchMock).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://test-api.creem.io/v1/checkouts");
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({
      product_id: input.productId,
      request_id: input.checkoutRef,
      units: 1,
      metadata: { checkoutRef: input.checkoutRef },
    });
    expect(body).not.toHaveProperty("organization_id");
    expect(body).not.toHaveProperty("price");
  });

  it("fails closed when the provider returns no checkout URL", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ id: "ch_test_2" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    ) as unknown as typeof fetch;
    await expect(createCreemCheckout(config, input, fetchMock)).rejects.toThrowError(
      expect.objectContaining({ code: "CREEM_CHECKOUT_URL_MISSING" }),
    );
  });

  it("rejects a non-catalog product ID before any request", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    await expect(
      createCreemCheckout(config, { ...input, productId: "pri_other" }, fetchMock),
    ).rejects.toThrowError(CreemCheckoutError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
