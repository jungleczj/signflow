import { describe, expect, it } from "vitest";

import {
  buildGoogleMapsSatelliteEmbedUrl,
  buildProjectGoogleMapsEmbedUrl,
  retainActiveProjectMapId,
  projectLocationQuery,
} from "./project-map-model";

describe("Project Google map model", () => {
  it("keeps the currently selected map after a workspace refresh", () => {
    const maps = [{ id: "1" }, { id: "4" }];
    expect(retainActiveProjectMapId("4", maps)).toBe("4");
    expect(retainActiveProjectMapId("removed", maps)).toBe("1");
  });
  it("uses persisted coordinates when they are valid", () => {
    const url = new URL(
      buildProjectGoogleMapsEmbedUrl("maps-key", {
        addressLine1: "1840 Riverside Drive",
        city: "Austin",
        region: "TX",
        postalCode: "78741",
        countryCode: "US",
        latitude: 30.242,
        longitude: -97.727,
      }),
    );

    expect(url.origin + url.pathname).toBe(
      "https://www.google.com/maps/embed/v1/place",
    );
    expect(url.searchParams.get("q")).toBe("30.242,-97.727");
    expect(url.searchParams.get("maptype")).toBe("satellite");
  });

  it("uses the complete user-entered address without inventing coordinates", () => {
    const location = {
      addressLine1: "1600 Pennsylvania Avenue NW",
      city: "Washington",
      region: "DC",
      postalCode: "20500",
      countryCode: "US",
      latitude: null,
      longitude: null,
    } as const;

    expect(projectLocationQuery(location)).toBe(
      "1600 Pennsylvania Avenue NW, Washington, DC, 20500, US",
    );
    const url = new URL(buildProjectGoogleMapsEmbedUrl("maps-key", location));
    expect(url.searchParams.get("q")).toBe(
      "1600 Pennsylvania Avenue NW, Washington, DC, 20500, US",
    );
  });

  it("builds a keyless satellite embed from the complete real address", () => {
    const url = new URL(
      buildProjectGoogleMapsEmbedUrl(undefined, {
        addressLine1: "1600 Pennsylvania Avenue NW",
        city: "Washington",
        region: "DC",
        postalCode: "20500",
        countryCode: "US",
        latitude: null,
        longitude: null,
      }),
    );

    expect(url.origin + url.pathname).toBe("https://www.google.com/maps");
    expect(url.searchParams.get("q")).toBe(
      "1600 Pennsylvania Avenue NW, Washington, DC, 20500, US",
    );
    expect(url.searchParams.get("t")).toBe("k");
    expect(url.searchParams.get("output")).toBe("embed");
  });

  it("builds a satellite embed from a partial address fallback query", () => {
    const url = new URL(
      buildGoogleMapsSatelliteEmbedUrl(undefined, "Fort Worth, TX, 76164"),
    );
    expect(url.origin + url.pathname).toBe("https://www.google.com/maps");
    expect(url.searchParams.get("q")).toBe("Fort Worth, TX, 76164");
    expect(url.searchParams.get("t")).toBe("k");
    expect(url.searchParams.get("output")).toBe("embed");
  });

  it("rejects an incomplete address instead of displaying a fake map", () => {
    expect(() =>
      buildProjectGoogleMapsEmbedUrl("maps-key", {
        addressLine1: "",
        city: "Austin",
        region: "TX",
        postalCode: "78741",
        countryCode: "US",
        latitude: null,
        longitude: null,
      }),
    ).toThrowError("PROJECT_LOCATION_INCOMPLETE");
  });
});
