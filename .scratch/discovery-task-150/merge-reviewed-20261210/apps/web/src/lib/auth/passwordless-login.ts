export type MagicLinkGateway = Readonly<{
  signInWithOtp: (credentials: {
    email: string;
    options: {
      emailRedirectTo: string;
      shouldCreateUser: true;
    };
  }) => Promise<Readonly<{ error: Error | null }>>;
}>;

export type OAuthGateway = Readonly<{
  signInWithOAuth: (credentials: {
    provider: "google";
    options: {
      redirectTo: string;
      skipBrowserRedirect: true;
    };
  }) => Promise<
    Readonly<{
      data: Readonly<{ url: string | null }>;
      error: Error | null;
    }>
  >;
}>;

type LoginFailure = Readonly<{ ok: false; message: string }>;

export async function requestEmailMagicLink(
  input: Readonly<{ email: string; redirectTo: string }>,
  gateway: MagicLinkGateway,
): Promise<Readonly<{ ok: true; email: string }> | LoginFailure> {
  const email = input.email.trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    return { ok: false, message: "Enter a valid email address." };
  }

  const { error } = await gateway.signInWithOtp({
    email,
    options: {
      emailRedirectTo: input.redirectTo,
      shouldCreateUser: true,
    },
  });
  if (error) {
    return {
      ok: false,
      message: "We couldn't send the sign-in link. Please try again.",
    };
  }

  return { ok: true, email };
}

export async function startGoogleSignIn(
  input: Readonly<{ redirectTo: string }>,
  gateway: OAuthGateway,
): Promise<Readonly<{ ok: true; url: string }> | LoginFailure> {
  const { data, error } = await gateway.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: input.redirectTo,
      skipBrowserRedirect: true,
    },
  });
  if (error || !data.url) {
    return {
      ok: false,
      message: "Google sign-in is unavailable. Please try email instead.",
    };
  }

  return { ok: true, url: data.url };
}

export function buildOAuthCallbackUrl(
  origin: string,
  requestedPath: string | null,
): string {
  const callback = new URL("/auth/callback", origin);
  callback.searchParams.set("next", readSafeLoginDestination(requestedPath));
  return callback.toString();
}

export function readSafeLoginDestination(value: string | null): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  ) {
    return "/opportunities";
  }
  return value;
}
