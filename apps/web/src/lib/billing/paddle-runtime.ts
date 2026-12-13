/**
 * Paddle runtime selection.
 *
 * Two layers:
 *   1. `PADDLE_ENVIRONMENT` is the deployment default from a Vercel env var.
 *   2. `app.billing_runtime_settings.paddle_environment` can override it at
 *      runtime, so switching sandbox <-> live is a single DB row change with
 *      no redeploy. Both credential sets must already be deployed.
 *
 * Secrets are server-only and never bundled to the browser.
 */

import { PaddleConfigurationError } from "./paddle-config";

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

const CACHE_MS = 30_000;
let cachedEnvironment: PaddleEnvironment | null = null;
let cachedAt = 0;

/**
 * Resolve the effective environment. A malformed or unavailable DB override
 * falls back to the deployment default; the short cache keeps this off the
 * hot path without making a bad row permanent.
 */
export async function getPaddleEnvironment(): Promise<PaddleEnvironment> {
  const now = Date.now();
  if (cachedEnvironment && now - cachedAt < CACHE_MS) return cachedEnvironment;

  let selected = PADDLE_ENVIRONMENT;
  try {
    // Loaded lazily so importing this module in a non-server test context
    // does not pull in the server-only admin client.
    const { createAppAdminSupabaseClient } = await import("../supabase/app-admin");
    const admin = createAppAdminSupabaseClient();
    const { data } = await admin
      .from("billing_runtime_settings")
      .select("value")
      .eq("key", "paddle_environment")
      .maybeSingle();
    if (data?.value === "sandbox" || data?.value === "live")
      selected = data.value;
  } catch {
    // No override table yet (pre-migration) or DB unavailable: keep default.
  }

  cachedEnvironment = selected;
  cachedAt = now;
  return selected;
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
