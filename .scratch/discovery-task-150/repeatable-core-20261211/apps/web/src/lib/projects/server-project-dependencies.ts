import { createHash } from "node:crypto";
import type { ProjectHttpDependencies } from "./project-http";
import {
  createSupabaseProjectPort,
  type SupabaseProjectClientLike,
} from "./supabase-project-port";
import { createServerSupabaseClient } from "../supabase/server";
import {
  PROJECT_MAP_ASSET_BUCKET,
  projectMapAssetObjectPath,
  type ProjectMapAssetHttpDependencies,
} from "./project-map-assets";
import {
  PROJECT_ASSET_BUCKET,
  PROJECT_ASSET_MAX_BYTES,
  type ProjectAssetHttpDependencies,
} from "./project-assets";
import {
  createSupabaseMockupPort,
  type SupabaseMockupClientLike,
} from "./supabase-mockup-port";
import type { MockupHttpDependencies } from "./mockup-http";
import { projectAssetObjectPath } from "./project-assets";
import {
  downloadProjectAssetByRanges,
  type ProjectAssetReadDependencies,
} from "./project-asset-read";
import type { RenderAssetUploadDependencies } from "./render-asset-upload";
import { imageCleanupCapability } from "./image-cleanup-provider";
import { runFluxFillCleanup } from "./image-cleanup-provider";
import type { CleanupJobDependencies } from "./cleanup-job";
import { createServerSecretSupabaseClient } from "../supabase/server-secret";
import { ensurePhotoSceneClassification } from "./photo-scene-classification";
import { verifyProtectedPixels } from "./protected-region-qa";
import { createCleanupSessionPort } from "./cleanup-session-port";
import type { CleanupSessionHttpDependencies } from "./cleanup-session-http";
import { createCleanupWorkerRuntime } from "./cleanup-session-runtime";
import { executeCleanupSessionJob } from "./cleanup-session-worker";
import { cleanupPreviewAvailable } from "./cleanup-preview";
import { after } from "next/server";
import { readSupabasePublicConfig } from "../supabase/config";

export async function createCleanupSessionServerDependencies(): Promise<CleanupSessionHttpDependencies> {
  const supabase = await createServerSupabaseClient();
  const executeJob = async (
    jobId: string,
    traceId: string,
    correctionText: string | null,
  ) => {
    const workerClient = createServerSecretSupabaseClient();
    const runtime = createCleanupWorkerRuntime(
      workerClient,
      process.env,
      fetch,
      traceId,
      correctionText,
    );
    return executeCleanupSessionJob(jobId, runtime);
  };
  return {
    ...createIdentityDependencies(supabase),
    ...createCleanupSessionPort(
      supabase as unknown as SupabaseMockupClientLike,
    ),
    writesApproved: () => true,
    capability: (_operation) => cleanupSessionCapability(process.env),
    localPreviewAvailable: () => cleanupPreviewAvailable(process.env),
    executeJob,
    scheduleJob(jobId, traceId, correctionText) {
      after(async () => {
        try {
          await executeJob(jobId, traceId, correctionText);
        } catch {
          console.warn("cleanup.session.execution_deferred", {
            traceId,
            jobId,
            errorCode: "CLEANUP_EXECUTION_DEFERRED",
          });
        }
      });
    },
  };
}

