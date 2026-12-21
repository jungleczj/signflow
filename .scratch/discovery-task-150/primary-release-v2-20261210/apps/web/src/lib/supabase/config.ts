export type SupabasePublicConfig = Readonly<{
  url: string;
  publishableKey: string;
}>;

type SupabasePublicEnvironment = Readonly<Record<string, string | undefined>>;

export class SupabasePublicConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SupabasePublicConfigurationError";
  }
}

export function readSupabasePublicConfig(
  environment: SupabasePublicEnvironment = {
    // Keep direct property reads so Next.js can inline browser-safe public values
    // into Client Component bundles at build time.
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  },
): SupabasePublicConfig {
  const url = environment.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey =
    environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url) {
    throw new SupabasePublicConfigurationError(
      "NEXT_PUBLIC_SUPABASE_URL must be configured.",
    );
  }
  if (!isHttpUrlWithoutCredentials(url)) {
    throw new SupabasePublicConfigurationError(
      "NEXT_PUBLIC_SUPABASE_URL must be an HTTP(S) URL without credentials.",
    );
  }
  if (!publishableKey) {
    throw new SupabasePublicConfigurationError(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be configured.",
    );
  }
  if (isSecretKey(publishableKey)) {
    throw new SupabasePublicConfigurationError(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must not contain a secret or service-role key.",
    );
  }

  return { url, publishableKey };
}

function isHttpUrlWithoutCredentials(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      url.username === "" &&
      url.password === ""
    );
  } catch {
    return false;
  }
}

function isSecretKey(value: string): boolean {
  const normalized = value.toLocaleLowerCase("en-US");
  return (
    normalized.startsWith("sb_secret_") || normalized.includes("service_role")
  );
}
