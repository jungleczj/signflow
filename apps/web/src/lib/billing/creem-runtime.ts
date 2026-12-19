/**
 * Server-only CREEM credentials. The active sandbox/live label is the same
 * database-controlled label used by Paddle; only credentials and API base URLs
 * differ between vendors. No value from this module reaches the browser.
 */

import { getPaddleEnvironment, type PaddleEnvironment } from "./paddle-runtime";

export class CreemConfigurationError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "CreemConfigurationError";
  }
}

export type CreemRuntimeConfig = Readonly<{
  environment: PaddleEnvironment;
  apiKey: string;
  webhookSecret: string;
  apiBase: string;
}>;

export function creemApiBase(environment: PaddleEnvironment): string {
  return environment === "live"
    ? "https://api.creem.io/v1"
    : "https://test-api.creem.io/v1";
}

/** Read credentials for the effective CREEM environment. */
export async function readCreemRuntimeConfig(
  environment: Record<string, string | undefined> = process.env,
): Promise<CreemRuntimeConfig> {
  const selected = await getPaddleEnvironment();
  const prefix = selected === "live" ? "CREEM_LIVE_" : "CREEM_SANDBOX_";
  const apiKey = environment[`${prefix}API_KEY`]?.trim();
  const webhookSecret = environment[`${prefix}WEBHOOK_SECRET`]?.trim();

  if (!apiKey || !webhookSecret)
    throw new CreemConfigurationError(
      selected === "live"
        ? "CREEM_LIVE_CONFIG_MISSING"
        : "CREEM_SANDBOX_CONFIG_MISSING",
    );
  if (selected === "sandbox") {
    if (!apiKey.startsWith("creem_test_"))
      throw new CreemConfigurationError("CREEM_SANDBOX_API_KEY_INVALID");
  } else if (!apiKey.startsWith("creem_") || apiKey.startsWith("creem_test_")) {
    throw new CreemConfigurationError("CREEM_LIVE_API_KEY_INVALID");
  }

  return {
    environment: selected,
    apiKey,
    webhookSecret,
    apiBase: creemApiBase(selected),
  };
}