export async function createProjectServerDependencies(): Promise<ProjectHttpDependencies> {
  const supabase = await createServerSupabaseClient();
  const projectPort = createSupabaseProjectPort(
    supabase as unknown as SupabaseProjectClientLike,
  );
  return {
    projectCreationPort: projectPort,
    projectProjectionPort: projectPort,
    async verifiedActorUserId() {
      const { data, error } = await supabase.auth.getClaims();
      if (error) return null;
      return typeof data?.claims?.sub === "string" ? data.claims.sub : null;
    },
    async findActiveMembership(actorUserId) {
      const { data, error } = await supabase
        .from("active_memberships")
        .select("organization_id, user_id, role, status")
        .eq("user_id", actorUserId)
        .eq("status", "active")
        .limit(1)
        .maybeSingle();
      if (error || !data) return null;
      return {
        organizationId: String(data.organization_id),
        actorUserId: String(data.user_id),
        role: String(data.role),
      };
    },
    // New Project quota gate: subscriber plans are hard-limited at the plan's
    // monthly project cap; unsubscribed users keep legacy no-lockout behaviour.
    // A billing outage fails open (the handler also catches) so core Project
    // creation never breaks. Imported lazily to avoid admin client on other paths.
    async checkQuota({ organizationId }) {
      const org = Number(organizationId);
      if (!Number.isSafeInteger(org) || org < 1) return true;
      const { createAccessControlDeps } = await import(
        "../billing/access-control-server"
      );
      const { checkAccess } = await import("../billing/access-control");
      const decision = await checkAccess(
        createAccessControlDeps(),
        { organizationId: org },
        { metric: "new_projects_per_month", requested: 1 },
      );
      return decision.allowed;
    },
    // New Project quota accounting (best-effort, shadow-safe). Imported lazily
    // so the billing/admin client is never created during unrelated requests.
    async onProjectCreated({ organizationId, projectId, idempotencyKey }) {
      const org = Number(organizationId);
      if (!Number.isSafeInteger(org) || org < 1) return;
      const { createAccessControlDeps } = await import(
        "../billing/access-control-server"
      );
      const { recordActionUsage } = await import("../billing/access-control");
      await recordActionUsage(createAccessControlDeps(), { organizationId: org }, {
        metric: "new_projects_per_month",
        quantity: 1,
        idempotencyKey: `new_project:${idempotencyKey}`,
        sourceObjectId: projectId,
      });
    },
  };
}

export async function createProjectMapAssetServerDependencies(): Promise<ProjectMapAssetHttpDependencies> {
  const supabase = await createServerSupabaseClient();
  const projectPort = createSupabaseProjectPort(
    supabase as unknown as SupabaseProjectClientLike,
  );
  const identity = {
    async verifiedActorUserId() {
      const { data, error } = await supabase.auth.getClaims();
      if (error) return null;
      return typeof data?.claims?.sub === "string" ? data.claims.sub : null;
    },
    async findActiveMembership(actorUserId: string) {
      const { data, error } = await supabase
        .from("active_memberships")
        .select("organization_id, user_id, role, status")
        .eq("user_id", actorUserId)
        .eq("status", "active")
        .limit(1)
        .maybeSingle();
      if (error || !data) return null;
      return {
        organizationId: String(data.organization_id),
        actorUserId: String(data.user_id),
        role: String(data.role),
      };
    },
  };
  return {
    ...identity,
    async storeMapAsset(input) {
      const bucket = supabase.storage.from(PROJECT_MAP_ASSET_BUCKET);
      const { error } = await bucket.upload(input.objectPath, input.bytes, {
        cacheControl: "31536000",
        contentType: input.contentType,
        upsert: false,
      });
      if (!error) return "CREATED";
      if (!isStorageConflict(error)) throw error;
      const verification = await bucket.createSignedUrl(input.objectPath, 30);
      if (verification.error || !verification.data?.signedUrl) throw error;
      return "REPLAYED";
    },
    loadProjectWorkspace(actorUserId, projectId) {
      return projectPort.loadProject(actorUserId, projectId);
    },
    async createSignedMapAssetUrl(input) {
      const objectPath = projectMapAssetObjectPath(
        input.organizationId,
        input.assetHash,
      );
      const { data, error } = await supabase.storage
        .from(PROJECT_MAP_ASSET_BUCKET)
        .createSignedUrl(objectPath, input.expiresIn);
      if (error || !data?.signedUrl) {
        throw error ?? new Error("PROJECT_MAP_ASSET_SIGN_FAILED");
      }
      return data.signedUrl;
    },
  };
}

export async function createProjectAssetServerDependencies(): Promise<ProjectAssetHttpDependencies> {
  const supabase = await createServerSupabaseClient();
  const port = createSupabaseMockupPort(
    supabase as unknown as SupabaseMockupClientLike,
  );
  const identity = createIdentityDependencies(supabase);
  return {
    ...identity,
    recordAsset: port.recordAsset,
    classifyPhoto: (photoVersionId, bytes) =>
      ensurePhotoSceneClassification(photoVersionId, bytes),
    async storeAsset(input) {
      const bucket = supabase.storage.from(PROJECT_ASSET_BUCKET);
      const { error } = await bucket.upload(input.objectPath, input.bytes, {
        cacheControl: "31536000",
        contentType: input.contentType,
        upsert: false,
      });
      if (!error) return "CREATED";
      if (!isStorageConflict(error)) throw error;
      const verification = await bucket.createSignedUrl(input.objectPath, 30);
      if (verification.error || !verification.data?.signedUrl) throw error;
      return "REPLAYED";
    },
  };
}

