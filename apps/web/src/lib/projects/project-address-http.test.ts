import { describe, expect, it, vi } from "vitest";

import {
  handleProjectAddressAutocomplete,
  handleProjectAddressResolve,
  type ProjectAddressHttpDependencies,
} from "./project-address-http";
import { GooglePlacesAddressError } from "./google-places-address";

function dependencies(
  overrides: Partial<ProjectAddressHttpDependencies> = {},
): ProjectAddressHttpDependencies {
  return {
    verifiedActorUserId: async () => "user-a",
    findActiveMembership: async () => ({
      organizationId: "7",
      actorUserId: "user-a",
      role: "member",
    }),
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
    traceId: () => "trace-address",
    ...overrides,
  };
}

function request(body: unknown): Request {
  return new Request("http://localhost/api/project-addresses", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("Project address HTTP", () => {
  it("rejects address lookup without a verified active member", async () => {
    const autocomplete = vi.fn();
    const response = await handleProjectAddressAutocomplete(
      request({ input: "100 Cong", sessionToken: "2f302888-0267-42ee-9d74-79bbf6c93291" }),
      dependencies({ verifiedActorUserId: async () => null, autocomplete }),
    );

    expect(response.status).toBe(401);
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
      request({ input: "  100 Cong  ", sessionToken: "2f302888-0267-42ee-9d74-79bbf6c93291" }),
      dependencies({ autocomplete }),
    );

    expect(response.status).toBe(200);
    expect(autocomplete).toHaveBeenCalledWith({
      input: "100 Cong",
      sessionToken: "2f302888-0267-42ee-9d74-79bbf6c93291",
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
      request({ placeId: "place-austin", sessionToken: "2f302888-0267-42ee-9d74-79bbf6c93291" }),
      dependencies({ resolve }),
    );

    expect(response.status).toBe(200);
    expect(resolve).toHaveBeenCalledWith({
      placeId: "place-austin",
      sessionToken: "2f302888-0267-42ee-9d74-79bbf6c93291",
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
      request({ input: "100 Cong", sessionToken: "2f302888-0267-42ee-9d74-79bbf6c93291" }),
      dependencies({ autocomplete: null }),
    );

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      code: "ADDRESS_AUTOCOMPLETE_UNAVAILABLE",
    });
  });

  it("distinguishes a Google key or API configuration failure from no matches", async () => {
    const response = await handleProjectAddressAutocomplete(
      request({ input: "100 Cong", sessionToken: "2f302888-0267-42ee-9d74-79bbf6c93291" }),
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
});
