/**
 * Server-side CREEM hosted checkout creation.
 *
 * The browser never sends a product ID, price, organization or entitlement.
 * The server resolves the product from `billing_plans` and carries only the
 * opaque checkout reference in request_id and metadata.
 */

import { request as httpsRequest } from "node:https";

import type { CreemRuntimeConfig } from "./creem-runtime";

export class CreemCheckoutError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "CreemCheckoutError";
  }
}

export type CreemCheckoutInput = Readonly<{
  productId: string;
  checkoutRef: string;
  successUrl: string;
}>;

export type CreemCheckoutSession = Readonly<{
  checkoutUrl: string;
  checkoutId: string | null;
}>;

const PRODUCT_ID = /^prod_[A-Za-z0-9_-]+$/;
const CHECKOUT_REF = /^pci_[0-9a-f]{32}$/;

/**
 * Some Node runtimes (notably local dev on macOS behind a proxy) fail CREEM
 * TLS with undici `fetch` while the native https client succeeds. The provider
 * call is single-use, so a native-client fallback is safe and keeps checkout
 * available locally without changing the payload or secrets.
 */
function postCheckoutViaHttps(
  url: string,
  headers: Record<string, string>,
  body: string,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const request = httpsRequest(
      url,
      {
        method: "POST",
        headers: {
          ...headers,
          "Content-Length": String(Buffer.byteLength(body)),
        },
        timeout: 30_000,
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () =>
          resolve(
            new Response(Buffer.concat(chunks).toString("utf8"), {
              status: response.statusCode ?? 502,
              headers: { "content-type": "application/json" },
            }),
          ),
        );
      },
    );
    request.on("timeout", () => request.destroy(new Error("TIMEOUT")));
    request.on("error", reject);
    request.write(body);
    request.end();
  });
}

export async function createCreemCheckout(
  config: CreemRuntimeConfig,
  input: CreemCheckoutInput,
  fetchImpl: typeof fetch = fetch,
): Promise<CreemCheckoutSession> {
  if (!PRODUCT_ID.test(input.productId))
    throw new CreemCheckoutError("CREEM_PRODUCT_ID_INVALID");
  if (!CHECKOUT_REF.test(input.checkoutRef))
    throw new CreemCheckoutError("CREEM_CHECKOUT_REF_INVALID");
  if (!input.successUrl.startsWith("https://"))
    throw new CreemCheckoutError("CREEM_SUCCESS_URL_INVALID");

  const url = `${config.apiBase}/checkouts`;
  const headers = {
    "x-api-key": config.apiKey,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  const body = JSON.stringify({
    product_id: input.productId,
    request_id: input.checkoutRef,
    units: 1,
    success_url: input.successUrl,
    metadata: { checkoutRef: input.checkoutRef },
  });

  let response: Response | undefined;
  let lastError: unknown;
  try {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        response = await fetchImpl(url, {
          method: "POST",
          headers,
          body,
          cache: "no-store",
          signal: AbortSignal.timeout(30_000),
        });
        break;
      } catch (error) {
        lastError = error;
        if (attempt < 3)
          await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
      }
    }
    if (!response) throw lastError ?? new Error("TRANSPORT_FAILED");
  } catch {
    if (fetchImpl !== fetch)
      throw new CreemCheckoutError("CREEM_CHECKOUT_REQUEST_FAILED");
    try {
      response = await postCheckoutViaHttps(url, headers, body);
    } catch {
      throw new CreemCheckoutError("CREEM_CHECKOUT_REQUEST_FAILED");
    }
  }
  if (!response) throw new CreemCheckoutError("CREEM_CHECKOUT_REQUEST_FAILED");
  if (!response.ok) throw new CreemCheckoutError("CREEM_CHECKOUT_FAILED");

  let parsedBody: unknown;
  try {
    parsedBody = await response.json();
  } catch {
    throw new CreemCheckoutError("CREEM_CHECKOUT_RESPONSE_INVALID");
  }
  const payload = parsedBody as Record<string, unknown>;
  const checkoutUrl = payload.checkout_url;
  if (typeof checkoutUrl !== "string" || !checkoutUrl.startsWith("https://"))
    throw new CreemCheckoutError("CREEM_CHECKOUT_URL_MISSING");
  return {
    checkoutUrl,
    checkoutId:
      typeof payload.id === "string" && payload.id.startsWith("ch_")
        ? payload.id
        : null,
  };
}
