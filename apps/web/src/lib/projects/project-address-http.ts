import {
  GooglePlacesAddressError,
  type ProjectAddressAutocompleteInput,
  type ProjectAddressResolveInput,
  type ProjectAddressSuggestion,
  type ResolvedProjectAddress,
} from "./google-places-address";

type ActiveMembership = Readonly<{
  organizationId: string;
  actorUserId: string;
  role: string;
}>;

export type ProjectAddressHttpDependencies = Readonly<{
  verifiedActorUserId(): Promise<string | null>;
  findActiveMembership(actorUserId: string): Promise<ActiveMembership | null>;
  autocomplete: ((input: ProjectAddressAutocompleteInput) => Promise<readonly ProjectAddressSuggestion[]>) | null;
  resolve: ((input: ProjectAddressResolveInput) => Promise<ResolvedProjectAddress | null>) | null;
  traceId?: () => string;
}>;

const SESSION_TOKEN = /^[A-Za-z0-9_-]{1,36}$/;
const PLACE_ID = /^[A-Za-z0-9_-]{1,500}$/;

export async function handleProjectAddressAutocomplete(
  request: Request,
  dependencies: ProjectAddressHttpDependencies,
): Promise<Response> {
  const traceId = (dependencies.traceId ?? crypto.randomUUID)();
  const headers = responseHeaders(traceId);
  const context = await authenticatedContext(dependencies, traceId, headers);
  if (context instanceof Response) return context;
  if (!dependencies.autocomplete) {
    return json("ADDRESS_AUTOCOMPLETE_UNAVAILABLE", 503, traceId, headers);
  }
  const body = await readJsonObject(request);
  const input = typeof body?.input === "string" ? body.input.trim() : "";
  const sessionToken = typeof body?.sessionToken === "string" ? body.sessionToken : "";
  if (input.length < 2 || input.length > 200 || !SESSION_TOKEN.test(sessionToken)) {
    return json("ADDRESS_AUTOCOMPLETE_INPUT_INVALID", 400, traceId, headers);
  }
  try {
    const suggestions = await dependencies.autocomplete({
      input,
      sessionToken,
      countryCode: "US",
    });
    return Response.json({ suggestions, traceId }, { status: 200, headers });
  } catch (error) {
    if (error instanceof GooglePlacesAddressError && error.status === 403) {
      return json("ADDRESS_AUTOCOMPLETE_PROVIDER_NOT_CONFIGURED", 503, traceId, headers);
    }
    if (error instanceof GooglePlacesAddressError && error.status === 429) {
      return json("ADDRESS_AUTOCOMPLETE_QUOTA_EXCEEDED", 503, traceId, headers);
    }
    return json("ADDRESS_AUTOCOMPLETE_PROVIDER_FAILED", 502, traceId, headers);
  }
}

export async function handleProjectAddressResolve(
  request: Request,
  dependencies: ProjectAddressHttpDependencies,
): Promise<Response> {
  const traceId = (dependencies.traceId ?? crypto.randomUUID)();
  const headers = responseHeaders(traceId);
  const context = await authenticatedContext(dependencies, traceId, headers);
  if (context instanceof Response) return context;
  if (!dependencies.resolve) {
    return json("ADDRESS_AUTOCOMPLETE_UNAVAILABLE", 503, traceId, headers);
  }
  const body = await readJsonObject(request);
  const placeId = typeof body?.placeId === "string" ? body.placeId.trim() : "";
  const sessionToken = typeof body?.sessionToken === "string" ? body.sessionToken : "";
  if (!PLACE_ID.test(placeId) || !SESSION_TOKEN.test(sessionToken)) {
    return json("ADDRESS_SELECTION_INVALID", 400, traceId, headers);
  }
  try {
    const address = await dependencies.resolve({ placeId, sessionToken });
    if (!address) return json("PROJECT_ADDRESS_INCOMPLETE", 422, traceId, headers);
    return Response.json({ address, traceId }, { status: 200, headers });
  } catch (error) {
    if (error instanceof GooglePlacesAddressError && error.status === 403) {
      return json("ADDRESS_AUTOCOMPLETE_PROVIDER_NOT_CONFIGURED", 503, traceId, headers);
    }
    if (error instanceof GooglePlacesAddressError && error.status === 429) {
      return json("ADDRESS_AUTOCOMPLETE_QUOTA_EXCEEDED", 503, traceId, headers);
    }
    return json("ADDRESS_RESOLVE_PROVIDER_FAILED", 502, traceId, headers);
  }
}

async function authenticatedContext(
  dependencies: ProjectAddressHttpDependencies,
  traceId: string,
  headers: HeadersInit,
): Promise<ActiveMembership | Response> {
  const actorUserId = await dependencies.verifiedActorUserId();
  if (!actorUserId) return json("AUTHENTICATION_REQUIRED", 401, traceId, headers);
  const membership = await dependencies.findActiveMembership(actorUserId);
  if (!membership || membership.actorUserId !== actorUserId) {
    return json("PROJECT_ADDRESS_ACCESS_DENIED", 403, traceId, headers);
  }
  return membership;
}

async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await request.json();
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

function responseHeaders(traceId: string): HeadersInit {
  return { "cache-control": "private, no-store", "x-trace-id": traceId };
}

function json(code: string, status: number, traceId: string, headers: HeadersInit): Response {
  return Response.json({ code, traceId }, { status, headers });
}
