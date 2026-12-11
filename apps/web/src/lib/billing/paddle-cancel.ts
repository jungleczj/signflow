import "server-only";

/**
 * Server-only Paddle subscription cancellation port.
 *
 * The API key is read exclusively on the server and never reaches the browser
 * bundle. Only sandbox keys are accepted so a live key can never be used from
 * this path. Cancellation is immediate (effective_from=immediately): one click
 * in the UI cancels the subscription at Paddle with no portal login or email.
 */

export class PaddleCancelError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "PaddleCancelError";
  }
}

export type PaddleCancelPort = Readonly<{
  /** Immediately cancel the subscription at Paddle. Throws on any failure. */
  cancel: (subscriptionId: string) => Promise<void>;
}>;

const SUBSCRIPTION_ID = /^sub_[a-z\d]{26}$/;
const PADDLE_API = "https://sandbox-api.paddle.com";

function readKey(environment: Record<string, string | undefined>): string {
  const key = environment.PADDLE_SANDBOX_API_KEY?.trim();
  if (!key) throw new PaddleCancelError("PADDLE_API_KEY_MISSING");
  // Reject live keys (ADR-0003): sandbox operations only.
  if (/(^|_)live(_|$)/i.test(key))
    throw new PaddleCancelError("PADDLE_LIVE_KEY_NOT_ALLOWED");
  if (!key.startsWith("pdl_sdbx_apikey_"))
    throw new PaddleCancelError("PADDLE_API_KEY_INVALID");
  return key;
}

export function createPaddleCancelPort(
  environment: Record<string, string | undefined> = {
    PADDLE_SANDBOX_API_KEY: process.env.PADDLE_SANDBOX_API_KEY,
  },
  fetchImpl: typeof fetch = fetch,
): PaddleCancelPort {
  return {
    async cancel(subscriptionId) {
      if (!SUBSCRIPTION_ID.test(subscriptionId))
        throw new PaddleCancelError("CANCEL_SUBSCRIPTION_INVALID_ID");
      const key = readKey(environment);

      let response: Response;
      try {
        response = await fetchImpl(
          `${PADDLE_API}/subscriptions/${subscriptionId}/cancel`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${key}`,
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify({ effective_from: "immediately" }),
            cache: "no-store",
          },
        );
      } catch {
        throw new PaddleCancelError("CANCEL_REQUEST_FAILED");
      }

      if (response.ok) return;

      let providerCode = "UNKNOWN";
      try {
        const body = (await response.json()) as {
          error?: { code?: string; detail?: string };
        };
        providerCode = body?.error?.code ?? `HTTP_${response.status}`;
      } catch {
        providerCode = `HTTP_${response.status}`;
      }
      throw new PaddleCancelError(`CANCEL_FAILED:${providerCode}`);
    },
  };
}
