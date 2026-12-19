/**
 * Runtime billing mode selection.
 *
 * `app.billing_runtime_settings` holds exactly one `billing_mode` row whose
 * value is one of four allow-listed modes: paddle_sandbox | paddle_live |
 * creem_sandbox | creem_live. The active provider and the sandbox/live label
 * are parsed from that SAME value, so a switch can never leave the two
 * disagreeing (the failure mode of two independent setting rows).
 *
 * The row is read on every call (no cache), so a database edit takes effect
 * immediately without a redeploy. A malformed or unavailable row falls back
 * to the deployment default independently for each half; it never silently
 * selects a different provider.
 */

export const PAYMENT_PROVIDERS = ["paddle", "creem"] as const;
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number];

export const BILLING_ENVIRONMENTS = ["sandbox", "live"] as const;
export type BillingEnvironment = (typeof BILLING_ENVIRONMENTS)[number];

export type BillingMode = Readonly<{
  provider: PaymentProvider;
  environment: BillingEnvironment;
}>;

const MODE_VALUES = {
  paddle_sandbox: { provider: "paddle", environment: "sandbox" },
  paddle_live: { provider: "paddle", environment: "live" },
  creem_sandbox: { provider: "creem", environment: "sandbox" },
  creem_live: { provider: "creem", environment: "live" },
} as const satisfies Record<string, BillingMode>;

function parseBillingMode(value: unknown): BillingMode | null {
  if (typeof value !== "string") return null;
  return MODE_VALUES[value as keyof typeof MODE_VALUES] ?? null;
}

/** Deployment defaults used before/without a database row. */
export function defaultBillingMode(
  environment: Record<string, string | undefined> = process.env,
): BillingMode {
  return {
    provider:
      environment.BILLING_PROVIDER?.trim().toLowerCase() === "creem"
        ? "creem"
        : "paddle",
    environment:
      environment.PADDLE_ENVIRONMENT?.trim().toLowerCase() === "live"
        ? "live"
        : "sandbox",
  };
}

export function defaultPaymentProvider(
  environment: Record<string, string | undefined> = process.env,
): PaymentProvider {
  return defaultBillingMode(environment).provider;
}

/**
 * Read and parse the single billing_mode row. Shared by the provider and
 * environment getters so both halves come from the same stored value.
 */
export async function readBillingMode(
  environment: Record<string, string | undefined> = process.env,
): Promise<BillingMode> {
  const fallback = defaultBillingMode(environment);
  try {
    // Lazy import keeps this module usable in non-server tests.
    const { createAppAdminSupabaseClient } = await import(
      "../supabase/app-admin"
    );
    const admin = createAppAdminSupabaseClient();
    const { data } = await admin
      .from("billing_runtime_settings")
      .select("value")
      .eq("key", "billing_mode")
      .maybeSingle();
    return parseBillingMode(data?.value) ?? fallback;
  } catch {
    return fallback;
  }
}

/** Effective provider for this request. */
export async function getPaymentProvider(
  environment: Record<string, string | undefined> = process.env,
): Promise<PaymentProvider> {
  return (await readBillingMode(environment)).provider;
}

/** Effective sandbox/live label for this request, from the same mode row. */
export async function getBillingEnvironment(
  environment: Record<string, string | undefined> = process.env,
): Promise<BillingEnvironment> {
  return (await readBillingMode(environment)).environment;
}
