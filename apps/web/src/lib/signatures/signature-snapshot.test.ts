import { describe, expect, it } from "vitest";
import {
  parseSignatureSnapshot,
  proposalSignatureSnapshot,
  signatureSnapshotHash,
} from "./signature-snapshot";

describe("proposalSignatureSnapshot", () => {
  it("freezes a deterministic content hash for the same proposal content", () => {
    const input = {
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
    };
    const first = proposalSignatureSnapshot(input);
    const second = proposalSignatureSnapshot(input);
    expect(first.contentHash).toBe(second.contentHash);
    expect(first.contentHash).toMatch(/^[a-f0-9]{64}$/);
    expect(parseSignatureSnapshot(JSON.parse(JSON.stringify(first)))).toEqual(first);
  });

  it("changes the hash when price or terms change", () => {
    const base = {
      projectName: "Acme Co",
      address: "",
      conceptLabel: "Concept A",
      signType: "",
      dimensions: "",
      priceCents: 100000,
      depositPercent: 50,
      balancePercent: 50,
      notes: "",
      proposalVersion: 3,
      generatedAt: "2026-12-01T00:00:00.000Z",
    };
    const original = proposalSignatureSnapshot(base);
    const changed = proposalSignatureSnapshot({ ...base, priceCents: 100001 });
    expect(changed.contentHash).not.toBe(original.contentHash);
    expect(
      signatureSnapshotHash({ priceCents: 100000 }),
    ).not.toBe(signatureSnapshotHash({ priceCents: 100001 }));
  });

  it("rejects an incomplete parsed snapshot", () => {
    expect(parseSignatureSnapshot({ projectName: "Acme" })).toBeNull();
  });
});
