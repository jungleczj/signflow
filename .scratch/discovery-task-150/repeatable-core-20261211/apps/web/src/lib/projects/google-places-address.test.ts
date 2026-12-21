import { describe, expect, it } from "vitest";

import {
  createGooglePlacesAddressProvider,
  parseGoogleAddressSuggestions,
  parseGoogleResolvedAddress,
} from "./google-places-address";

describe("Google Places Project address adapter", () => {
  it("does not offer cities or regions as selectable street addresses", () => {
    expect(parseGoogleAddressSuggestions({ suggestions: [
      { placePrediction: { placeId: "st-louis", text: { text: "St. Louis, MO, USA" }, types: ["locality", "political"] } },
      { placePrediction: { placeId: "stockton", text: { text: "Stockton, CA, USA" }, types: ["locality", "political"] } },
      { placePrediction: { placeId: "route", text: { text: "State Street, Chicago, IL, USA" }, types: ["route"] } },
      { placePrediction: { placeId: "street", text: { text: "100 State St, Chicago, IL, USA" }, types: ["street_address"] } },
      { placePrediction: { placeId: "shop", text: { text: "The Shop, 100 State St, Chicago, IL, USA" }, types: ["store", "point_of_interest", "establishment"] } },
    ] })).toMatchObject([{ placeId: "street" }, { placeId: "shop" }]);
  });

  it("keeps only complete place predictions and preserves provider order", () => {
    expect(parseGoogleAddressSuggestions({
      suggestions: [
        { placePrediction: { placeId: "one", text: { text: "100 Congress Ave, Austin, TX, USA" }, structuredFormat: { mainText: { text: "100 Congress Ave" }, secondaryText: { text: "Austin, TX, USA" } } } },
        { queryPrediction: { text: { text: "restaurants" } } },
        { placePrediction: { text: { text: "Missing id" } } },
        { placePrediction: { placeId: "two", text: { text: "200 Congress Ave, Austin, TX, USA" }, structuredFormat: { mainText: { text: "200 Congress Ave" }, secondaryText: { text: "Austin, TX, USA" } } } },
      ],
    })).toEqual([
      { placeId: "one", label: "100 Congress Ave, Austin, TX, USA", primaryText: "100 Congress Ave", secondaryText: "Austin, TX, USA" },
      { placeId: "two", label: "200 Congress Ave, Austin, TX, USA", primaryText: "200 Congress Ave", secondaryText: "Austin, TX, USA" },
    ]);
  });

  it("normalizes a selected US place into persisted Project address fields", () => {
    expect(parseGoogleResolvedAddress({
      id: "place-austin",
      formattedAddress: "100 Congress Ave., Austin, TX 78701, USA",
      addressComponents: [
        { longText: "100", shortText: "100", types: ["street_number"] },
        { longText: "Congress Avenue", shortText: "Congress Ave", types: ["route"] },
        { longText: "Austin", shortText: "Austin", types: ["locality"] },
        { longText: "Texas", shortText: "TX", types: ["administrative_area_level_1"] },
        { longText: "78701", shortText: "78701", types: ["postal_code"] },
        { longText: "United States", shortText: "US", types: ["country"] },
      ],
      location: { latitude: 30.2649, longitude: -97.7466 },
    })).toEqual({
      placeId: "place-austin",
      formattedAddress: "100 Congress Avenue, Austin, TX 78701",
      addressLine1: "100 Congress Avenue",
      city: "Austin",
      region: "TX",
      postalCode: "78701",
      countryCode: "US",
      latitude: 30.2649,
      longitude: -97.7466,
    });
  });

  it("rejects non-US or incomplete results instead of inventing an address", () => {
    expect(parseGoogleResolvedAddress({
      id: "place-incomplete",
      addressComponents: [
        { longText: "Austin", shortText: "Austin", types: ["locality"] },
        { longText: "United States", shortText: "US", types: ["country"] },
      ],
      location: { latitude: 30.2, longitude: -97.7 },
    })).toBeNull();
  });

  it("uses Places New US restriction, session token, and minimum field masks", async () => {
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    const provider = createGooglePlacesAddressProvider({
      apiKey: "server-key",
      fetchImpl: async (input, init) => {
        requests.push({ url: String(input), init });
        if (String(input).endsWith("places:autocomplete")) {
          return Response.json({ suggestions: [] });
        }
        return Response.json({
          id: "place-austin",
          addressComponents: [],
          location: { latitude: 30, longitude: -97 },
        });
      },
    });

    await provider.autocomplete({
      input: "100 Cong",
      sessionToken: "2f302888-0267-42ee-9d74-79bbf6c93291",
      countryCode: "US",
    });
    await provider.resolve({
      placeId: "place-austin",
      sessionToken: "2f302888-0267-42ee-9d74-79bbf6c93291",
    });

    expect(requests).toHaveLength(2);
    expect(requests[0].url).toBe("https://places.googleapis.com/v1/places:autocomplete");
    expect(JSON.parse(String(requests[0].init?.body))).toEqual({
      input: "100 Cong",
      includedRegionCodes: ["us"],
      languageCode: "en",
      regionCode: "us",
      sessionToken: "2f302888-0267-42ee-9d74-79bbf6c93291",
    });
    expect(new Headers(requests[0].init?.headers).get("x-goog-fieldmask")).toBe(
      "suggestions.placePrediction.placeId,suggestions.placePrediction.text,suggestions.placePrediction.structuredFormat,suggestions.placePrediction.types",
    );
    expect(requests[1].url).toContain("/v1/places/place-austin");
    expect(requests[1].url).toContain("sessionToken=2f302888-0267-42ee-9d74-79bbf6c93291");
    expect(new Headers(requests[1].init?.headers).get("x-goog-fieldmask")).toBe(
      "id,formattedAddress,addressComponents,location",
    );
  });
});
