import { describe, expect, it } from "vitest";

import {
  createSignageSignalMapperRegistry,
  mapSignageSourceRecord,
} from "./signal-mapping";

describe("signage source signal mapping", () => {
  it("exposes only registered signage mappers", () => {
    const registry = createSignageSignalMapperRegistry();
    expect(registry.require("austin.sign_banner_permits")).toBe(
      mapSignageSourceRecord,
    );
    expect(() => registry.require("google.places")).toThrow(
      "SIGNAGE_SOURCE_UNSUPPORTED",
    );
  });

  it.each([
    [
      "austin.sign_banner_permits",
      "SIGN_PERMIT",
      "Sign opportunity at 5001 Nuckols Crossing Road",
    ],
    [
      "austin.construction_permits.commercial",
      "TENANT_IMPROVEMENT",
      "Commercial project at 5001 Nuckols Crossing Road",
    ],
    [
      "austin.certificates_of_occupancy",
      "CERTIFICATE_OF_OCCUPANCY",
      "Occupancy opportunity at 5001 Nuckols Crossing Road",
    ],
    [
      "texas.sales_tax_locations.austin",
      "NEW_BUSINESS_REGISTRATION",
      "Ritual Coffee",
    ],
  ] as const)(
    "maps %s deterministically",
    (sourceKey, signalType, expectedName) => {
      const mapped = mapSignageSourceRecord({
        sourceKey,
        sourceRecordId: "record-1",
        sourceUrl: "https://example.test/record-1",
        observedAt: "2026-09-02T08:30:22.000Z",
        rawHash: "sha256:record-1",
        rawEnvelope: Object.freeze({ record: "one" }),
        responseHeaders: Object.freeze({ etag: '"v1"' }),
        licenseDecision: "PUBLIC_DOMAIN",
        data: Object.freeze({
          permitNumber: "P-1",
          inDate: "2026-09-01",
          issueDate: "2026-09-01",
          firstSaleDate: "2026-09-01",
          status: "Issued",
          workType: "Channel letters",
          permitClass: "Commercial",
          workClass: "Remodel",
          name: "  Ritual   Coffee  ",
          addressLine1: "  5001   Nuckols Crossing Road ",
          city: "AUSTIN",
          state: "TX",
          zip: "78701",
          naics: "722515",
          latitude: "30.19538687",
          longitude: "-97.73695084",
        }),
      });

      expect(mapped.signalType).toBe(signalType);
      expect(mapped.businessName).toBe(expectedName);
      expect(mapped.addressLine1).toBe("5001 Nuckols Crossing Road");
      expect(mapped.city).toBe("AUSTIN");
      expect(mapped.state).toBe("TX");
      expect(mapped.latitude).toBe(30.19538687);
      expect(mapped.longitude).toBe(-97.73695084);
      expect(mapped.postalCode).toBe("78701");
      expect(mapped.effectiveAt).toBe("2026-09-01T00:00:00.000Z");
    },
  );

  it("combines Texas address components without inventing missing location data", () => {
    const mapped = mapSignageSourceRecord({
      sourceKey: "texas.sales_tax_locations.austin",
      sourceRecordId: "record-3",
      sourceUrl: "https://example.test/record-3",
      observedAt: "2026-09-02T08:30:22.000Z",
      rawHash: "sha256:record-3",
      rawEnvelope: Object.freeze({}),
      responseHeaders: Object.freeze({}),
      licenseDecision: "PUBLIC_DOMAIN",
      data: Object.freeze({
        name: "Ritual Coffee",
        firstSaleDate: "2026-09-01",
        addressNumber: "1401",
        addressText: "E 5TH ST",
        city: "AUSTIN",
        state: "TX",
        zip: "78702",
      }),
    });

    expect(mapped.addressLine1).toBe("1401 E 5TH ST");
  });

  it("rejects unsupported sources and invalid coordinate pairs", () => {
    expect(() =>
      mapSignageSourceRecord({
        sourceKey: "google.places",
        sourceRecordId: "record-1",
        sourceUrl: "https://example.test/record-1",
        observedAt: "2026-09-02T08:30:22.000Z",
        rawHash: "sha256:record-1",
        rawEnvelope: Object.freeze({}),
        responseHeaders: Object.freeze({}),
        licenseDecision: "PUBLIC_DOMAIN",
        data: Object.freeze({ latitude: 30.2 }),
      }),
    ).toThrow("SIGNAGE_SOURCE_UNSUPPORTED");

    expect(() =>
      mapSignageSourceRecord({
        sourceKey: "texas.sales_tax_locations.austin",
        sourceRecordId: "record-2",
        sourceUrl: "https://example.test/record-2",
        observedAt: "2026-09-02T08:30:22.000Z",
        rawHash: "sha256:record-2",
        rawEnvelope: Object.freeze({}),
        responseHeaders: Object.freeze({}),
        licenseDecision: "PUBLIC_DOMAIN",
        data: Object.freeze({
          name: "Ritual Coffee",
          firstSaleDate: "2026-09-01",
          zip: "78701",
          latitude: 30.2,
        }),
      }),
    ).toThrow("COORDINATE_PAIR_INVALID");
  });
});
