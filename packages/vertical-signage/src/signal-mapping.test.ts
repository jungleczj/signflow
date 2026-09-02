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
    ["austin.sign_banner_permits", "SIGN_PERMIT"],
    ["austin.construction_permits.commercial", "TENANT_IMPROVEMENT"],
    ["austin.certificates_of_occupancy", "CERTIFICATE_OF_OCCUPANCY"],
    ["texas.sales_tax_locations.austin", "NEW_BUSINESS_REGISTRATION"],
  ] as const)("maps %s deterministically", (sourceKey, signalType) => {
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
        zip: "78701",
        naics: "722515",
      }),
    });

    expect(mapped.signalType).toBe(signalType);
    expect(mapped.businessName).toBe(
      sourceKey === "texas.sales_tax_locations.austin"
        ? "Ritual Coffee"
        : undefined,
    );
    expect(mapped.postalCode).toBe("78701");
    expect(mapped.effectiveAt).toBe("2026-09-01T00:00:00.000Z");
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
