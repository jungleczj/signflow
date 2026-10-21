type OpportunityApiFailure = Readonly<{
  code?: unknown;
  resource?: unknown;
  [key: string]: unknown;
}>;

export function opportunityApiErrorDetail(
  failure: OpportunityApiFailure,
): string | null {
  const code = stableToken(failure.code);
  const resource = stableToken(failure.resource);
  if (!code) return null;
  return resource ? `${code} · ${resource}` : code;
}

function stableToken(value: unknown): string | null {
  return typeof value === "string" && /^[A-Za-z0-9_:-]+$/.test(value)
    ? value
    : null;
}
