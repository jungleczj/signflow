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
