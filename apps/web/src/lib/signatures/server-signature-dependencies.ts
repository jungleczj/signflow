import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { createServerSupabaseClient } from "../supabase/server";
import { createServerSecretSupabaseClient } from "../supabase/server-secret";
import type { ProposalSignatureSnapshot } from "./signature-snapshot";

export const SIGNATURE_BUCKET = "signature-evidence";

export type SignatureCeremonyView = Readonly<{
  ceremonyId: string;
  status: string;
  snapshot: ProposalSignatureSnapshot;
  parties: readonly Readonly<{
    role: "SELLER" | "CLIENT";
    signerName: string;
    signedAt: string | null;
  }>[];
  expiresAt: string;
  hasSignedPdf: boolean;
}>;

export type SignaturePrivateView = Readonly<{
  ceremonyId: string;
  organizationId: string;
  projectId: number;
  status: string;
  contentHash: string;
  snapshot: ProposalSignatureSnapshot;
  createdBy: string;
  parties: readonly Readonly<{
    role: "SELLER" | "CLIENT";
    signerName: string;
    signedAt: string | null;
    objectPath: string | null;
  }>[];
}>;

export interface SignatureServerDependencies {
  traceId(): string;
  verifiedActor(): Promise<Readonly<{
    userId: string;
    organizationId: string;
  }> | null>;
  createCeremony(input: {
    id: string;
    organizationId: string;
    createdBy: string;
    projectId: number;
    proposalVersion: number;
    snapshot: ProposalSignatureSnapshot;
    signerName: string;
    sellerObjectPath: string;
    sellerSha256: string;
    ipHash: string;
    userAgentHash: string;
    tokenId: string;
    tokenHash: string;
    expiresAt: string;
    idempotencyKey: string;
  }): Promise<{ ceremonyId: string; replayed: boolean }>;
  uploadSignature(
    objectPath: string,
    bytes: Uint8Array,
    contentType: string,
  ): Promise<void>;
  readPublicCeremony(tokenHash: string): Promise<SignatureCeremonyView | null>;
  readPrivateCeremony(tokenHash: string): Promise<SignaturePrivateView | null>;
  submitClientSignature(input: {
    tokenHash: string;
    signerName: string;
    objectPath: string;
    sha256: string;
    ipHash: string;
    userAgentHash: string;
    idempotencyKey: string;
  }): Promise<{ ceremonyId: string; status: string; replayed: boolean }>;
  readSignatureImage(
    objectPath: string,
  ): Promise<Readonly<{ bytes: Uint8Array; contentType: string }> | null>;
  readDocument(
    objectPath: string,
  ): Promise<Readonly<{ bytes: Uint8Array; contentType: string }> | null>;
  uploadDocument(objectPath: string, bytes: Uint8Array): Promise<void>;
  deleteDocument(objectPath: string): Promise<void>;
  storeDocument(input: {
    ceremonyId: string;
    kind: "ORIGINAL" | "SIGNED";
    objectPath: string;
    sha256: string;
  }): Promise<void>;
  broadcastDocumentUpdate(
    ceremonyId: string,
    kind: "ORIGINAL" | "SIGNED",
  ): Promise<void>;
  executeCeremony(input: {
    ceremonyId: string;
    expectedVersion: number;
  }): Promise<{ version: number }>;
}

