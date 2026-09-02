import { describe, expect, it } from "vitest";

import { createSourceFact, sourceFactIdentity } from "./signal";

const validSourceFact = {
  organizationId: "org_01",
  sourceKey: "austin-sign-permits",
  sourceRecordId: "permit-1001",
  sourceUrl: "https://data.austintexas.gov/resource/example/permit-1001",
  observedAt: "2026-09-01T08:00:00.000Z",
  rawHash: "sha256:9fd7f4f97b76",
  licenseDecision: "PUBLIC_DOMAIN" as const,
};

describe("createSourceFact", () => {
  it("freezes a complete provenance fact and exposes its stable identity", () => {
    const fact = createSourceFact(validSourceFact);

    expect(Object.isFrozen(fact)).toBe(true);
    expect(sourceFactIdentity(fact)).toBe(
      '["org_01","austin-sign-permits","permit-1001","sha256:9fd7f4f97b76"]',
    );
    expect(fact).toEqual(validSourceFact);
  });

  it.each([
    ["sourceKey", "", "SOURCE_KEY_REQUIRED"],
    ["sourceRecordId", "", "SOURCE_RECORD_ID_REQUIRED"],
    ["sourceUrl", "", "SOURCE_URL_REQUIRED"],
    ["rawHash", "", "RAW_HASH_REQUIRED"],
  ] as const)("rejects an empty %s", (field, value, expectedError) => {
    expect(() =>
      createSourceFact({ ...validSourceFact, [field]: value }),
    ).toThrow(expectedError);
  });

  it("rejects an observed time that is not a canonical UTC instant", () => {
    expect(() =>
      createSourceFact({
        ...validSourceFact,
        observedAt: "2026-09-01T08:00:00-05:00",
      }),
    ).toThrow("OBSERVED_AT_MUST_BE_UTC");
  });

  it("requires HTTPS because the database contract rejects plaintext provenance URLs", () => {
    expect(() =>
      createSourceFact({
        ...validSourceFact,
        sourceUrl: "http://data.example.test/record/1",
      }),
    ).toThrow("SOURCE_URL_INVALID");
  });

  it("uses an unambiguous identity when values contain separators", () => {
    const first = createSourceFact({
      ...validSourceFact,
      sourceRecordId: "permit:1001",
      rawHash: "sha256:abc",
    });
    const second = createSourceFact({
      ...validSourceFact,
      sourceRecordId: "permit",
      rawHash: "1001:sha256:abc",
    });

    expect(sourceFactIdentity(first)).not.toBe(sourceFactIdentity(second));
  });
});
