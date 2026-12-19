/**
 * Paddle runtime selection.
 *
 * The effective sandbox/live label comes from the shared `billing_mode` row
 * via `getBillingEnvironment()`, the same single source that selects the
 * provider. A deployment env var is only the fallback before that row exists.
 * Both credential sets must already be deployed. Secrets are server-only and
 * never bundled to the browser.
 */

import { PaddleConfigurationError } from "./paddle-config";
import { getBillingEnvironment } from "./billing-provider";

export type PaddleEnvironment = "sandbox" | "live";

function readDefaultEnvironment(): PaddleEnvironment {
  const raw = process.env.PADDLE_ENVIRONMENT?.trim().toLowerCase();
  return raw === "live" ? "live" : "sandbox";
}

/** Deployment default. Kept synchronous for callers that only need a label. */
export const PADDLE_ENVIRONMENT: PaddleEnvironment = readDefaultEnvironment();

export function paddleApiBase(environment: PaddleEnvironment): string {
  return environment === "live"
    ? "https://api.paddle.com"
    : "https://sandbox-api.paddle.com";
}

/**
 * Resolve the effective environment from the same mode row as the provider.
 * There is deliberately no cache: a database edit takes effect on the next
 * request, and provider/environment can never come from different reads.
 */
export async function getPaddleEnvironment(): Promise<PaddleEnvironment> {
  return getBillingEnvironment();
}

export type PaddleRuntimeConfig = Readonly<{
  environment: PaddleEnvironment;
  clientToken: string;
  webhookSecret: string;
  apiKey: string | null;
  apiBase: string;
}>;

function prefixed(value: string | undefined, prefix: string): boolean {
  return typeof value === "string" && value.startsWith(prefix);
}

/** Read credentials for the effective Paddle environment. */
export async function readPaddleRuntimeConfig(
  environment: Record<string, string | undefined> = process.env,
): Promise<PaddleRuntimeConfig> {
  const selected = await getPaddleEnvironment();
  const prefix = selected === "live" ? "PADDLE_LIVE_" : "PADDLE_SANDBOX_";
  const clientToken = environment[`${prefix}CLIENT_TOKEN`]?.trim();
  const webhookSecret = environment[`${prefix}WEBHOOK_SECRET`]?.trim();
  const apiKey = environment[`${prefix}API_KEY`]?.trim() || null;

  if (!clientToken || !webhookSecret)
    throw new PaddleConfigurationError(
      selected === "live"
        ? "PADDLE_LIVE_CONFIG_MISSING"
        : "PADDLE_SANDBOX_CONFIG_MISSING",
    );
  if (selected === "sandbox") {
    if (!prefixed(clientToken, "test_"))
      throw new PaddleConfigurationError("PADDLE_SANDBOX_CLIENT_TOKEN_INVALID");
    if (!prefixed(webhookSecret, "pdl_ntfset_"))
      throw new PaddleConfigurationError(
        "PADDLE_SANDBOX_WEBHOOK_SECRET_INVALID",
      );
    if (apiKey && /(^|_)live(_|$)/i.test(apiKey))
      throw new PaddleConfigurationError("PADDLE_LIVE_KEY_NOT_ALLOWED");
  }

  return {
    environment: selected,
    clientToken,
    webhookSecret,
    apiKey,
    apiBase: paddleApiBase(selected),
  };
}
