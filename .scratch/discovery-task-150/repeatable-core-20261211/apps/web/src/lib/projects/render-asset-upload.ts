import type { ActiveProjectMembership } from "./project-http";
import { projectAssetObjectPath, PROJECT_ASSET_MAX_BYTES } from "./project-assets";
import type { MockupCommandInput, MockupCommandResult } from "./supabase-mockup-port";

export interface RenderAssetUploadDependencies {
  verifiedActorUserId: () => Promise<string | null>;
  findActiveMembership: (actorUserId: string) => Promise<ActiveProjectMembership | null>;
  storeAsset: (input: Readonly<{ organizationId: string; objectPath: string; contentType: string; bytes: Uint8Array }>) => Promise<"CREATED" | "REPLAYED">;
  applyCommand: (input: MockupCommandInput) => Promise<MockupCommandResult>;
  traceId?: () => string;
}

export async function handleRenderAssetUpload(request: Request, dependencies: RenderAssetUploadDependencies): Promise<Response> {
  const traceId = dependencies.traceId?.() ?? crypto.randomUUID();
  const headers = { "cache-control": "private, no-store", "x-trace-id": traceId };
  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey || idempotencyKey.length > 200) return json("IDEMPOTENCY_KEY_REQUIRED", 400, traceId, headers);
  const actorUserId = await dependencies.verifiedActorUserId();
  if (!actorUserId) return json("AUTHENTICATION_REQUIRED", 401, traceId, headers);
  const membership = await dependencies.findActiveMembership(actorUserId);
  if (!membership || membership.actorUserId !== actorUserId) return json("PROJECT_ACCESS_DENIED", 403, traceId, headers);
  try {
    const form = await request.formData();
    const projectId = id(form.get("projectId")); const signId = id(form.get("signId"));
    const renderJobId = id(form.get("renderJobId")); const conceptVersionId = id(form.get("conceptVersionId"));
    const assetKind = kind(form.get("assetKind")); const file = form.get("file");
    if (!projectId || !signId || !renderJobId || !conceptVersionId || !assetKind || !(file instanceof File) || file.type !== "image/png" || file.size === 0 || file.size > PROJECT_ASSET_MAX_BYTES) {
      return json("RENDER_ASSET_BODY_INVALID", 400, traceId, headers);
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!isPng(bytes)) return json("RENDER_ASSET_CONTENT_INVALID", 400, traceId, headers);
    const assetHash = await sha256(bytes);
    const objectPath = projectAssetObjectPath(membership.organizationId, assetHash);
    const payload = { renderJobId, conceptVersionId, assetKind, assetHash, objectPath, contentType: "image/png" };
    const commandHash = await sha256(new TextEncoder().encode(JSON.stringify({ organizationId: membership.organizationId, actorUserId, projectId, signId, ...payload })));
    const stored = await dependencies.storeAsset({ organizationId: membership.organizationId, objectPath, contentType: "image/png", bytes });
    const result = await dependencies.applyCommand({ projectId, signId, command: "RECORD_RENDER_ASSET", payload, idempotencyKey, commandHash, traceId });
    const replayed = stored === "REPLAYED" || result.replayed;
    return Response.json({ assetVersionId: result.artifactId, assetHash, assetKind, replayed, traceId }, { status: replayed ? 200 : 201, headers });
  } catch {
    return json("RENDER_ASSET_UPLOAD_FAILED", 500, traceId, headers);
  }
}

function id(value: FormDataEntryValue | null) { return typeof value === "string" && /^[1-9]\d*$/.test(value) ? value : null; }
function kind(value: FormDataEntryValue | null) { return value === "DAY" || value === "NIGHT" || value === "DIMENSIONS" ? value : null; }
function isPng(bytes: Uint8Array) { return bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[12] === 0x49 && bytes[13] === 0x48 && bytes[14] === 0x44 && bytes[15] === 0x52; }
async function sha256(bytes: Uint8Array) { const digest = await crypto.subtle.digest("SHA-256", bytes.slice().buffer); return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join(""); }
function json(code: string, status: number, traceId: string, headers: HeadersInit) { return Response.json({ code, traceId }, { status, headers }); }
