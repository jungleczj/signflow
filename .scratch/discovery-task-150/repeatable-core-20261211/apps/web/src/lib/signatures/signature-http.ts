import { createHash, randomBytes, randomUUID } from "node:crypto";
import { stampClientSignatureIntoProposalPdf } from "./proposal-signature-stamp";
import { loadSignatureFontBytes } from "./signature-font";
import { signatureFileIssue, signatureImageHasInk } from "./signature-image";
import {
  parseSignatureSnapshot,
  type SignaturePartyEvidence,
} from "./signature-snapshot";
import type {
  SignatureServerDependencies,
  SignaturePrivateView,
} from "./server-signature-dependencies";
import { tokenHash } from "./server-signature-dependencies";

const IDEMPOTENCY_PATTERN = /^[A-Za-z0-9._:-]{8,200}$/;
const TOKEN_TTL_HOURS = 72;

export async function handleCreateSignatureCeremony(
  request: Request,
  deps: SignatureServerDependencies,
): Promise<Response> {
  const traceId = deps.traceId();
  const headers = jsonHeaders(traceId);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json("SIGNATURE_BODY_INVALID", 400, headers);
  }

  const actor = await deps.verifiedActor().catch(() => null);
  if (!actor) return json("SIGNATURE_UNAUTHORIZED", 401, headers);

  const projectId = positiveInteger(form.get("projectId"));
  const expectedVersion = positiveInteger(form.get("expectedVersion"));
  const snapshot = parseSignatureSnapshotJson(form.get("snapshot"));
  const signerName = normalizeName(form.get("signerName"));
  const file = form.get("signature");
  const proposalPdf = form.get("proposalPdf");
  if (
    !projectId ||
    !expectedVersion ||
    !snapshot ||
    !signerName ||
    snapshot.proposalVersion !== expectedVersion
  ) {
    return json("SIGNATURE_CEREMONY_INPUT_INVALID", 400, headers);
  }
  if (!(file instanceof File) || signatureFileIssue(file)) {
    return json("SIGNATURE_FILE_INVALID", 400, headers);
  }
  if (!(proposalPdf instanceof File) || proposalPdfFileIssue(proposalPdf)) {
    return json("SIGNATURE_PDF_INVALID", 400, headers);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!(await signatureImageHasInk(bytes))) {
    return json("SIGNATURE_IMAGE_BLANK", 422, headers);
  }

  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + TOKEN_TTL_HOURS * 60 * 60 * 1000,
  ).toISOString();
  const ceremonyId = randomUUID();
  const objectPath = `${actor.organizationId}/${ceremonyId}/SELLER.png`;
  const idempotencyKey = idempotencyFrom(request, `seller:${ceremonyId}`);
  const ipHash = hashIdentity(clientIdentity(request));
  const userAgentHash = hashIdentity(request.headers.get("user-agent") ?? "");

  try {
    await deps.uploadSignature(objectPath, bytes, file.type);
    const proposalBytes = new Uint8Array(await proposalPdf.arrayBuffer());
    const result = await deps.createCeremony({
      id: ceremonyId,
      organizationId: actor.organizationId,
      createdBy: actor.userId,
      projectId,
      proposalVersion: expectedVersion,
      snapshot,
      signerName,
      sellerObjectPath: objectPath,
      sellerSha256: sha256(bytes),
      ipHash,
      userAgentHash,
      tokenId: randomUUID(),
      tokenHash: tokenHash(token),
      expiresAt,
      idempotencyKey,
    });
    const documentPath = `${actor.organizationId}/${result.ceremonyId}/ORIGINAL.pdf`;
    await deps.uploadDocument(documentPath, proposalBytes);
    await deps.storeDocument({
      ceremonyId: result.ceremonyId,
      kind: "ORIGINAL",
      objectPath: documentPath,
      sha256: sha256(proposalBytes),
    });
    await deps
      .broadcastDocumentUpdate(result.ceremonyId, "ORIGINAL")
      .catch(() => undefined);
    const signUrl = new URL(`/sign/${token}`, new URL(request.url).origin);
    return Response.json(
      {
        ceremonyId: result.ceremonyId,
        token,
        signUrl: signUrl.toString(),
        status: "SELLER_SIGNED",
        expiresAt,
      },
      { status: 201, headers },
    );
  } catch (error) {
    return mapFailure(error, headers);
  }
}