export async function createMockupServerDependencies(
  requestClient?: Awaited<ReturnType<typeof createServerSupabaseClient>>,
): Promise<MockupHttpDependencies> {
  const supabase = requestClient ?? (await createServerSupabaseClient());
  return {
    ...createIdentityDependencies(supabase),
    imageCleanupCapability: () => cleanupSessionCapability(process.env),
    async createDisplayAssetUrl(input) {
      const objectPath = projectAssetObjectPath(
        input.organizationId,
        input.assetHash,
      );
      const { data, error } = await supabase.storage
        .from(PROJECT_ASSET_BUCKET)
        .createSignedUrl(objectPath, input.expiresIn, {
          transform: input.transform,
        });
      if (error || !data?.signedUrl) {
        throw error ?? new Error("PROJECT_ASSET_SIGNED_URL_INVALID");
      }
      return data.signedUrl;
    },
    port: createSupabaseMockupPort(
      supabase as unknown as SupabaseMockupClientLike,
    ),
  };
}

export function cleanupSessionCapability(
  environment: Readonly<Record<string, string | undefined>>,
): Readonly<{ available: boolean; code: string }> {
  if (!environment.GEMINI_API_KEY)
    return { available: false, code: "AI_CREDENTIAL_MISSING" };
  if (environment.CLEANUP_WORKER_ENABLED !== "1")
    return { available: false, code: "CLEANUP_WORKER_UNAVAILABLE" };
  return { available: true, code: "AVAILABLE" };
}

export async function createProjectAssetReadServerDependencies(): Promise<ProjectAssetReadDependencies> {
  const supabase = await createServerSupabaseClient();
  const port = createSupabaseMockupPort(
    supabase as unknown as SupabaseMockupClientLike,
  );
  return {
    ...createIdentityDependencies(supabase),
    loadWorkspace: port.loadWorkspace,
    async isProjectAssetReadable(projectId, assetHash) {
      const { data, error } = await supabase.rpc("project_asset_readable", {
        p_project_id: projectId,
        p_asset_hash: assetHash,
      });
      if (error) throw error;
      return data === true;
    },
    async downloadAsset(input) {
      const objectPath = projectAssetObjectPath(
        input.organizationId,
        input.assetHash,
      );
      const bucket = supabase.storage.from(PROJECT_ASSET_BUCKET);
      let signedUrl: string | null = null;
      try {
        const { data, error } = await bucket.createSignedUrl(objectPath, 600);
        if (!error) signedUrl = data?.signedUrl ?? null;
      } catch {
        // The authorized download below does not require URL signing.
      }
      if (signedUrl) {
        return downloadProjectAssetByRanges({
          signedUrl,
          expectedOrigin: readSupabasePublicConfig().url,
          expectedHash: input.assetHash,
          maxBytes: PROJECT_ASSET_MAX_BYTES,
        });
      }
      const { data, error } = await bucket.download(objectPath);
      if (error || !data) throw error ?? new Error("PROJECT_ASSET_DOWNLOAD_FAILED");
      if (data.size <= 0 || data.size > PROJECT_ASSET_MAX_BYTES)
        throw new Error("PROJECT_ASSET_CONTENT_INVALID");
      const bytes = new Uint8Array(await data.arrayBuffer());
      if (createHash("sha256").update(bytes).digest("hex") !== input.assetHash)
        throw new Error("PROJECT_ASSET_HASH_INVALID");
      return data;
    },
    async createSignedUrl(input) {
      const objectPath = projectAssetObjectPath(
        input.organizationId,
        input.assetHash,
      );
      const { data, error } = await supabase.storage
        .from(PROJECT_ASSET_BUCKET)
        .createSignedUrl(
          objectPath,
          input.expiresIn,
          input.transform ? { transform: input.transform } : undefined,
        );
      if (error || !data?.signedUrl) {
        throw error ?? new Error("PROJECT_ASSET_SIGN_FAILED");
      }
      return data.signedUrl;
    },
  };
}

