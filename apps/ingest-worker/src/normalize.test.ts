import { describe, expect, it } from "vitest";

import type { PreparedIngestion } from "@signflow/opportunity-core";

import { toDatabaseRecords } from "./normalize";

describe("database ingestion serialization", () => {
  it("preserves raw evidence and excludes business payload from outbox concerns", () => {
    const prepared = {
      records: [
        {
          raw: {
            sourceRecordId: "valid-1",
            sourceUrl: "https://example.test/valid-1",
            observedAt: "2026-09-02T08:30:22.000Z",
            rawHash: "sha256:valid-1",
            licenseDecision: "PUBLIC_DOMAIN",
            rawEnvelope: { phone: "private" },
            responseHeaders: { etag: '"v1"' },
          },
          signal: {
            signalType: "NEW_BUSINESS_REGISTRATION",
            evidence: { name: "Ritual Coffee" },
          },
        },
      ],
      quarantinedRecords: [
        {
          raw: {
            sourceRecordId: "bad-1",
            sourceUrl: "https://example.test/bad-1",
            observedAt: "2026-09-02T08:30:22.000Z",
            rawHash: "sha256:bad-1",
            licenseDecision: "PUBLIC_DOMAIN",
            rawEnvelope: { unexpected: true },
            responseHeaders: {},
          },
          reason: "SCHEMA_DRIFT",
        },
      ],
    } as unknown as PreparedIngestion;

    expect(toDatabaseRecords(prepared)).toEqual([
      expect.objectContaining({
        sourceRecordId: "valid-1",
        rawPayload: { phone: "private" },
        signal: expect.objectContaining({
          signalType: "NEW_BUSINESS_REGISTRATION",
        }),
      }),
      expect.objectContaining({
        sourceRecordId: "bad-1",
        rawPayload: { unexpected: true },
        quarantineReason: "SCHEMA_DRIFT",
      }),
    ]);
    expect(toDatabaseRecords(prepared)[1]).not.toHaveProperty("signal");
  });
});