/**
 * Replace the frozen proposal PDF attached to an existing ceremony with the
 * current proposal pages. This repairs links created before the full proposal
 * PDF capture existed, and keeps an already-shared link in sync when the seller
 * exports a revised proposal.
 */
export async function handleRefreshSignatureDocument(
  request: Request,
  deps: SignatureServerDependencies,
): Promise<Response> {
  const traceId = deps.traceId();
  const headers = jsonHeaders(traceId);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json("SIGNATURE_BODY_INVALID", 400, headers);
  }

  const actor = await deps.verifiedActor().catch(() => null);
  if (!actor) return json("SIGNATURE_UNAUTHORIZED", 401, headers);

  const token = normalizeToken(form.get("token"));
  const projectId = positiveInteger(form.get("projectId"));
  const proposalPdf = form.get("proposalPdf");
  if (!token || !projectId || !(proposalPdf instanceof File)) {
    return json("SIGNATURE_DOCUMENT_INPUT_INVALID", 400, headers);
  }
  if (proposalPdfFileIssue(proposalPdf)) {
    return json("SIGNATURE_PDF_INVALID", 400, headers);
  }

  const ceremony = await deps
    .readPrivateCeremony(tokenHash(token))
    .catch(() => null);
  if (!ceremony) return json("SIGNATURE_LINK_INVALID", 404, headers);
  if (
    ceremony.projectId !== projectId ||
    ceremony.organizationId !== actor.organizationId
  ) {
    return json("SIGNATURE_FORBIDDEN", 403, headers);
  }

  const bytes = new Uint8Array(await proposalPdf.arrayBuffer());
  const objectPath = `${ceremony.organizationId}/${ceremony.ceremonyId}/ORIGINAL.pdf`;
  try {
    await deps.uploadDocument(objectPath, bytes);
    await deps
      .storeDocument({
        ceremonyId: ceremony.ceremonyId,
        kind: "ORIGINAL",
        objectPath,
        sha256: sha256(bytes),
      })
      .catch((error: unknown) => {
        // Old ceremonies may already have a row with the same object path and
        // an outdated hash. The object is updated in place, so the client reads
        // the refreshed bytes regardless of the stale evidence hash.
        const message = error instanceof Error ? error.message : String(error);
        if (!message.includes("SIGNATURE_DOCUMENT_CONFLICT")) throw error;
      });
    // The archived SIGNED.pdf was stamped from the previous frozen proposal.
    // Drop it so the next read re-stamps against the freshly synced document.
    await deps
      .deleteDocument(
        `${ceremony.organizationId}/${ceremony.ceremonyId}/SIGNED.pdf`,
      )
      .catch(() => undefined);
    await deps
      .broadcastDocumentUpdate(ceremony.ceremonyId, "ORIGINAL")
      .catch(() => undefined);
    // A previously signed ceremony whose workflow advance failed transiently
    // would keep the proposal stuck on "Awaiting signatures". Retrying here is
    // safe: the RPC deduplicates replayed execution events.
    if (ceremony.status === "COMPLETED") {
      await deps
        .executeCeremony({
          ceremonyId: ceremony.ceremonyId,
          expectedVersion: ceremony.snapshot.proposalVersion,
        })
        .catch(() => undefined);
    }
    return Response.json(
      { ceremonyId: ceremony.ceremonyId, refreshed: true },
      { headers },
    );
  } catch (error) {
    return mapFailure(error, headers);
  }
}

