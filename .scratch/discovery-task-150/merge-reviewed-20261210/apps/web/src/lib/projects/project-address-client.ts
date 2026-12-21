import type {
  ProjectAddressSuggestion,
  ResolvedProjectAddress,
} from "./google-places-address";

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export class ProjectAddressClientError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly traceId: string | null,
  ) {
    super(code);
    this.name = "ProjectAddressClientError";
  }
}

export async function loadProjectAddressSuggestions(
  input: string,
  sessionToken: string,
  signal?: AbortSignal,
  fetchImpl: FetchLike = fetch,
): Promise<readonly ProjectAddressSuggestion[]> {
  const response = await postJson(
    "/api/project-addresses/autocomplete",
    { input, sessionToken },
    signal,
    fetchImpl,
  );
  const suggestions = response.body.suggestions;
  return Array.isArray(suggestions)
    ? suggestions.flatMap(parseSuggestion).slice(0, 5)
    : [];
}

export async function resolveProjectAddress(
  placeId: string,
  sessionToken: string,
  signal?: AbortSignal,
  fetchImpl: FetchLike = fetch,
): Promise<ResolvedProjectAddress> {
  const response = await postJson(
    "/api/project-addresses/resolve",
    { placeId, sessionToken },
    signal,
    fetchImpl,
  );
  const address = parseResolvedAddress(response.body.address);
  if (!address) {
    throw new ProjectAddressClientError(
      "PROJECT_ADDRESS_RESPONSE_INVALID",
      response.status,
      response.traceId,
    );
  }
  return address;
}

async function postJson(
  url: string,
  body: unknown,
  signal: AbortSignal | undefined,
  fetchImpl: FetchLike,
): Promise<Readonly<{
  status: number;
  traceId: string | null;
  body: Record<string, unknown>;
}>> {
  const response = await fetchImpl(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal,
  });
  const value: unknown = await response.json().catch(() => ({}));
  const parsed = record(value) ?? {};
  const traceId = text(parsed.traceId) || response.headers.get("x-trace-id");
  if (!response.ok) {
    throw new ProjectAddressClientError(
      text(parsed.code) || "PROJECT_ADDRESS_REQUEST_FAILED",
      response.status,
      traceId,
    );
  }
  return { status: response.status, traceId, body: parsed };
}

function parseSuggestion(value: unknown): ProjectAddressSuggestion[] {
  const suggestion = record(value);
  const placeId = text(suggestion?.placeId);
  const label = text(suggestion?.label);
  if (!placeId || !label) return [];
  return [{
    placeId,
    label,
    primaryText: text(suggestion?.primaryText) || label,
    secondaryText: text(suggestion?.secondaryText),
  }];
}

function parseResolvedAddress(value: unknown): ResolvedProjectAddress | null {
  const address = record(value);
  const latitude = finiteNumber(address?.latitude);
  const longitude = finiteNumber(address?.longitude);
  if (
    !address || !text(address.placeId) || !text(address.formattedAddress) ||
    !text(address.addressLine1) || !text(address.city) ||
    !/^[A-Z]{2}$/.test(text(address.region)) ||
    !/^\d{5}(?:-\d{4})?$/.test(text(address.postalCode)) ||
    address.countryCode !== "US" || latitude === null || longitude === null
  ) return null;
  return {
    placeId: text(address.placeId),
    formattedAddress: text(address.formattedAddress),
    addressLine1: text(address.addressLine1),
    city: text(address.city),
    region: text(address.region),
    postalCode: text(address.postalCode),
    countryCode: "US",
    latitude,
    longitude,
  };
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
