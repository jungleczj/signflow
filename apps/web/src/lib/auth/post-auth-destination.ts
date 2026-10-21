import { readSafeLoginDestination } from "./passwordless-login";

export function resolvePostAuthDestination(
  input: Readonly<{
    requestedPath: string | null;
  }>,
): string {
  return readSafeLoginDestination(input.requestedPath);
}
