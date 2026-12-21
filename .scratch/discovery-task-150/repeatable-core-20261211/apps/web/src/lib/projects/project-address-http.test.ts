import { describe, expect, it, vi } from "vitest";

import {
  handleProjectAddressAutocomplete,
  handleProjectAddressResolve,
  type ProjectAddressHttpDependencies,
} from "./project-address-http";
import { GooglePlacesAddressError, type ProjectAddressSuggestion } from "./google-places-address";
import { createProjectAddressRateLimiter } from "./project-address-rate-limit";

const SESSION_TOKEN = "2f302888-0267-42ee-9d74-79bbf6c93291";

function dependencies(
  overrides: Partial<ProjectAddressHttpDependencies> = {},
): ProjectAddressHttpDependencies {
  return {
    autocomplete: vi.fn(async () => [{
      placeId: "place-austin",
      label: "100 Congress Ave, Austin, TX, USA",
      primaryText: "100 Congress Ave",
      secondaryText: "Austin, TX, USA",
    }]),
    resolve: vi.fn(async () => ({
      placeId: "place-austin",
      formattedAddress: "100 Congress Ave, Austin, TX 78701",
      addressLine1: "100 Congress Ave",
      city: "Austin",
      region: "TX",
      postalCode: "78701",
      countryCode: "US" as const,
      latitude: 30.2649,
      longitude: -97.7466,
    })),
    rateLimiter: createProjectAddressRateLimiter(),
    traceId: () => "trace-address",
    ...overrides,
  };
}

