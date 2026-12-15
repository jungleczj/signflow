import { PDFDocument } from "pdf-lib";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  handlePartySignature,
  handleReadSignatureCeremony,
  handleRefreshSignatureDocument,
  handleSignatureDocument,
} from "./signature-http";
import type { SignatureServerDependencies } from "./server-signature-dependencies";

const snapshot = {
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

const ceremony = {
  ceremonyId: "c1",
  organizationId: "org1",
  projectId: 41,
  status: "SELLER_SIGNED",
  contentHash: snapshot.contentHash,
  snapshot,
  createdBy: "user1",
  parties: [],
};

function baseDeps(overrides: Partial<SignatureServerDependencies> = {}) {
  return {
    traceId: () => "trace",
    verifiedActor: async () => ({ userId: "user1", organizationId: "org1" }),
    readPrivateCeremony: async () => ceremony,
    readDocument: async () => null,
    uploadDocument: async () => undefined,
    deleteDocument: async () => undefined,
    storeDocument: async () => undefined,
    broadcastDocumentUpdate: async () => undefined,
    executeCeremony: async () => ({ version: 4 }),
    ...overrides,
  } as unknown as SignatureServerDependencies;
}

describe("handleSignatureDocument", () => {
  it("serves the frozen proposal PDF saved for the ceremony", async () => {
    const original = new TextEncoder().encode("%PDF-1.7\nfrozen proposal");
    const response = await handleSignatureDocument(
      new Request(
        "https://example.test/api/signatures/token/document?original=1",
      ),
      "token",
      baseDeps({
        readDocument: async () => ({
          bytes: original,
          contentType: "application/pdf",
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(original);
  });

  it("stamps the client signature into the proposal without adding a summary page", async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage([612, 792]);
    const original = new Uint8Array(await pdf.save());
    const signaturePng = new Uint8Array(
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2TpkAAAAASUVORK5CYII=",
        "base64",
      ),
    );
    const completedCeremony = {
      ...ceremony,
      status: "COMPLETED",
      parties: [
        {
          role: "CLIENT" as const,
          signerName: "Phoenix Guan",
          signedAt: "2026-12-01T10:30:46.000Z",
          objectPath: "org1/c1/CLIENT.png",
        },
      ],
    };

    const response = await handleSignatureDocument(
      new Request("https://example.test/api/signatures/token/document"),
      "token",
      baseDeps({
        readPrivateCeremony: async () => completedCeremony,
        readDocument: async () => ({
          bytes: original,
          contentType: "application/pdf",
        }),
        readSignatureImage: async () => ({
          bytes: signaturePng,
          contentType: "image/png",
        }),
      }),
    );

    expect(response.status).toBe(200);
    const signed = await PDFDocument.load(await response.arrayBuffer());
    expect(signed.getPageCount()).toBe(1);
  });

  it("serves the archived SIGNED.pdf without re-stamping", async () => {
    const archived = new TextEncoder().encode("%PDF-1.7\narchived signed copy");
    const readSignatureImage = vi.fn(async () => ({
      bytes: new Uint8Array([1]),
      contentType: "image/png",
    }));
    const uploadDocument = vi.fn(async () => undefined);
    const response = await handleSignatureDocument(
      new Request("https://example.test/api/signatures/token/document?download=1"),
      "token",
      baseDeps({
        readPrivateCeremony: async () => ({
          ...ceremony,
          status: "COMPLETED",
        }),
        readDocument: async (objectPath) =>
          objectPath.endsWith("/SIGNED.pdf")
            ? { bytes: archived, contentType: "application/pdf" }
            : null,
        readSignatureImage,
        uploadDocument,
      }),
    );

    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(archived);
    expect(readSignatureImage).not.toHaveBeenCalled();
    expect(uploadDocument).not.toHaveBeenCalled();
    expect(response.headers.get("content-disposition")).toContain("attachment");
  });

  it("retries the workflow advance when a completed ceremony is read", async () => {
    const executeCeremony = vi.fn(async () => ({ version: 4 }));
    const original = new TextEncoder().encode("%PDF-1.7\nfrozen proposal");
    await handleSignatureDocument(
      new Request("https://example.test/api/signatures/token/document"),
      "token",
      baseDeps({
        readPrivateCeremony: async () => ({ ...ceremony, status: "COMPLETED" }),
        readDocument: async () => ({
          bytes: original,
          contentType: "application/pdf",
        }),
        executeCeremony,
      }),
    );
    expect(executeCeremony).toHaveBeenCalledWith({
      ceremonyId: ceremony.ceremonyId,
      expectedVersion: snapshot.proposalVersion,
    });
  });

  it("does not fall back to the signature summary when the proposal PDF is missing", async () => {
    const response = await handleSignatureDocument(
      new Request(
        "https://example.test/api/signatures/token/document?original=1",
      ),
      "token",
      baseDeps(),
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      code: "SIGNATURE_DOCUMENT_UNAVAILABLE",
    });
  });
});

describe("handleRefreshSignatureDocument", () => {
  it.each(["SELLER_SIGNED", "COMPLETED"])(
    "protects the %s proposal from a revised budget or mockup",
    async (status) => {
      const form = new FormData();
      form.set("token", "token");
      form.set("projectId", "41");
      form.set(
        "proposalPdf",
        new File([new Uint8Array(1200).fill(65)], "proposal.pdf", {
          type: "application/pdf",
        }),
      );
      const uploadDocument = vi.fn();
      const deleteDocument = vi.fn();
      const response = await handleRefreshSignatureDocument(
        new Request("https://example.test/api/signatures/refresh-document", {
          method: "POST",
          body: form,
        }),
        baseDeps({
          readPrivateCeremony: async () => ({ ...ceremony, status }),
          readDocument: async () => ({
            bytes: new Uint8Array([1]),
            contentType: "application/pdf",
          }),
          uploadDocument,
          deleteDocument,
        }),
      );
      expect(response.status).toBe(409);
      expect(uploadDocument).not.toHaveBeenCalled();
      expect(deleteDocument).not.toHaveBeenCalled();
    },
  );

  it("refuses to replace or delete the archived SIGNED.pdf even if ORIGINAL.pdf is missing", async () => {
    const deleted: string[] = [];
    const form = new FormData();
    form.set("token", "token");
    form.set("projectId", "41");
    form.set(
      "proposalPdf",
      new File([new Uint8Array(1200).fill(65)], "proposal.pdf", {
        type: "application/pdf",
      }),
    );

    const response = await handleRefreshSignatureDocument(
      new Request("https://example.test/api/signatures/refresh-document", {
        method: "POST",
        body: form,
      }),
      baseDeps({
        readDocument: async (objectPath) =>
          objectPath.endsWith("/SIGNED.pdf")
            ? { bytes: new Uint8Array([1]), contentType: "application/pdf" }
            : null,
        deleteDocument: async (objectPath) => {
          deleted.push(objectPath);
        },
      }),
    );

    expect(response.status).toBe(409);
    expect(deleted).toEqual([]);
  });

  it("uploads the current proposal PDF to the existing ceremony path", async () => {
    const uploads: { path: string; bytes: Uint8Array }[] = [];
    const broadcasts: string[] = [];
    const form = new FormData();
    form.set("token", "token");
    form.set("projectId", "41");
    form.set(
      "proposalPdf",
      new File([new Uint8Array(1200).fill(65)], "proposal.pdf", {
        type: "application/pdf",
      }),
    );

    const response = await handleRefreshSignatureDocument(
      new Request("https://example.test/api/signatures/refresh-document", {
        method: "POST",
        body: form,
      }),
      baseDeps({
        uploadDocument: async (path, bytes) => {
          uploads.push({ path, bytes });
        },
        broadcastDocumentUpdate: async (ceremonyId, kind) => {
          broadcasts.push(`${ceremonyId}:${kind}`);
        },
      }),
    );

    expect(response.status).toBe(200);
    expect(uploads).toHaveLength(1);
    expect(uploads[0]?.path).toBe("org1/c1/ORIGINAL.pdf");
    expect(broadcasts).toEqual(["c1:ORIGINAL"]);
  });
});

describe("handlePartySignature", () => {
  it("returns the client's signature data URL for the seller to render", async () => {
    const completedCeremony = {
      ...ceremony,
      ceremonyId: "c1",
      status: "COMPLETED",
      parties: [
        {
          role: "CLIENT",
          signerName: "Phoenix Guan",
          signedAt: "2026-12-01T10:30:46.000Z",
          objectPath: "org1/c1/CLIENT.png",
        },
      ],
    };
    const response = await handlePartySignature(
      "token",
      "CLIENT",
      baseDeps({
        readPrivateCeremony: async () => completedCeremony as never,
        readSignatureImage: async () => ({
          bytes: new Uint8Array([1, 2, 3]),
          contentType: "image/png",
        }),
      }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ceremonyId?: string;
      signatureDataUrl?: string;
      status?: string;
    };
    expect(body.ceremonyId).toBe("c1");
    expect(body.status).toBe("COMPLETED");
    expect(body.signatureDataUrl).toBe(
      `data:image/png;base64,${Buffer.from([1, 2, 3]).toString("base64")}`,
    );
  });

  it("returns a null signature when the party has not signed", async () => {
    const response = await handlePartySignature(
      "token",
      "CLIENT",
      baseDeps(),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { signatureDataUrl?: string | null };
    expect(body.signatureDataUrl).toBeNull();
  });

  it("retries the workflow advance when a completed ceremony is fetched", async () => {
    const executeCeremony = vi.fn(async () => ({ version: 4 }));
    await handlePartySignature(
      "token",
      "CLIENT",
      baseDeps({
        readPrivateCeremony: async () =>
          ({ ...ceremony, status: "COMPLETED" }) as never,
        readSignatureImage: async () => null,
        executeCeremony,
      }),
    );
    expect(executeCeremony).toHaveBeenCalledWith({
      ceremonyId: ceremony.ceremonyId,
      expectedVersion: snapshot.proposalVersion,
    });
  });
});

describe("handleReadSignatureCeremony", () => {
  const publicView = {
    ceremonyId: "c1",
    status: "COMPLETED",
    snapshot,
    parties: [],
    expiresAt: "2026-12-31T00:00:00.000Z",
    hasSignedPdf: true,
  };

  it("retries the workflow advance when a completed ceremony is polled", async () => {
    const executeCeremony = vi.fn(async () => ({ version: 4 }));
    const response = await handleReadSignatureCeremony(
      "token",
      baseDeps({
        readPublicCeremony: async () => publicView as never,
        readPrivateCeremony: async () =>
          ({ ...ceremony, status: "COMPLETED" }) as never,
        executeCeremony,
      }),
    );
    expect(response.status).toBe(200);
    expect(executeCeremony).toHaveBeenCalledWith({
      ceremonyId: ceremony.ceremonyId,
      expectedVersion: snapshot.proposalVersion,
    });
  });

  it("does not retry before the ceremony is completed", async () => {
    const executeCeremony = vi.fn(async () => ({ version: 4 }));
    const response = await handleReadSignatureCeremony(
      "token",
      baseDeps({
        readPublicCeremony: async () =>
          ({ ...publicView, status: "SELLER_SIGNED" }) as never,
        executeCeremony,
      }),
    );
    expect(response.status).toBe(200);
    expect(executeCeremony).not.toHaveBeenCalled();
  });
});
