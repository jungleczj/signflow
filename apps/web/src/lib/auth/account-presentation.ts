export type AccountIdentity = Readonly<{
  email: string;
  name: string | null;
}>;

export function accountIdentityFromClaims(
  claims: Readonly<Record<string, unknown>> | null | undefined,
): AccountIdentity | null {
  const email = cleanText(claims?.email);
  if (!email) return null;
  const metadata = record(claims?.user_metadata);
  return Object.freeze({
    email,
    name: cleanText(metadata?.full_name) ?? cleanText(metadata?.name),
  });
}

function cleanText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
