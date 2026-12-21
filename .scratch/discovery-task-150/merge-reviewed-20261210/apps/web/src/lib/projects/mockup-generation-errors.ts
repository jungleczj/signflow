export function safeMockupDbCode(error: unknown): string {
  if (!error || typeof error !== "object") return "MOCKUP_DATABASE_FAILED";
  const value = error as { code?: unknown; message?: unknown };
  if (value.code === "PGRST202") return "MOCKUP_SCHEMA_NOT_DEPLOYED";
  return typeof value.message === "string" &&
    /^MOCKUP_[A-Z0-9_]{1,80}$/.test(value.message)
    ? value.message
    : "MOCKUP_DATABASE_FAILED";
}
