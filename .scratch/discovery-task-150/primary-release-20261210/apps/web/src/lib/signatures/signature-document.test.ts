import { describe, expect, it } from "vitest";
import { signatureDocumentBytes } from "./signature-document";
import { proposalSignatureSnapshot } from "./signature-snapshot";

describe("signatureDocumentBytes", () => {
  it("generates a real PDF containing frozen proposal content", () => {
    const snapshot = proposalSignatureSnapshot({
      projectName: "Acme Co",
      address: "75 W Center St",
      conceptLabel: "Concept A",
      signType: "Channel letters",
      dimensions: '24" W × 12" H',
      priceCents: 1234567,
      depositPercent: 50,
      balancePercent: 50,
      notes: "Lead time 4 weeks",
      proposalVersion: 7,
      generatedAt: "2026-12-01T00:00:00.000Z",
    });
    const bytes = signatureDocumentBytes(snapshot, [
      {
        role: "SELLER",
        signerName: "Signflow authorization",
        signedAt: "2026-12-01T01:00:00.000Z",
      },
      {
        role: "CLIENT",
        signerName: "Jane Doe",
        signedAt: "2026-12-01T02:00:00.000Z",
      },
    ]);
    const pdf = Buffer.from(bytes).toString("latin1");
    expect(pdf.startsWith("%PDF-")).toBe(true);
    expect(pdf).toContain("/Type /Page");
    expect(pdf).toContain("Acme Co");
  });
});
