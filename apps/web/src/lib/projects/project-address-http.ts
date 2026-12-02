import {
  GooglePlacesAddressError,
  type ProjectAddressAutocompleteInput,
  type ProjectAddressResolveInput,
  type ProjectAddressSuggestion,
  type ResolvedProjectAddress,
} from "./google-places-address";
import {
  sharedProjectAddressRateLimiter,
  type ProjectAddressRateLimiter,
} from "./project-address-rate-limit";

type ActiveMembership = Readonly<{
  organizationId: string;
  actorUserId: string;
  role: string;
}>;

export type ProjectAddressHttpDependencies = Readonly<{
  verifiedActorUserId?(): Promise<string | null>;
  findActiveMembership?(actorUserId: string): Promise<ActiveMembership | null>;
  autocomplete: ((input: ProjectAddressAutocompleteInput) => Promise<readonly ProjectAddressSuggestion[]>) | null;
  resolve: ((input: ProjectAddressResolveInput) => Promise<ResolvedProjectAddress | null>) | null;
  rateLimiter?: ProjectAddressRateLimiter;
  traceId?: () => string;
}>;

const SESSION_TOKEN = /^[A-Za-z0-9_-]{1,36}$/;
const PLACE_ID = /^[A-Za-z0-9_-]{1,500}$/;
const RATE_LIMITED_CODE = "ADDRESS_REQUEST_RATE_LIMITED";

export async function handleProjectAddressAutocomplete(
  request: Request,
  dependencies: ProjectAddressHttpDependencies,
): Promise<Response> {
  const traceId = (dependencies.traceId ?? crypto.randomUUID)();
  const headers = responseHeaders(traceId);
  const denied = await membershipGateResponse(dependencies, traceId, headers);
  if (denied) return denied;
  if (!dependencies.autocomplete) {
    return json("ADDRESS_AUTOCOMPLETE_UNAVAILABLE", 503, traceId, headers);
  }

  const body = await readJsonObject(request);
  const input = typeof body?.input === "string" ? body.input.trim() : "";
  const sessionToken = typeof body?.sessionToken === "string" ? body.sessionToken : "";
  if (input.length < 2 || input.length > 200 || !SESSION_TOKEN.test(sessionToken)) {
    return json("ADDRESS_AUTOCOMPLETE_INPUT_INVALID", 400, traceId, headers);
  }

  const limiter = dependencies.rateLimiter ?? sharedProjectAddressRateLimiter;
  const key = rateLimitKey(request, "autocomplete", sessionToken);
  const decision = limiter.consume(key);
  if (!decision.allowed) {
    return json(RATE_LIMITED_CODE, 429, traceId, headers, {
      "retry-after": String(decision.retryAfterSeconds),
    });
  }

  try {
    const suggestions = await dependencies.autocomplete({
      input,
      sessionToken,
      countryCode: "US",
    });
    return Response.json({ suggestions, traceId }, { status: 200, headers });
  } catch (error) {
    return providerFailureResponse(error, traceId, headers, "ADDRESS_AUTOCOMPLETE_PROVIDER_FAILED");
  } finally {
    limiter.release(key);
  }
}

export async function handleProjectAddressResolve(
  request: Request,
  dependencies: ProjectAddressHttpDependencies,
): Promise<Response> {
  const traceId = (dependencies.traceId ?? crypto.randomUUID)();
  const headers = responseHeaders(traceId);
  const denied = await membershipGateResponse(dependencies, traceId, headers);
  if (denied) return denied;
  if (!dependencies.resolve) {
    return json("ADDRESS_AUTOCOMPLETE_UNAVAILABLE", 503, traceId, headers);
  }

  const body = await readJsonObject(request);
  const placeId = typeof body?.placeId === "string" ? body.placeId.trim() : "";
  const sessionToken = typeof body?.sessionToken === "string" ? body.sessionToken : "";
  if (!PLACE_ID.test(placeId) || !SESSION_TOKEN.test(sessionToken)) {
    return json("ADDRESS_SELECTION_INVALID", 400, traceId, headers);
  }

  const limiter = dependencies.rateLimiter ?? sharedProjectAddressRateLimiter;
  const key = rateLimitKey(request, "resolve", sessionToken);
  const decision = limiter.consume(key);
  if (!decision.allowed) {
    return json(RATE_LIMITED_CODE, 429, traceId, headers, {
      "retry-after": String(decision.retryAfterSeconds),
    });
  }

  try {
    const address = await dependencies.resolve({ placeId, sessionToken });
    if (!address) return json("PROJECT_ADDRESS_INCOMPLETE", 422, traceId, headers);
    return Response.json({ address, traceId }, { status: 200, headers });
  } catch (error) {
    return providerFailureResponse(error, traceId, headers, "ADDRESS_RESOLVE_PROVIDER_FAILED");
  } finally {
    limiter.release(key);
  }
}

async function membershipGateResponse(
  dependencies: ProjectAddressHttpDependencies,
  traceId: string,
  headers: Record<string, string>,
): Promise<Response | null> {
  const actorUserId = dependencies.verifiedActorUserId
    ? await dependencies.verifiedActorUserId()
    : null;
  if (!actorUserId) return null;

  const membership = dependencies.findActiveMembership
    ? await dependencies.findActiveMembership(actorUserId)
    : null;
  if (!membership || membership.actorUserId !== actorUserId) {
    return json("PROJECT_ADDRESS_ACCESS_DENIED", 403, traceId, headers);
  }
  return null;
}

function providerFailureResponse(
  error: unknown,
  traceId: string,
  headers: Record<string, string>,
  fallbackCode: string,
): Response {
  if (error instanceof GooglePlacesAddressError && error.status === 403) {
    return json("ADDRESS_AUTOCOMPLETE_PROVIDER_NOT_CONFIGURED", 503, traceId, headers);
  }
  if (error instanceof GooglePlacesAddressError && error.status === 429) {
    return json("ADDRESS_AUTOCOMPLETE_QUOTA_EXCEEDED", 503, traceId, headers);
  }
  return json(fallbackCode, 502, traceId, headers);
}

function rateLimitKey(request: Request, scope: string, sessionToken: string): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  const ip = (forwarded || realIp || "").replace(/[^A-Za-z0-9:._-]/g, "").slice(0, 64);
  return `${scope}|${sessionToken}|${ip}`;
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

function responseHeaders(traceId: string): Record<string, string> {
  return { "cache-control": "private, no-store", "x-trace-id": traceId };
}

function json(
  code: string,
  status: number,
  traceId: string,
  headers: Record<string, string>,
  extraHeaders: Record<string, string> = {},
): Response {
  return Response.json(
    { code, traceId },
    { status, headers: { ...headers, ...extraHeaders } },
  );
}
