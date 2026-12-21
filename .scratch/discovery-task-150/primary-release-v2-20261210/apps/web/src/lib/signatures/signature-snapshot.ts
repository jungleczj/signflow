import { sha256Hex } from "./signature-hash";

export type ProposalSignatureSnapshot = Readonly<{
  projectName: string;
  address: string;
  conceptLabel: string;
  signType: string;
  dimensions: string;
  priceCents: number;
  depositPercent: number;
  balancePercent: number;
  notes: string;
  proposalVersion: number;
  generatedAt: string;
  contentHash: string;
}>;

export type SignaturePartyRole = "SELLER" | "CLIENT";

export type SignaturePartyEvidence = Readonly<{
  role: SignaturePartyRole;
  signerName: string;
  signedAt: string;
  signatureDataUrl?: string | null;
}>;

export function proposalSignatureSnapshot(input: {
  projectName: string;
  address: string;
  conceptLabel: string;
  signType: string;
  dimensions: string;
  priceCents: number;
  depositPercent: number;
  balancePercent: number;
  notes: string;
  proposalVersion: number;
  generatedAt?: string;
}): ProposalSignatureSnapshot {
  const generatedAt = input.generatedAt ?? new Date().toISOString();
  const base = {
    projectName: input.projectName.trim() || "Project",
    address: input.address.trim(),
    conceptLabel: input.conceptLabel.trim() || "Concept",
    signType: input.signType.trim(),
    dimensions: input.dimensions.trim(),
    priceCents: Math.max(0, Math.floor(input.priceCents) || 0),
    depositPercent: clampPercent(input.depositPercent),
    balancePercent: clampPercent(input.balancePercent),
    notes: input.notes.trim(),
    proposalVersion: Math.max(1, Math.floor(input.proposalVersion) || 1),
    generatedAt,
  };
  return {
    ...base,
    contentHash: signatureSnapshotHash(base),
  };
}

export function signatureSnapshotHash(
  value: Readonly<Record<string, unknown>>,
): string {
  return sha256Hex(JSON.stringify(value));
}

export function parseSignatureSnapshot(value: unknown): ProposalSignatureSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const root = value as Record<string, unknown>;
  const text = (key: string) =>
    typeof root[key] === "string" ? String(root[key]) : "";
  const number = (key: string) =>
    typeof root[key] === "number" && Number.isFinite(root[key])
      ? Number(root[key])
      : 0;
  const hash = text("contentHash");
  if (
    !hash ||
    !text("projectName") ||
    !text("generatedAt") ||
    number("proposalVersion") < 1
  ) {
    return null;
  }
  return {
    projectName: text("projectName"),
    address: text("address"),
    conceptLabel: text("conceptLabel"),
    signType: text("signType"),
    dimensions: text("dimensions"),
    priceCents: number("priceCents"),
    depositPercent: number("depositPercent"),
    balancePercent: number("balancePercent"),
    notes: text("notes"),
    proposalVersion: number("proposalVersion"),
    generatedAt: text("generatedAt"),
    contentHash: hash,
  };
}

function clampPercent(value: number): number {
  const parsed = Number.isFinite(value) ? Math.round(value) : 0;
  return Math.max(0, Math.min(100, parsed));
}
