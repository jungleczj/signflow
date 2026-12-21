import {
  mockupWorkspaceFromApi,
  type MockupWorkspace,
} from "./mockup-read-model";
import type { MockupCommand } from "./supabase-mockup-port";
import { publishProjectArtifactChange } from "./project-artifacts-events";

const MOCKUP_WORKSPACE_TIMEOUT_MS = 30_000;

export async function loadMockupWorkspace(
  projectId: string,
  options: Readonly<{
    signal?: AbortSignal;
    fetcher?: typeof fetch;
    selectedDisplay?: Readonly<{ signId?: string; photoId?: string }>;
  }> = {},
): Promise<MockupWorkspace> {
  const deadline = new AbortController();
  const timeout = setTimeout(
    () => deadline.abort(),
    MOCKUP_WORKSPACE_TIMEOUT_MS,
  );
  const signal = options.signal
    ? AbortSignal.any([options.signal, deadline.signal])
    : deadline.signal;
  try {
    const response = await (options.fetcher ?? fetch)(
      `/api/projects/${encodeURIComponent(projectId)}/mockup`,
      {
        cache: "no-store", credentials: "same-origin", signal,
        ...(options.selectedDisplay ? {
          headers: {
            "x-mockup-display-scope": "selected",
            ...(options.selectedDisplay.signId ? { "x-mockup-sign-id": options.selectedDisplay.signId } : {}),
            ...(options.selectedDisplay.photoId ? { "x-mockup-photo-id": options.selectedDisplay.photoId } : {}),
          },
        } : {}),
      },
    );
    const body = (await response.json()) as {
      workspace?: unknown;
      capabilities?: { imageCleanup?: MockupWorkspace["imageCleanup"]; generateMockups?: boolean };
      code?: string;
      databaseCode?: string;
      traceId?: string;
    };
    if (!response.ok || !body.workspace)
      throw new Error(
        `${body.code ?? "MOCKUP_WORKSPACE_FAILED"}${body.databaseCode ? ` (${body.databaseCode})` : ""}${body.traceId ? ` · Trace ${body.traceId}` : ""}`,
      );
    const workspace = mockupWorkspaceFromApi(body.workspace);
    if (workspace.projectId !== projectId) throw new Error("MOCKUP_PROJECT_MISMATCH");
    return {
      ...workspace,
      canGenerateMockups: body.capabilities?.generateMockups === true,
      imageCleanup: body.capabilities?.imageCleanup ?? null,
    };
  } catch (error) {
    if (deadline.signal.aborted) throw new Error("MOCKUP_WORKSPACE_TIMEOUT");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function uploadProjectAsset(
  input:
    | Readonly<{
        projectId: string;
        signId: string;
        kind: "PHOTO";
        file: File;
      }>
    | Readonly<{
        projectId: string;
        signId: string;
        photoVersionId: string;
        kind: "ARTWORK";
        file: File;
        mode?: "replace" | "append" | "replace-assignment" | "keep-current-append";
        expectedCurrentGenerationId?: string | null;
        replaceArtworkVersionId?: string;
        idempotencyKey?: string;
      }>,
): Promise<string> {
  const result = await uploadProjectAssetWithResult(input);
  return result.assetVersionId;
}

export async function uploadProjectAssetWithResult(
  input:
    | Readonly<{
        projectId: string;
        signId: string;
        kind: "PHOTO";
        file: File;
      }>
    | Readonly<{
        projectId: string;
        signId: string;
        photoVersionId: string;
        kind: "ARTWORK";
        file: File;
        mode?: "replace" | "append" | "replace-assignment" | "keep-current-append";
        expectedCurrentGenerationId?: string | null;
        replaceArtworkVersionId?: string;
        idempotencyKey?: string;
      }>,
): Promise<
  Readonly<{
    assetVersionId: string;
    assetHash?: string;
    contentType: string;
    widthPixels?: number | null;
    heightPixels?: number | null;
    replayed?: boolean;
    assignmentId?: string;
  }>
> {
  const form = new FormData();
  form.set("projectId", input.projectId);
  form.set("signId", input.signId);
  form.set("kind", input.kind);
  if (input.kind === "ARTWORK") {
    form.set("photoVersionId", input.photoVersionId);
    form.set("mode", input.mode ?? "replace");
    form.set(
      "expectedCurrentGenerationId",
      input.expectedCurrentGenerationId ?? "",
    );
    if (input.replaceArtworkVersionId) {
      form.set("replaceArtworkVersionId", input.replaceArtworkVersionId);
    }
  }
  form.set("file", input.file);
  const response = await fetch("/api/projects/project-assets", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "idempotency-key":
        input.kind === "ARTWORK" && input.idempotencyKey
          ? input.idempotencyKey
          : clientKey(`upload-${input.kind.toLowerCase()}`),
    },
    body: form,
  });
  if (!response.ok)
    throw await projectAssetResponseError(
      response,
      "PROJECT_ASSET_UPLOAD_FAILED",
    );
  const body = (await response.json()) as {
    assetVersionId?: unknown;
    assetHash?: unknown;
    widthPixels?: unknown;
    heightPixels?: unknown;
    replayed?: unknown;
    assignmentId?: unknown;
  };
  if (typeof body.assetVersionId !== "string" || !/^[1-9]\d{0,18}$/.test(body.assetVersionId))
    throw new Error("PROJECT_ASSET_UPLOAD_RESPONSE_INVALID");
  publishProjectArtifactChange(input.projectId);
  return {
    assetVersionId: body.assetVersionId,
    contentType: input.file.type,
    ...(typeof body.assetHash === "string" &&
    /^[0-9a-f]{64}$/.test(body.assetHash)
      ? { assetHash: body.assetHash }
      : {}),
    ...(body.widthPixels === null ||
    (typeof body.widthPixels === "number" && Number.isFinite(body.widthPixels))
      ? { widthPixels: body.widthPixels }
      : {}),
    ...(body.heightPixels === null ||
    (typeof body.heightPixels === "number" &&
      Number.isFinite(body.heightPixels))
      ? { heightPixels: body.heightPixels }
      : {}),
    ...(typeof body.replayed === "boolean" ? { replayed: body.replayed } : {}),
    ...(typeof body.assignmentId === "string"
      ? { assignmentId: body.assignmentId }
      : {}),
  };
}

