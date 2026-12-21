import { createHash } from "node:crypto";

export const ARTWORK_MIME_TYPES: Readonly<Record<string, string>> = {
  "image/png": "image/png",
  "image/jpeg": "image/jpeg",
  "image/webp": "image/webp",
  "image/svg+xml": "image/svg+xml",
  "application/pdf": "application/pdf",
  "application/postscript": "application/postscript",
  "application/illustrator": "application/illustrator",
  "application/eps": "application/postscript",
  "application/x-illustrator": "application/illustrator",
};

export const ARTWORK_MAX_BYTES = 25 * 1024 * 1024;

export type ArtworkLibraryDependencies = Readonly<{
  verifiedActorUserId(): Promise<string | null>;
  activeOrganizationId(): Promise<string | null>;
  readLibrary(): Promise<unknown>;
  addItem(input: {
    name: string;
    tags: string[];
    contentHash: string;
    mimeType: string;
    width: number | null;
    height: number | null;
    sizePresets: unknown[];
    projectId: bigint | null;
    backgroundRemoved: boolean;
    actorUserId: string;
  }): Promise<unknown>;
  updateItem(input: {
    id: bigint;
    name: string;
    tags: string[];
    sizePresets: unknown[];
    projectId: bigint | null;
  }): Promise<unknown>;
  deleteItem(id: bigint): Promise<unknown>;
  uploadObject(input: {
    organizationId: string;
    contentHash: string;
    bytes: Uint8Array;
    contentType: string;
  }): Promise<void>;
  objectExists(input: { organizationId: string; contentHash: string }): Promise<boolean>;
  projectExists(projectId: bigint): Promise<boolean>;
  imageDimensions(bytes: Uint8Array, mimeType: string): Promise<{ width: number; height: number } | null>;
}>;

function json(body: unknown, status: number): Response {
  return Response.json(body, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

function positiveId(value: FormDataEntryValue | null): bigint | null {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) return null;
  try {
    return BigInt(value);
  } catch {
    return null;
  }
}

function parseTags(value: FormDataEntryValue | null): string[] {
  if (typeof value !== "string" || !value.trim()) return [];
  return value
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean)
    .slice(0, 30);
}

function parseSizePresets(value: FormDataEntryValue | null): unknown[] {
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.slice(0, 50) : [];
  } catch {
    return [];
  }
}

export async function handleArtworkLibraryRead(
  dependencies: ArtworkLibraryDependencies,
): Promise<Response> {
  const actor = await dependencies.verifiedActorUserId();
  if (!actor) return json({ code: "AUTHENTICATION_REQUIRED" }, 401);
  try {
    return json(await dependencies.readLibrary(), 200);
  } catch {
    return json({ code: "ARTWORK_LIBRARY_UNAVAILABLE" }, 503);
  }
}

