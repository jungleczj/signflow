export function projectCreationFailureMessage(
  code: string,
  traceId: string | null,
): string {
  return `Project was not created (${code}). Your entries are still here. Trace ${traceId ?? "unavailable"}.`;
}