export async function submitMockupCommand(
  input: Readonly<{
    projectId: string;
    signId: string;
    command: Exclude<
      MockupCommand,
      "UPLOAD_PHOTO" | "UPLOAD_ARTWORK" | "RECORD_RENDER_ASSET"
    >;
    payload: Readonly<Record<string, unknown>>;
  }>,
): Promise<string> {
  const response = await fetch(
    `/api/projects/${encodeURIComponent(input.projectId)}/mockup`,
    {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
        "idempotency-key": clientKey(input.command.toLowerCase()),
      },
      body: JSON.stringify({
        signId: input.signId,
        command: input.command,
        payload: input.payload,
      }),
    },
  );
  const body = (await response.json()) as {
    result?: { artifactId?: string };
    code?: string;
    traceId?: string;
  };
  if (!response.ok || !body.result?.artifactId)
    throw new Error(
      `${body.code ?? "MOCKUP_COMMAND_FAILED"}${body.traceId ? ` · Trace ${body.traceId}` : ""}`,
    );
  return String(body.result.artifactId);
}

export async function uploadRenderAsset(
  input: Readonly<{
    projectId: string;
    signId: string;
    conceptVersionId: string;
    renderJobId: string;
    assetKind: "DAY" | "NIGHT" | "DIMENSIONS";
    blob: Blob;
  }>,
): Promise<void> {
  const form = new FormData();
  form.set("projectId", input.projectId);
  form.set("signId", input.signId);
  form.set("conceptVersionId", input.conceptVersionId);
  form.set("renderJobId", input.renderJobId);
  form.set("assetKind", input.assetKind);
  form.set(
    "file",
    new File([input.blob], `${input.assetKind.toLowerCase()}.png`, {
      type: "image/png",
    }),
  );
  const response = await fetch("/api/projects/project-assets/render", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "idempotency-key": clientKey(
        `render-${input.conceptVersionId}-${input.assetKind.toLowerCase()}`,
      ),
    },
    body: form,
  });
  if (!response.ok)
    throw await responseError(response, "RENDER_ASSET_UPLOAD_FAILED");
}

export async function requestCleanup(
  input: Readonly<{
    projectId: string;
    signId: string;
    photoVersionId: string;
    removeMask: Readonly<{
      x: number;
      y: number;
      width: number;
      height: number;
    }>;
    mask: Blob;
  }>,
): Promise<void> {
  const form = new FormData();
  form.set("signId", input.signId);
  form.set("photoVersionId", input.photoVersionId);
  form.set("removeMask", JSON.stringify(input.removeMask));
  form.set(
    "keepMask",
    JSON.stringify({ outsideRemoveMask: true, maxStructuralDriftPercent: 0 }),
  );
  form.set(
    "mask",
    new File([input.mask], "remove-mask.png", { type: "image/png" }),
  );
  const response = await fetch(
    `/api/projects/${encodeURIComponent(input.projectId)}/mockup/cleanup`,
    {
      method: "POST",
      credentials: "same-origin",
      headers: { "idempotency-key": clientKey("cleanup") },
      body: form,
    },
  );
  if (!response.ok)
    throw await responseError(response, "CLEANUP_REQUEST_FAILED");
}

function clientKey(operation: string): string {
  return `${operation}:${crypto.randomUUID()}`;
}
async function responseError(response: Response, fallback: string) {
  const body = (await response.json().catch(() => ({}))) as {
    code?: string;
    traceId?: string;
  };
  return new Error(
    `${body.code ?? fallback}${body.traceId ? ` · Trace ${body.traceId}` : ""}`,
  );
}

async function projectAssetResponseError(response: Response, fallback: string) {
  const body = (await response.json().catch(() => ({}))) as {
    code?: string;
    databaseCode?: string;
    traceId?: string;
  };
  const databaseCode =
    typeof body.databaseCode === "string" &&
    /^[A-Z][A-Z0-9_]{0,79}$/.test(body.databaseCode)
      ? body.databaseCode
      : null;
  return new Error(
    `${body.code ?? fallback}${databaseCode ? ` (${databaseCode})` : ""}${body.traceId ? ` · Trace ${body.traceId}` : ""}`,
  );
}
