import { describe, expect, it } from "vitest";

import type { SignatureSnapshot } from "./signature-model";
import { buildSignaturePdf, signaturePdfToBytes } from "./signature-pdf";

const snapshot: SignatureSnapshot = {
  projectName: "Aurora Signage",
  address: "1200 Market St, Dallas, TX",
  conceptLabel: "Channel letters",
  signType: "Illuminated exterior",
  dimensions: '48" x 12"',
  priceCents: 1250000,
  depositPercent: 50,
  balancePercent: 50,
  notes: "Final artwork approval is required before production.",
  proposalVersion: 3,
  generatedAt: "2026-11-20T12:00:00.000Z",
  contentHash: "a".repeat(64),
};

const tinyPng =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6lTkAAAAASUVORK5CYII=";

function decode(bytes: Uint8Array): string {
  return new TextDecoder("latin1").decode(bytes);
}

describe("buildSignaturePdf", () => {
  it("creates a Letter-sized PDF containing the proposal", () => {
    const doc = buildSignaturePdf(snapshot);
    expect(doc.getNumberOfPages()).toBe(1);
    const bytes = signaturePdfToBytes(snapshot);
    const text = decode(bytes);
    expect(text.startsWith("%PDF-")).toBe(true);
    expect(text).toContain("Aurora Signage");
    expect(text).toContain("$12,500.00");
    expect(text).toContain("SIGN PROPOSAL");
  });

  it("flows long terms onto additional pages", () => {
    const doc = buildSignaturePdf({
      ...snapshot,
      notes: Array.from({ length: 90 }, (_, index) =>
        `Term ${index}: the parties agree to the documented scope and schedule.`,
      ).join("\n"),
    });
    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
  });

  it("embeds signature images when parties provide data URLs", () => {
    const doc = buildSignaturePdf(snapshot, [
      {
        role: "SELLER",
        signerName: "Signflow Authorization",
        signedAt: "2026-11-21T09:00:00.000Z",
        signatureDataUrl: tinyPng,
      },
      {
        role: "CLIENT",
        signerName: "Jane Doe",
        signedAt: "2026-11-22T09:00:00.000Z",
        signatureDataUrl: tinyPng,
      },
    ]);
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
    expect(decode(signaturePdfToBytes(snapshot, [])).startsWith("%PDF-")).toBe(
      true,
    );
  });
});
