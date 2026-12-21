/**
 * Sandbox-only Paddle Billing configuration.
 *
 * Secret and client values are read exclusively on the server. Nothing in this
 * module is imported by a Client Component, so credentials never reach the
 * browser bundle. ADR-0003: card data never enters SignFlow; sandbox and live
 * use separate credentials.
 *
 * Note: there is intentionally no price ID here. Plan price IDs are the
 * authoritative data in `app.billing_plans` and are resolved server-side per
 * plan key (see plan-catalog.ts). Keeping a price ID in the environment would
 * create a second, drifting source of truth, so checkout and the webhook both
 * rely on the database value written into paddle_purchase_intents.
 */

export type PaddleSandboxConfig = Readonly<{
  clientToken: string;
  webhookSecret: string;
  apiKey: string | null;
}>;

export class PaddleConfigurationError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "PaddleConfigurationError";
  }
}

type Environment = Readonly<Record<string, string | undefined>>;

function prefixed(value: string | undefined, prefix: string): boolean {
  return typeof value === "string" && value.startsWith(prefix);
}

/**
 * Read sandbox credentials. `clientToken` drives the overlay checkout;
 * `webhookSecret` verifies Paddle-Signature. `apiKey` (server-side, optional)
 * is accepted only when it carries a sandbox key shape so a live key can never
 * be used through this path. The checkout price ID comes from the database
 * catalog, never from this configuration.
 */
export function readPaddleSandboxConfig(
  environment: Environment = {
    PADDLE_SANDBOX_CLIENT_TOKEN: process.env.PADDLE_SANDBOX_CLIENT_TOKEN,
    PADDLE_SANDBOX_WEBHOOK_SECRET: process.env.PADDLE_SANDBOX_WEBHOOK_SECRET,
    PADDLE_SANDBOX_API_KEY: process.env.PADDLE_SANDBOX_API_KEY,
  },
): PaddleSandboxConfig {
  const clientToken = environment.PADDLE_SANDBOX_CLIENT_TOKEN?.trim();
  const webhookSecret = environment.PADDLE_SANDBOX_WEBHOOK_SECRET?.trim();
  const apiKey = environment.PADDLE_SANDBOX_API_KEY?.trim() || null;

  if (!clientToken || !webhookSecret)
    throw new PaddleConfigurationError("PADDLE_SANDBOX_CONFIG_MISSING");
  if (!prefixed(clientToken, "test_"))
    throw new PaddleConfigurationError("PADDLE_SANDBOX_CLIENT_TOKEN_INVALID");
  if (!prefixed(webhookSecret, "pdl_ntfset_"))
    throw new PaddleConfigurationError("PADDLE_SANDBOX_WEBHOOK_SECRET_INVALID");
  if (apiKey && /(^|_)live(_|$)/i.test(apiKey))
    throw new PaddleConfigurationError("PADDLE_LIVE_KEY_NOT_ALLOWED");

  return { clientToken, webhookSecret, apiKey };
}