export async function createSignatureServerDependencies(): Promise<SignatureServerDependencies> {
  const requestClient = await createServerSupabaseClient();
  const admin = createServerSecretSupabaseClient();

  async function verifiedActor() {
    const { data, error } = await requestClient.auth.getClaims();
    if (error || typeof data?.claims?.sub !== "string") return null;
    const userId = data.claims.sub;
    const { data: membership, error: membershipError } = await requestClient
      .from("active_memberships")
      .select("organization_id, user_id, status")
      .eq("user_id", userId)
      .eq("status", "active")
      .limit(1)
      .maybeSingle();
    if (
      membershipError ||
      !membership?.organization_id ||
      !membership?.user_id
    ) {
      return null;
    }
    return {
      userId: String(membership.user_id),
      organizationId: String(membership.organization_id),
    };
  }

  return {
    traceId: () => randomUUID(),
    verifiedActor,
    async createCeremony(input) {
      const { data, error } = await admin.rpc("create_signature_ceremony", {
        p_id: input.id,
        p_organization_id: input.organizationId,
        p_created_by: input.createdBy,
        p_project_id: input.projectId,
        p_proposal_version: input.proposalVersion,
        p_content_hash: input.snapshot.contentHash,
        p_snapshot: input.snapshot,
        p_seller_signer_name: input.signerName,
        p_seller_object_path: input.sellerObjectPath,
        p_seller_sha256: input.sellerSha256,
        p_ip_hash: input.ipHash,
        p_user_agent_hash: input.userAgentHash,
        p_token_id: input.tokenId,
        p_token_hash: input.tokenHash,
        p_expires_at: input.expiresAt,
        p_idempotency_key: input.idempotencyKey,
      });
      if (error) throw new Error(error.message);
      if (!data || typeof data !== "object") {
        throw new Error("SIGNATURE_CREATE_RESULT_INVALID");
      }
      const result = data as { ceremonyId?: unknown; replayed?: unknown };
      if (typeof result.ceremonyId !== "string") {
        throw new Error("SIGNATURE_CREATE_RESULT_INVALID");
      }
      return {
        ceremonyId: result.ceremonyId,
        replayed: result.replayed === true,
      };
    },
    async uploadSignature(objectPath, bytes, contentType) {
      const { error } = await admin.storage
        .from(SIGNATURE_BUCKET)
        .upload(objectPath, Buffer.from(bytes), {
          cacheControl: "31536000",
          contentType,
          upsert: false,
        });
      if (error) throw new Error(error.message);
    },
    async readPublicCeremony(tokenHash) {
      const { data, error } = await admin.rpc("get_signature_ceremony", {
        p_token_hash: tokenHash,
      });
      if (error) return null;
      return normalizePublicCeremony(data);
    },
    async readPrivateCeremony(tokenHash) {
      const { data, error } = await admin.rpc(
        "get_signature_ceremony_private",
        {
          p_token_hash: tokenHash,
        },
      );
      if (error || !data) return null;
      return normalizePrivateCeremony(data);
    },
    async submitClientSignature(input) {
      const { data, error } = await admin.rpc("submit_client_signature", {
        p_token_hash: input.tokenHash,
        p_signer_name: input.signerName,
        p_object_path: input.objectPath,
        p_sha256: input.sha256,
        p_ip_hash: input.ipHash,
        p_user_agent_hash: input.userAgentHash,
        p_consent: true,
        p_idempotency_key: input.idempotencyKey,
      });
      if (error) throw new Error(error.message);
      if (!data || typeof data !== "object") {
        throw new Error("SIGNATURE_SUBMIT_RESULT_INVALID");
      }
      const result = data as {
        ceremonyId?: unknown;
        status?: unknown;
        replayed?: unknown;
      };
      if (typeof result.ceremonyId !== "string") {
        throw new Error("SIGNATURE_SUBMIT_RESULT_INVALID");
      }
      return {
        ceremonyId: result.ceremonyId,
        status: typeof result.status === "string" ? result.status : "COMPLETED",
        replayed: result.replayed === true,
      };
    },
    async readSignatureImage(objectPath) {
      const { data, error } = await admin.storage
        .from(SIGNATURE_BUCKET)
        .download(objectPath);
      if (error || !data) return null;
      return {
        bytes: new Uint8Array(await data.arrayBuffer()),
        contentType: data.type || "image/png",
      };
    },
    async readDocument(objectPath) {
      const { data, error } = await admin.storage
        .from(SIGNATURE_BUCKET)
        .download(objectPath);
      if (error || !data) return null;
      return {
        bytes: new Uint8Array(await data.arrayBuffer()),
        contentType: data.type || "application/pdf",
      };
    },
    async uploadDocument(objectPath, bytes) {
      const { error } = await admin.storage
        .from(SIGNATURE_BUCKET)
        .upload(objectPath, Buffer.from(bytes), {
          cacheControl: "31536000",
          contentType: "application/pdf",
          upsert: false,
        });
      if (error) throw new Error(error.message);
    },
    async deleteDocument(objectPath) {
      const { error } = await admin.storage
        .from(SIGNATURE_BUCKET)
        .remove([objectPath]);
      if (error) throw new Error(error.message);
    },
    async storeDocument(input) {
      const { error } = await admin.rpc("store_signature_document", {
        p_ceremony_id: input.ceremonyId,
        p_kind: input.kind,
        p_object_path: input.objectPath,
        p_sha256: input.sha256,
      });
      if (error) throw new Error(error.message);
    },
    async broadcastDocumentUpdate(ceremonyId, kind) {
      const { error } = await admin.rpc("broadcast_signature_document_update", {
        p_ceremony_id: ceremonyId,
        p_kind: kind,
      });
      if (error) throw new Error(error.message);
    },
    async executeCeremony(input) {
      const { data, error } = await admin.rpc("execute_signature_ceremony", {
        p_ceremony_id: input.ceremonyId,
        p_expected_version: input.expectedVersion,
      });
      if (error) throw new Error(error.message);
      const version = Number(
        (data as { resultingVersion?: unknown } | null)?.resultingVersion,
      );
      if (!Number.isInteger(version) || version <= 0) {
        throw new Error("SIGNATURE_EXECUTE_RESULT_INVALID");
      }
      return { version };
    },
  };
}

export function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function normalizePublicCeremony(value: unknown): SignatureCeremonyView | null {
  if (!value || typeof value !== "object") return null;
  const root = value as Record<string, unknown>;
  if (typeof root.ceremonyId !== "string" || !root.snapshot) return null;
  return {
    ceremonyId: root.ceremonyId,
    status: typeof root.status === "string" ? root.status : "CREATED",
    snapshot: root.snapshot as ProposalSignatureSnapshot,
    parties: Array.isArray(root.parties)
      ? (root.parties as Record<string, unknown>[]).map((party) => ({
          role: party.role === "CLIENT" ? "CLIENT" : "SELLER",
          signerName: String(party.signerName ?? ""),
          signedAt: typeof party.signedAt === "string" ? party.signedAt : null,
        }))
      : [],
    expiresAt: String(root.expiresAt ?? ""),
    hasSignedPdf: root.hasSignedPdf === true,
  };
}

function normalizePrivateCeremony(value: unknown): SignaturePrivateView | null {
  const publicView = normalizePublicCeremony(value);
  if (!publicView) return null;
  const root = value as Record<string, unknown>;
  const partiesRaw = Array.isArray(root.parties)
    ? (root.parties as Record<string, unknown>[])
    : [];
  return {
    ceremonyId: publicView.ceremonyId,
    organizationId: String(root.organizationId ?? ""),
    projectId: Number(root.projectId ?? 0),
    status: publicView.status,
    contentHash: publicView.snapshot.contentHash,
    snapshot: publicView.snapshot,
    createdBy: String(root.createdBy ?? ""),
    parties: partiesRaw.map((party) => ({
      role: party.role === "CLIENT" ? "CLIENT" : "SELLER",
      signerName: String(party.signerName ?? ""),
      signedAt: typeof party.signedAt === "string" ? party.signedAt : null,
      objectPath:
        typeof party.objectPath === "string" ? party.objectPath : null,
    })),
  };
}
