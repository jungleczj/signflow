type CookieIdentity = Readonly<{ name: string; value: string }>;

const supabaseAuthCookie = /^sb-[a-z0-9]+-auth-token(?:\.\d+)?$/i;

export function shouldStartOpportunityPreview(
  cookies: readonly CookieIdentity[],
): boolean {
  return !cookies.some(
    ({ name, value }) => supabaseAuthCookie.test(name) && value.length > 0,
  );
}