export async function handleArtworkLibraryAdd(
  request: Request,
  dependencies: ArtworkLibraryDependencies,
): Promise<Response> {
  const actor = await dependencies.verifiedActorUserId();
  if (!actor) return json({ code: "AUTHENTICATION_REQUIRED" }, 401);
  const organizationId = await dependencies.activeOrganizationId();
  if (!organizationId) return json({ code: "ACTIVE_MEMBERSHIP_REQUIRED" }, 403);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ code: "ARTWORK_BODY_INVALID" }, 400);
  }
  const file = form.get("file");
  const nameValue = form.get("name");
  const name = typeof nameValue === "string" ? nameValue.trim() : "";
  if (!(file instanceof File) || file.size === 0 || !name) {
    return json({ code: "ARTWORK_BODY_INVALID" }, 400);
  }
  if (file.size > ARTWORK_MAX_BYTES) {
    return json({ code: "ARTWORK_TOO_LARGE" }, 413);
  }
  const sourceMime = file.type || "";
  const mimeType = ARTWORK_MIME_TYPES[sourceMime];
  if (!mimeType) return json({ code: "ARTWORK_TYPE_UNSUPPORTED" }, 415);

  const projectId = positiveId(form.get("projectId"));
  if (projectId && !(await dependencies.projectExists(projectId))) {
    return json({ code: "ARTWORK_PROJECT_INVALID" }, 400);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const contentHash = createHash("sha256").update(bytes).digest("hex");
  const backgroundRemoved = form.get("backgroundRemoved") === "true";

  try {
    if (!(await dependencies.objectExists({ organizationId, contentHash }))) {
      await dependencies.uploadObject({
        organizationId,
        contentHash,
        bytes,
        contentType: mimeType,
      });
    }
    const dimensions = await dependencies.imageDimensions(bytes, mimeType);
    const result = await dependencies.addItem({
      name,
      tags: parseTags(form.get("tags")),
      contentHash,
      mimeType,
      width: dimensions?.width ?? null,
      height: dimensions?.height ?? null,
      sizePresets: parseSizePresets(form.get("sizePresets")),
      projectId,
      backgroundRemoved,
      actorUserId: actor,
    });
    return json(result, 201);
  } catch (error) {
    const message = error instanceof Error ? error.message : "UNKNOWN";
    if (message.includes("ARTWORK_ITEM_INVALID")) {
      return json({ code: "ARTWORK_ITEM_INVALID" }, 400);
    }
    return json({ code: "ARTWORK_UPLOAD_FAILED" }, 503);
  }
}

export async function handleArtworkLibraryUpdate(
  request: Request,
  id: bigint,
  dependencies: ArtworkLibraryDependencies,
): Promise<Response> {
  const actor = await dependencies.verifiedActorUserId();
  if (!actor) return json({ code: "AUTHENTICATION_REQUIRED" }, 401);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ code: "ARTWORK_BODY_INVALID" }, 400);
  }
  if (typeof body !== "object" || body === null) {
    return json({ code: "ARTWORK_BODY_INVALID" }, 400);
  }
  const payload = body as Record<string, unknown>;
  const name = typeof payload.name === "string" ? payload.name.trim() : "";
  if (!name) return json({ code: "ARTWORK_ITEM_INVALID" }, 400);
  const tags = Array.isArray(payload.tags)
    ? payload.tags.filter((tag): tag is string => typeof tag === "string").slice(0, 30)
    : [];
  const sizePresets = Array.isArray(payload.sizePresets) ? payload.sizePresets.slice(0, 50) : [];
  const projectId =
    typeof payload.projectId === "string" && /^[1-9]\d*$/.test(payload.projectId)
      ? BigInt(payload.projectId)
      : null;
  if (projectId && !(await dependencies.projectExists(projectId))) {
    return json({ code: "ARTWORK_PROJECT_INVALID" }, 400);
  }
  try {
    return json(
      await dependencies.updateItem({ id, name, tags, sizePresets, projectId }),
      200,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "UNKNOWN";
    if (message.includes("NOT_FOUND")) return json({ code: "ARTWORK_ITEM_NOT_FOUND" }, 404);
    if (message.includes("INVALID")) return json({ code: "ARTWORK_ITEM_INVALID" }, 400);
    return json({ code: "ARTWORK_UPDATE_FAILED" }, 503);
  }
}

export async function handleArtworkLibraryDelete(
  id: bigint,
  dependencies: ArtworkLibraryDependencies,
): Promise<Response> {
  const actor = await dependencies.verifiedActorUserId();
  if (!actor) return json({ code: "AUTHENTICATION_REQUIRED" }, 401);
  try {
    return json(await dependencies.deleteItem(id), 200);
  } catch (error) {
    const message = error instanceof Error ? error.message : "UNKNOWN";
    if (message.includes("NOT_FOUND")) return json({ code: "ARTWORK_ITEM_NOT_FOUND" }, 404);
    return json({ code: "ARTWORK_DELETE_FAILED" }, 503);
  }
}