export async function handleReadSignatureCeremony(
  token: string,
  deps: SignatureServerDependencies,
): Promise<Response> {
  const traceId = deps.traceId();
  const headers = jsonHeaders(traceId);
  try {
    const view = await deps.readPublicCeremony(tokenHash(token));
    if (!view) return json("SIGNATURE_LINK_INVALID", 404, headers);
    if (view.status === "REVOKED")
      return json("SIGNATURE_LINK_REVOKED", 410, headers);
    if (view.expiresAt && Date.parse(view.expiresAt) < Date.now()) {
      return json("SIGNATURE_LINK_EXPIRED", 410, headers);
    }
    // The signing page polls this endpoint after submission. Use read paths as
    // another idempotent retry point for a workflow advance that may have
    // failed transiently when the ceremony was completed.
    if (view.status === "COMPLETED") {
      const privateView = await deps
        .readPrivateCeremony(tokenHash(token))
        .catch(() => null);
      if (privateView) {
        await deps
          .executeCeremony({
            ceremonyId: privateView.ceremonyId,
            expectedVersion: privateView.snapshot.proposalVersion,
          })
          .catch(() => undefined);
      }
    }
    return Response.json(view, { headers });
  } catch (error) {
    return mapFailure(error, headers);
  }
}

/**
 * Return the client's signature as a data URL. The signing token is itself the
 * authorization credential and is held by the seller in the shared link, so a
 * seller can render the returned mark back into their own proposal signature
 * block. The public ceremony view deliberately omits signature images, hence
 * this dedicated endpoint backed by the private view.
 */
export async function handlePartySignature(
  token: string,
  role: "CLIENT" | "SELLER",
  deps: SignatureServerDependencies,
): Promise<Response> {
  const traceId = deps.traceId();
  const headers = jsonHeaders(traceId);
  const ceremony = await deps.readPrivateCeremony(tokenHash(token));
  if (!ceremony) return json("SIGNATURE_LINK_INVALID", 404, headers);
  // The seller proposal page fetches this endpoint after the client signs.
  // Retrying here makes the milestone advance even if the original submit-time
  // workflow call failed, without affecting the signature payload itself.
  if (ceremony.status === "COMPLETED") {
    await deps
      .executeCeremony({
        ceremonyId: ceremony.ceremonyId,
        expectedVersion: ceremony.snapshot.proposalVersion,
      })
      .catch(() => undefined);
  }
  const party = ceremony.parties.find((entry) => entry.role === role);
  if (!party?.objectPath) {
    return Response.json(
      {
        role,
        ceremonyId: ceremony.ceremonyId,
        signatureDataUrl: null,
        signerName: null,
        signedAt: null,
        status: ceremony.status,
      },
      { headers },
    );
  }
  const image = await deps.readSignatureImage(party.objectPath).catch(() => null);
    return Response.json(
      {
        role,
        ceremonyId: ceremony.ceremonyId,
        signatureDataUrl: image
          ? `data:${image.contentType};base64,${Buffer.from(image.bytes).toString("base64")}`
          : null,
        signerName: party.signerName ?? null,
        signedAt: party.signedAt ?? null,
        status: ceremony.status,
      },
      { headers },
    );
}