export async function createRenderAssetServerDependencies(): Promise<RenderAssetUploadDependencies> {
  const supabase = await createServerSupabaseClient();
  const port = createSupabaseMockupPort(
    supabase as unknown as SupabaseMockupClientLike,
  );
  return {
    ...createIdentityDependencies(supabase),
    applyCommand: port.applyCommand,
    async storeAsset(input) {
      const bucket = supabase.storage.from(PROJECT_ASSET_BUCKET);
      const { error } = await bucket.upload(input.objectPath, input.bytes, {
        cacheControl: "31536000",
        contentType: input.contentType,
        upsert: false,
      });
      if (!error) return "CREATED";
      if (!isStorageConflict(error)) throw error;
      const verification = await bucket.createSignedUrl(input.objectPath, 30);
      if (verification.error || !verification.data?.signedUrl) throw error;
      return "REPLAYED";
    },
  };
}

export async function createCleanupJobServerDependencies(): Promise<CleanupJobDependencies> {
  const supabase = await createServerSupabaseClient();
  const secretSupabase = createServerSecretSupabaseClient();
  const port = createSupabaseMockupPort(
    supabase as unknown as SupabaseMockupClientLike,
  );
  return {
    ...createIdentityDependencies(supabase),
    capability: () => imageCleanupCapability(process.env),
    loadWorkspace: port.loadWorkspace,
    requestCleanup: port.applyCommand,
    async loadPhotoBytes(input) {
      const objectPath = projectAssetObjectPath(
        input.organizationId,
        input.assetHash,
      );
      const { data, error } = await supabase.storage
        .from(PROJECT_ASSET_BUCKET)
        .download(objectPath);
      if (error || !data)
        throw error ?? new Error("CLEANUP_PHOTO_DOWNLOAD_FAILED");
      return new Uint8Array(await data.arrayBuffer());
    },
    async executeProvider(input) {
      const apiKey = process.env.BFL_API_KEY?.trim();
      if (!apiKey) throw new Error("AI_CREDENTIAL_MISSING");
      return runFluxFillCleanup({
        apiKey,
        imageBytes: input.imageBytes,
        maskBytes: input.maskBytes,
      });
    },
    async verifyOutput(input) {
      const result = await verifyProtectedPixels({
        source: input.sourceBytes,
        output: input.outputBytes,
        removeMask: input.maskBytes,
      });
      return result.accepted;
    },
    async hashBytes(bytes) {
      const digest = await crypto.subtle.digest(
        "SHA-256",
        Uint8Array.from(bytes).buffer,
      );
      return Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
    },
    async storeResult(input) {
      const bucket = supabase.storage.from(PROJECT_ASSET_BUCKET);
      const { error } = await bucket.upload(input.objectPath, input.bytes, {
        cacheControl: "31536000",
        contentType: input.contentType,
        upsert: false,
      });
      if (!error) return "CREATED";
      if (!isStorageConflict(error)) throw error;
      const verification = await bucket.createSignedUrl(input.objectPath, 30);
      if (verification.error || !verification.data?.signedUrl) throw error;
      return "REPLAYED";
    },
    async completeCleanup(input) {
      const { error } = await secretSupabase.rpc("complete_mockup_cleanup", {
        p_cleanup_version_id: input.cleanupVersionId,
        p_status: input.status,
        p_clean_plate_hash: input.cleanPlateHash,
        p_clean_plate_object_name: input.objectPath,
        p_trace_id: input.traceId,
      });
      if (error) throw error;
    },
  };
}

function createIdentityDependencies(
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>,
) {
  return {
    async verifiedActorUserId() {
      const { data, error } = await supabase.auth.getClaims();
      if (error) return null;
      return typeof data?.claims?.sub === "string" ? data.claims.sub : null;
    },
    async findActiveMembership(actorUserId: string) {
      const { data, error } = await supabase
        .from("active_memberships")
        .select("organization_id, user_id, role, status")
        .eq("user_id", actorUserId)
        .eq("status", "active")
        .limit(1)
        .maybeSingle();
      if (error || !data) return null;
      return {
        organizationId: String(data.organization_id),
        actorUserId: String(data.user_id),
        role: String(data.role),
      };
    },
  };
}

function isStorageConflict(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const candidate = error as { statusCode?: unknown; message?: unknown };
  return (
    String(candidate.statusCode ?? "") === "409" ||
    (typeof candidate.message === "string" &&
      /already exists|duplicate/i.test(candidate.message))
  );
}
