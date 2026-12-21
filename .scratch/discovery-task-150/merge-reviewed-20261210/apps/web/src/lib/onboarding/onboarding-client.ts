import { readSafeLoginDestination } from "../auth/passwordless-login";

/** Bootstrap is the only write needed here; archive discovery loads on entry. */
export async function createWorkspace(
  input: Readonly<{ name: string; timezone: string; next: string | null }>,
  request: typeof fetch = fetch,
): Promise<{ ok: true; destination: string } | { ok: false; message: string }> {
  try {
    const response = await request("/api/onboarding", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ name: input.name, timezone: input.timezone }),
    });
    if (response.ok)
      return { ok: true, destination: readSafeLoginDestination(input.next) };
    const body = (await response.json().catch(() => null)) as {
      code?: string;
    } | null;
    return {
      ok: false,
      message: onboardingFailureMessage(response.status, body?.code),
    };
  } catch {
    return {
      ok: false,
      message:
        "Workspace setup could not be confirmed. Check your connection and retry; an existing workspace will be reused.",
    };
  }
}

export function onboardingFailureMessage(
  status: number,
  code: string | undefined,
): string {
  if (status === 401 || code === "AUTHENTICATION_REQUIRED") {
    return "Your session expired. Sign in, then retry.";
  }
  if (status === 400 || code === "ORGANIZATION_BOOTSTRAP_INVALID") {
    return "Enter a valid sign shop name, then retry.";
  }
  return "Workspace could not be created. Your sign-in is still valid; retry in a moment.";
}