export async function handleClientSignature(
  request: Request,
  token: string,
  deps: SignatureServerDependencies,
): Promise<Response> {
  const traceId = deps.traceId();
  const headers = jsonHeaders(traceId);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json("SIGNATURE_BODY_INVALID", 400, headers);
  }
  const ceremony = await deps.readPrivateCeremony(tokenHash(token));
  if (!ceremony) return json("SIGNATURE_LINK_INVALID", 404, headers);
  if (ceremony.status !== "SELLER_SIGNED") {
    return json("SIGNATURE_CEREMONY_NOT_OPEN", 409, headers);
  }
  const signerName = normalizeName(form.get("signerName"));
  const consent = form.get("consent") === "true";
  const file = form.get("signature");
  if (!signerName || !consent) {
    return json("SIGNATURE_CONSENT_REQUIRED", 400, headers);
  }
  if (!(file instanceof File) || signatureFileIssue(file)) {
    return json("SIGNATURE_FILE_INVALID", 400, headers);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!(await signatureImageHasInk(bytes))) {
    return json("SIGNATURE_IMAGE_BLANK", 422, headers);
  }

  const objectPath = `${ceremony.organizationId}/${ceremony.ceremonyId}/CLIENT.png`;
  try {
    await deps.uploadSignature(objectPath, bytes, file.type);
    const result = await deps.submitClientSignature({
      tokenHash: tokenHash(token),
      signerName,
      objectPath,
      sha256: sha256(bytes),
      ipHash: hashIdentity(clientIdentity(request)),
      userAgentHash: hashIdentity(request.headers.get("user-agent") ?? ""),
      idempotencyKey: idempotencyFrom(request, `client:${ceremony.ceremonyId}`),
    });
    // Advancing the project milestone is idempotent in the database
    // (replayed events are safe). Keep it best-effort: the signature itself is
    // already committed, and the document/GET paths retry it so a transient
    // workflow failure cannot strand the project in "Awaiting signatures".
    await deps
      .executeCeremony({
        ceremonyId: ceremony.ceremonyId,
        expectedVersion: ceremony.snapshot.proposalVersion,
      })
      .catch(() => undefined);
    return Response.json(
      {
        ceremonyId: result.ceremonyId,
        status: "COMPLETED",
        hasSignedPdf: true,
      },
      { headers },
    );
  } catch (error) {
    return mapFailure(error, headers);
  }
}

export async function handleSignatureDocument(
  request: Request,
  token: string,
  deps: SignatureServerDependencies,
): Promise<Response> {
  const traceId = deps.traceId();
  const headers = jsonHeaders(traceId);
  const ceremony = await deps.readPrivateCeremony(tokenHash(token));
  if (!ceremony) {
    return json("SIGNATURE_LINK_INVALID", 404, jsonHeaders(traceId));
  }
  const signed = new URL(request.url).searchParams.get("original") !== "1";
  if (signed && ceremony.status !== "COMPLETED") {
    return json("SIGNATURE_NOT_COMPLETED", 409, jsonHeaders(traceId));
  }
  // A signed ceremony whose workflow advance failed transiently would leave
  // the proposal stuck on "Awaiting signatures" forever. Retrying here is
  // safe because the database RPC deduplicates replayed execution events.
  if (ceremony.status === "COMPLETED") {
    await deps
      .executeCeremony({
        ceremonyId: ceremony.ceremonyId,
        expectedVersion: ceremony.snapshot.proposalVersion,
      })
      .catch(() => undefined);
  }

  const download = new URL(request.url).searchParams.get("download") === "1";
  const fileName = safePdfName(ceremony.snapshot.projectName, signed);
  const signedPath = `${ceremony.organizationId}/${ceremony.ceremonyId}/SIGNED.pdf`;

  const pdfResponse = (bytes: Uint8Array): Response =>
    new Response(bytes as BodyInit, {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `${download ? "attachment" : "inline"}; filename="${fileName}"`,
        "cache-control": "private, no-store",
        "x-trace-id": traceId,
      },
    });

  if (signed) {
    // The executed document is generated and archived the first time it is
    // requested (or previewed by the client). Re-stamping on every download
    // costs several storage round trips plus a full PDF rewrite, so serve the
    // archived copy when present. handleRefreshSignatureDocument deletes it
    // whenever the frozen proposal is replaced, which invalidates this cache.
    const archived = await deps.readDocument(signedPath).catch(() => null);
    if (archived?.bytes?.length) return pdfResponse(archived.bytes);
  }

  const parties: SignaturePartyEvidence[] = [];
  for (const role of ["SELLER", "CLIENT"] as const) {
    const party = ceremony.parties.find((entry) => entry.role === role);
    if (!party?.objectPath) continue;
    const image = await deps
      .readSignatureImage(party.objectPath)
      .catch(() => null);
    parties.push({
      role,
      signerName: party.signerName,
      signedAt: party.signedAt ?? "",
      signatureDataUrl: image
        ? `data:${image.contentType};base64,${Buffer.from(image.bytes).toString("base64")}`
        : null,
    });
  }

  const originalPath = `${ceremony.organizationId}/${ceremony.ceremonyId}/ORIGINAL.pdf`;
  const storedOriginal = await deps
    .readDocument(originalPath)
    .catch(() => null);
  if (!storedOriginal?.bytes?.length) {
    // Never fall back to the compact signature summary: that document is not
    // the proposal the seller reviewed, so showing it here is misleading.
    return json("SIGNATURE_DOCUMENT_UNAVAILABLE", 503, headers);
  }

  let bytes = storedOriginal.bytes;
  if (signed) {
    const clientSignature = parties.find(
      (party) => party.role === "CLIENT" && party.signatureDataUrl,
    );
    if (clientSignature?.signatureDataUrl) {
      try {
        const fontBytes = await loadSignatureFontBytes();
        bytes = (
          await stampClientSignatureIntoProposalPdf(
            bytes,
            clientSignature.signatureDataUrl,
            clientSignature.signedAt,
            fontBytes ?? undefined,
          )
        ).bytes;
      } catch {
        return json("SIGNED_DOCUMENT_UNAVAILABLE", 503, headers);
      }
    }
    try {
      await deps.uploadDocument(signedPath, bytes);
      await deps.storeDocument({
        ceremonyId: ceremony.ceremonyId,
        kind: "SIGNED",
        objectPath: signedPath,
        sha256: sha256(bytes),
      });
      await deps
        .broadcastDocumentUpdate(ceremony.ceremonyId, "SIGNED")
        .catch(() => undefined);
    } catch {
      // The response still serves the executed document; evidence storage
      // failures remain auditable in the ceremony record.
    }
  }

  return pdfResponse(bytes);
}

