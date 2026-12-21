export type ServerSecretEnvironment = Readonly<
  Record<string, string | undefined>
>;

export function readSupabaseServerSecretConfig(
  environment: ServerSecretEnvironment = process.env,
): Readonly<{ url: string; secretKey: string }> {
  const url = environment.SUPABASE_URL?.trim();
  const secretKey = environment.SUPABASE_SECRET_KEY?.trim();
  if (!url || !isHttpUrlWithoutCredentials(url)) {
    throw new Error("SUPABASE_URL_INVALID");
  }
  if (!secretKey?.startsWith("sb_secret_")) {
    throw new Error("SUPABASE_SECRET_KEY_INVALID");
  }
  return { url, secretKey };
}

function isHttpUrlWithoutCredentials(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}
