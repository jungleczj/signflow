import { describe, expect, it } from "vitest";

import {
  buildGoogleMapModel,
  buildGoogleMapsEmbedUrl,
} from "./google-map-model";
import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";

describe("Google opportunity map model", () => {
  it("uses real coordinates when supplied and real source addresses otherwise", () => {
    const model = buildGoogleMapModel([
      record({
        id: "41",
        businessName: "Ritual Coffee",
        address: "1700 S Lamar Blvd, Austin, TX",
        latitude: 30.2522,
        longitude: -97.7667,
      }),
      record({
        id: "42",
        businessName: "Missing location",
        address: "Austin, TX",
        latitude: null,
        longitude: null,
      }),
      record({
        id: "43",
        businessName: "Invalid location",
        address: "Austin, TX",
        latitude: 94,
        longitude: -97,
      }),
    ]);

    expect(model.markers).toEqual([
      {
        id: "41",
        businessName: "Ritual Coffee",
        address: "1700 S Lamar Blvd, Austin, TX",
        latitude: 30.2522,
        longitude: -97.7667,
        score: 76,
        bucket: "HOT",
      },
      {
        id: "42",
        businessName: "Missing location",
        address: "Austin, TX",
        latitude: null,
        longitude: null,
        score: 76,
        bucket: "HOT",
      },
      {
        id: "43",
        businessName: "Invalid location",
        address: "Austin, TX",
        latitude: 94,
        longitude: -97,
        score: 76,
        bucket: "HOT",
      },
    ]);
    expect(model.omittedCount).toBe(0);
    expect(model.center).toEqual({ latitude: 30.2522, longitude: -97.7667 });
  });

  it("returns an explicit empty model instead of inventing a map position", () => {
    const model = buildGoogleMapModel([
      record({
        id: "42",
        businessName: "Missing location",
        address: "",
        latitude: null,
        longitude: null,
      }),
    ]);

    expect(model.markers).toEqual([]);
    expect(model.center).toBeNull();
    expect(model.omittedCount).toBe(1);
  });

  it("builds a keyless Google Maps embed from the real source address", () => {
    const url = new URL(
      buildGoogleMapsEmbedUrl(undefined, {
        id: "42",
        businessName: "Address only",
        address: "2159 S Lamar Blvd, Austin, TX 78704",
        latitude: null,
        longitude: null,
        score: 67,
        bucket: "REVIEW",
      }),
    );

    expect(url.origin).toBe("https://www.google.com");
    expect(url.pathname).toBe("/maps");
    expect(url.searchParams.get("q")).toBe(
      "2159 S Lamar Blvd, Austin, TX 78704",
    );
    expect(url.searchParams.get("output")).toBe("embed");
  });

  it("builds an Embed API place URL for the selected real coordinate", () => {
    const url = new URL(
      buildGoogleMapsEmbedUrl("browser-key", {
        id: "41",
        businessName: "Electric Ave Tattoo",
        address: "5501 N Lamar Blvd, Austin, TX",
        latitude: 30.32316452,
        longitude: -97.72758391,
        score: 76,
        bucket: "HOT",
      }),
    );

    expect(url.origin).toBe("https://www.google.com");
    expect(url.pathname).toBe("/maps/embed/v1/place");
    expect(url.searchParams.get("key")).toBe("browser-key");
    expect(url.searchParams.get("q")).toBe("30.32316452,-97.72758391");
    expect(url.searchParams.get("zoom")).toBe("15");
  });
});

function record(
  input: Pick<
    OpportunityRecord,
    "id" | "businessName" | "address" | "latitude" | "longitude"
  >,
): OpportunityRecord {
  return {
    ...input,
    organizationId: "7",
    signal: "Tenant improvement",
    signalDate: "2026-09-04T08:00:00Z",
    distance: null,
    score: 76,
    bucket: "HOT",
    scorePolicyVersion: "phase1-v1",
    scoreBreakdown: null,
    sourceCount: 1,
    assigneeUserId: null,
    nextAction: null,
    nextActionDueAt: null,
    stage: "NEW",
    version: 1,
    evidence: [],
  };
}