function jsonHeaders(traceId: string): HeadersInit {
  return {
    "cache-control": "private, no-store",
    "x-trace-id": traceId,
  };
}

function json(code: string, status: number, headers: HeadersInit): Response {
  return Response.json({ code }, { status, headers });
}

function mapFailure(error: unknown, headers: HeadersInit): Response {
  const message = error instanceof Error ? error.message : String(error);
  if (
    /IDEMPOTENCY_CONFLICT|VERSION_CONFLICT|CONFLICT|NOT_OPEN|ALREADY/.test(
      message,
    )
  ) {
    return json("SIGNATURE_CONFLICT", 409, headers);
  }
  if (
    /INVALID|REQUIRED|MISSING|EXPIRED|REVOKED|FORBIDDEN|MEMBER/.test(message)
  ) {
    return json("SIGNATURE_INVALID", 400, headers);
  }
  return json("SIGNATURE_SERVICE_UNAVAILABLE", 503, headers);
}

function positiveInteger(value: unknown): number | null {
  const parsed = typeof value === "string" ? Number(value) : NaN;
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function parseSignatureSnapshotJson(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    return parseSignatureSnapshot(JSON.parse(value));
  } catch {
    return null;
  }
}

function normalizeName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim();
  return name && name.length <= 120 ? name : null;
}

function normalizeToken(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const token = value.trim();
  return token && token.length <= 512 && !/\s/.test(token) ? token : null;
}

function idempotencyFrom(request: Request, fallback: string): string {
  const supplied = request.headers.get("idempotency-key")?.trim();
  return supplied && IDEMPOTENCY_PATTERN.test(supplied) ? supplied : fallback;
}

function clientIdentity(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

function hashIdentity(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 32);
}

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function proposalPdfFileIssue(file: File): boolean {
  const isPdf =
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  return !isPdf || file.size < 1_000 || file.size > 25 * 1024 * 1024;
}

function safePdfName(projectName: string, signed: boolean): string {
  const safe =
    projectName
      .replace(/[^A-Za-z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "proposal";
  return `${safe}-${signed ? "signed" : "proposal"}.pdf`;
}

// Kept for type-checking the private ceremony shape returned by RPC wrappers.
export type { SignaturePrivateView };