function request(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request("http://localhost/api/project-addresses", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

describe("Project address HTTP", () => {
  it("lets a public visitor autocomplete addresses without a signed-in membership", async () => {
    const autocomplete = vi.fn(async () => [{
      placeId: "place-austin",
      label: "100 Congress Ave, Austin, TX, USA",
      primaryText: "100 Congress Ave",
      secondaryText: "Austin, TX, USA",
    }]);
    const response = await handleProjectAddressAutocomplete(
      request({ input: "1600 Amphitre", sessionToken: SESSION_TOKEN }),
      dependencies({
        verifiedActorUserId: async () => null,
        autocomplete,
      }),
    );

    expect(response.status).toBe(200);
    expect(autocomplete).toHaveBeenCalledWith({
      input: "1600 Amphitre",
      sessionToken: SESSION_TOKEN,
      countryCode: "US",
    });
    await expect(response.json()).resolves.toMatchObject({ traceId: "trace-address" });
  });

  it("lets a public visitor resolve a suggested address", async () => {
    const resolve = vi.fn(async () => ({
      placeId: "place-austin",
      formattedAddress: "100 Congress Ave, Austin, TX 78701",
      addressLine1: "100 Congress Ave",
      city: "Austin",
      region: "TX",
      postalCode: "78701",
      countryCode: "US" as const,
      latitude: 30.2649,
      longitude: -97.7466,
    }));
    const response = await handleProjectAddressResolve(
      request({ placeId: "place-austin", sessionToken: SESSION_TOKEN }),
      dependencies({ resolve }),
    );

    expect(response.status).toBe(200);
    expect(resolve).toHaveBeenCalledWith({
      placeId: "place-austin",
      sessionToken: SESSION_TOKEN,
    });
  });

  it("still denies a signed-in user without an active membership", async () => {
    const autocomplete = vi.fn();
    const response = await handleProjectAddressAutocomplete(
      request({ input: "100 Cong", sessionToken: SESSION_TOKEN }),
      dependencies({
        verifiedActorUserId: async () => "user-a",
        findActiveMembership: async () => null,
        autocomplete,
      }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      code: "PROJECT_ADDRESS_ACCESS_DENIED",
    });
    expect(autocomplete).not.toHaveBeenCalled();
  });

  it("returns only US address candidates from the configured provider", async () => {
    const autocomplete = vi.fn(async () => [{
      placeId: "place-austin",
      label: "100 Congress Ave, Austin, TX, USA",
      primaryText: "100 Congress Ave",
      secondaryText: "Austin, TX, USA",
    }]);
    const response = await handleProjectAddressAutocomplete(
      request({ input: "  100 Cong  ", sessionToken: SESSION_TOKEN }),
      dependencies({ autocomplete }),
    );

    expect(response.status).toBe(200);
    expect(autocomplete).toHaveBeenCalledWith({
      input: "100 Cong",
      sessionToken: SESSION_TOKEN,
      countryCode: "US",
    });
    await expect(response.json()).resolves.toMatchObject({
      suggestions: [{ placeId: "place-austin", primaryText: "100 Congress Ave" }],
      traceId: "trace-address",
    });
  });

  it("resolves the selected candidate into the existing structured Project site", async () => {
    const resolve = vi.fn(async () => ({
      placeId: "place-austin",
      formattedAddress: "100 Congress Ave, Austin, TX 78701",
      addressLine1: "100 Congress Ave",
      city: "Austin",
      region: "TX",
      postalCode: "78701",
      countryCode: "US" as const,
      latitude: 30.2649,
      longitude: -97.7466,
    }));
    const response = await handleProjectAddressResolve(
      request({ placeId: "place-austin", sessionToken: SESSION_TOKEN }),
      dependencies({ resolve }),
    );

    expect(response.status).toBe(200);
    expect(resolve).toHaveBeenCalledWith({
      placeId: "place-austin",
      sessionToken: SESSION_TOKEN,
    });
    await expect(response.json()).resolves.toMatchObject({
      address: {
        formattedAddress: "100 Congress Ave, Austin, TX 78701",
        countryCode: "US",
        latitude: 30.2649,
        longitude: -97.7466,
      },
    });
  });

  it("fails closed when Places is not configured", async () => {
    const response = await handleProjectAddressAutocomplete(
      request({ input: "100 Cong", sessionToken: SESSION_TOKEN }),
      dependencies({ autocomplete: null }),
    );

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      code: "ADDRESS_AUTOCOMPLETE_UNAVAILABLE",
    });
  });

  it("distinguishes a Google key or API configuration failure from no matches", async () => {
    const response = await handleProjectAddressAutocomplete(
      request({ input: "100 Cong", sessionToken: SESSION_TOKEN }),
      dependencies({
        autocomplete: async () => {
          throw new GooglePlacesAddressError(403);
        },
      }),
    );

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      code: "ADDRESS_AUTOCOMPLETE_PROVIDER_NOT_CONFIGURED",
    });
  });

  it("reports provider quota exhaustion without exposing a key", async () => {
    const response = await handleProjectAddressAutocomplete(
      request({ input: "100 Cong", sessionToken: SESSION_TOKEN }),
      dependencies({
        autocomplete: async () => {
          throw new GooglePlacesAddressError(429);
        },
      }),
    );

    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body).toMatchObject({ code: "ADDRESS_AUTOCOMPLETE_QUOTA_EXCEEDED" });
    expect(JSON.stringify(body)).not.toMatch(/AIza|x-goog-api-key/i);
  });

  it("rejects invalid autocomplete and resolve input before calling the provider", async () => {
    const autocomplete = vi.fn();
    const resolve = vi.fn();
    const deps = dependencies({ autocomplete, resolve });

    const shortInput = await handleProjectAddressAutocomplete(
      request({ input: "1", sessionToken: SESSION_TOKEN }),
      deps,
    );
    const badToken = await handleProjectAddressAutocomplete(
      request({ input: "100 Cong", sessionToken: "../../../" }),
      deps,
    );
    const badPlaceId = await handleProjectAddressResolve(
      request({ placeId: "bad id", sessionToken: SESSION_TOKEN }),
      deps,
    );

    expect(shortInput.status).toBe(400);
    expect(badToken.status).toBe(400);
    expect(badPlaceId.status).toBe(400);
    await expect(shortInput.json()).resolves.toMatchObject({ code: "ADDRESS_AUTOCOMPLETE_INPUT_INVALID" });
    await expect(badPlaceId.json()).resolves.toMatchObject({ code: "ADDRESS_SELECTION_INVALID" });
    expect(autocomplete).not.toHaveBeenCalled();
    expect(resolve).not.toHaveBeenCalled();
  });

  it("returns 429 with retry-after when a session token exceeds its request budget", async () => {
    const autocomplete = vi.fn(async () => []);
    const limiter = createProjectAddressRateLimiter({
      maxRequests: 1,
      windowMs: 60_000,
      maxConcurrent: 5,
    });
    const deps = dependencies({ autocomplete, rateLimiter: limiter });
    const body = { input: "100 Cong", sessionToken: SESSION_TOKEN };

    expect((await handleProjectAddressAutocomplete(request(body), deps)).status).toBe(200);
    const limited = await handleProjectAddressAutocomplete(request(body), deps);

    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toMatch(/^[1-9]\d*$/);
    await expect(limited.json()).resolves.toMatchObject({ code: "ADDRESS_REQUEST_RATE_LIMITED" });
    expect(autocomplete).toHaveBeenCalledTimes(1);
  });

  it("returns 429 when too many requests are in flight and frees the slot afterwards", async () => {
    const pending = { finish: () => {}, started: () => {} };
    const started = new Promise<void>((resolveStarted) => {
      pending.started = resolveStarted;
    });
    let calls = 0;
    const autocomplete = vi.fn(() => {
      calls += 1;
      pending.started();
      if (calls > 1) return Promise.resolve([] as readonly ProjectAddressSuggestion[]);
      return new Promise<readonly ProjectAddressSuggestion[]>((resolvePromise) => {
        pending.finish = () => resolvePromise([]);
      });
    });
    const limiter = createProjectAddressRateLimiter({
      maxRequests: 10,
      windowMs: 60_000,
      maxConcurrent: 1,
    });
    const deps = dependencies({ autocomplete, rateLimiter: limiter });
    const body = { input: "100 Cong", sessionToken: SESSION_TOKEN };
    const first = handleProjectAddressAutocomplete(request(body), deps);
    await started;
    const second = await handleProjectAddressAutocomplete(request(body), deps);

    expect(second.status).toBe(429);
    await expect(second.json()).resolves.toMatchObject({ code: "ADDRESS_REQUEST_RATE_LIMITED" });
    expect(autocomplete).toHaveBeenCalledTimes(1);

    pending.finish();
    expect((await first).status).toBe(200);
    expect((await handleProjectAddressAutocomplete(request(body), deps)).status).toBe(200);
  });

  it("scopes the rate limit budget to the session token and request IP", async () => {
    const autocomplete = vi.fn(async () => []);
    const limiter = createProjectAddressRateLimiter({
      maxRequests: 1,
      windowMs: 60_000,
      maxConcurrent: 5,
    });
    const deps = dependencies({ autocomplete, rateLimiter: limiter });
    const body = { input: "100 Cong", sessionToken: SESSION_TOKEN };

    const first = await handleProjectAddressAutocomplete(
      request(body, { "x-forwarded-for": "203.0.113.10, 10.0.0.1" }),
      deps,
    );
    const second = await handleProjectAddressAutocomplete(
      request(body, { "x-forwarded-for": "203.0.113.11" }),
      deps,
    );
    const third = await handleProjectAddressAutocomplete(
      request(body, { "x-forwarded-for": "203.0.113.10, 10.0.0.2" }),
      deps,
    );

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(third.status).toBe(429);
    expect(autocomplete).toHaveBeenCalledTimes(2);
  });
});
