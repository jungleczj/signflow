import { describe, expect, it, vi } from "vitest";

import {
  loadProjectAddressSuggestions,
  resolveProjectAddress,
} from "./project-address-client";

describe("Project address client", () => {
  it("posts address text without putting it in the request URL", async () => {
    const fetchImpl = vi.fn(async () => Response.json({
      suggestions: [{
        placeId: "place-austin",
        label: "100 Congress Ave, Austin, TX, USA",
        primaryText: "100 Congress Ave",
        secondaryText: "Austin, TX, USA",
      }],
    }));
    const suggestions = await loadProjectAddressSuggestions(
      "100 Cong",
      "2f302888-0267-42ee-9d74-79bbf6c93291",
      undefined,
      fetchImpl,
    );

    expect(suggestions).toHaveLength(1);
    expect(fetchImpl).toHaveBeenCalledWith(
      "/api/project-addresses/autocomplete",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          input: "100 Cong",
          sessionToken: "2f302888-0267-42ee-9d74-79bbf6c93291",
        }),
      }),
    );
  });

  it("returns the selected structured address and coordinates", async () => {
    const fetchImpl = vi.fn(async () => Response.json({
      address: {
        placeId: "place-austin",
        formattedAddress: "100 Congress Ave, Austin, TX 78701",
        addressLine1: "100 Congress Ave",
        city: "Austin",
        region: "TX",
        postalCode: "78701",
        countryCode: "US",
        latitude: 30.2649,
        longitude: -97.7466,
      },
    }));

    await expect(resolveProjectAddress(
      "place-austin",
      "2f302888-0267-42ee-9d74-79bbf6c93291",
      undefined,
      fetchImpl,
    )).resolves.toMatchObject({ latitude: 30.2649, longitude: -97.7466 });
  });
});
