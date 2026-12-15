import type { ActiveProjectMembership } from "./project-http";
import { PROJECT_ASSET_MAX_BYTES } from "./project-assets";
import { mockupWorkspaceFromApi } from "./mockup-read-model";

export type ProjectAssetImageTransform = Readonly<{
  width: number;
  height?: number;
  resize?: "cover" | "contain" | "fill";
  quality: number;
}>;

export const PROJECT_ASSET_DISPLAY_TRANSFORM = {
  width: 1600,
  quality: 82,
} as const satisfies ProjectAssetImageTransform;

export const PROJECT_ASSET_THUMBNAIL_TRANSFORM = {
  width: 128,
  height: 96,
  resize: "cover",
  quality: 70,
} as const satisfies ProjectAssetImageTransform;

export interface ProjectAssetReadDependencies {
  verifiedActorUserId: () => Promise<string | null>;
  findActiveMembership: (
    actorUserId: string,
  ) => Promise<ActiveProjectMembership | null>;
  loadWorkspace: (actorUserId: string, projectId: string) => Promise<unknown>;
  isProjectAssetReadable?: (
    projectId: string,
    assetHash: string,
  ) => Promise<boolean>;
  downloadAsset?: (
    input: Readonly<{ organizationId: string; assetHash: string }>,
  ) => Promise<Blob>;
  createSignedUrl: (
    input: Readonly<{
      organizationId: string;
      assetHash: string;
      expiresIn: number;
      transform?: ProjectAssetImageTransform;
    }>,
  ) => Promise<string>;
}

function projectAssetTransform(
  variant: string | null,
): ProjectAssetImageTransform | undefined {
  if (variant === null) return undefined;
  if (variant === "display") return PROJECT_ASSET_DISPLAY_TRANSFORM;
  if (variant === "thumbnail") return PROJECT_ASSET_THUMBNAIL_TRANSFORM;
  throw new Error("PROJECT_ASSET_VARIANT_INVALID");
}

export async function handleProjectAssetRead(
  request: Request,
  projectId: string,
  assetHash: string,
  dependencies: ProjectAssetReadDependencies,
): Promise<Response> {
  const headers = { "cache-control": "private, no-store" };
  if (!/^[1-9]\d*$/.test(projectId) || !/^[0-9a-f]{64}$/.test(assetHash)) {
    return Response.json(
      { code: "PROJECT_ASSET_INVALID" },
      { status: 400, headers },
    );
  }
  const actorUserId = await dependencies.verifiedActorUserId();
  if (!actorUserId)
    return Response.json(
      { code: "AUTHENTICATION_REQUIRED" },
      { status: 401, headers },
    );
  const membership = await dependencies.findActiveMembership(actorUserId);
  if (!membership || membership.actorUserId !== actorUserId) {
    return Response.json(
      { code: "PROJECT_ACCESS_DENIED" },
      { status: 403, headers },
    );
  }
  try {
    let readable = false;
    try {
      readable =
        (await dependencies.isProjectAssetReadable?.(projectId, assetHash)) ===
        true;
    } catch {
      // Keep the persisted workspace projection as a safe compatibility fallback
      // while the lightweight authorization RPC is unavailable or rolling out.
    }
    if (!readable) {
      const workspace = mockupWorkspaceFromApi(
        await dependencies.loadWorkspace(actorUserId, projectId),
      );
      readable =
        workspace.projectId === projectId &&
        workspace.organizationId === membership.organizationId &&
        ownsHash(workspace, assetHash);
    }
    if (!readable) {
      return Response.json(
        { code: "PROJECT_ASSET_NOT_FOUND" },
        { status: 404, headers },
      );
    }
    if (new URL(request.url).searchParams.get("download") === "1") {
      if (!dependencies.downloadAsset) {
        return Response.json(
          { code: "PROJECT_ASSET_DOWNLOAD_UNAVAILABLE" },
          { status: 503, headers },
        );
      }
      const image = await dependencies.downloadAsset({
        organizationId: membership.organizationId,
        assetHash,
      });
      if (
        image.size <= 0 ||
        image.size > PROJECT_ASSET_MAX_BYTES ||
        !["image/jpeg", "image/png", "image/webp", "image/svg+xml"].includes(
          image.type,
        )
      ) {
        return Response.json(
          { code: "PROJECT_ASSET_CONTENT_INVALID" },
          { status: 415, headers },
        );
      }
      const imageHeaders = new Headers({
        "cache-control": "private, max-age=300, stale-while-revalidate=60",
        "content-type": image.type,
        "x-content-type-options": "nosniff",
      });
      if (image.type === "image/svg+xml") {
        imageHeaders.set(
          "content-security-policy",
          "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
        );
      }
      return new Response(image, {
        status: 200,
        headers: imageHeaders,
      });
    }
    let transform: ProjectAssetImageTransform | undefined;
    try {
      transform = projectAssetTransform(
        new URL(request.url).searchParams.get("variant"),
      );
    } catch {
      return Response.json(
        { code: "PROJECT_ASSET_VARIANT_INVALID" },
        { status: 400, headers },
      );
    }
    const signedUrlInput = {
      organizationId: membership.organizationId,
      assetHash,
      expiresIn: 600,
    };
    let signedUrl: string;
    if (transform) {
      try {
        signedUrl = await dependencies.createSignedUrl({
          ...signedUrlInput,
          transform,
        });
      } catch {
        // Image transformations may be unavailable for a Storage project or
        // source object. Keep the authenticated image path usable by serving
        // the same authorized original instead of failing the image request.
        signedUrl = await dependencies.createSignedUrl(signedUrlInput);
      }
    } else {
      signedUrl = await dependencies.createSignedUrl(signedUrlInput);
    }
    return new Response(null, {
      status: 307,
      headers: {
        location: signedUrl,
        "cache-control": "private, max-age=300, stale-while-revalidate=60",
      },
    });
  } catch (failure) {
    return Response.json(
      { code: projectAssetReadFailureCode(failure) },
      { status: 500, headers },
    );
  }
}

function projectAssetReadFailureCode(failure: unknown): string {
  const code = failure instanceof Error ? failure.message : "";
  return new Set([
    "PROJECT_ASSET_SIGNED_URL_INVALID",
    "PROJECT_ASSET_METADATA_INVALID",
    "PROJECT_ASSET_RANGE_CONFIG_INVALID",
    "PROJECT_ASSET_RANGE_REQUEST_FAILED",
    "PROJECT_ASSET_RANGE_INVALID",
    "PROJECT_ASSET_RANGE_TIMEOUT",
    "PROJECT_ASSET_RANGE_NETWORK_FAILED",
    "PROJECT_ASSET_HASH_INVALID",
  ]).has(code)
    ? code
    : "PROJECT_ASSET_READ_FAILED";
}

function ownsHash(
  workspace: ReturnType<typeof mockupWorkspaceFromApi>,
  hash: string,
): boolean {
  return workspace.signs.some(
    (sign) =>
      sign.photos.some((asset) => asset.hash === hash) ||
      sign.artworks.some((asset) => asset.hash === hash) ||
      sign.cleanups.some((cleanup) => cleanup.cleanPlateHash === hash) ||
      (sign.generatedMockups ?? []).some(
        (generation) =>
          generation.dayAsset?.hash === hash ||
          generation.nightAsset?.hash === hash ||
          generation.available?.dayAsset.hash === hash ||
          generation.available?.nightAsset?.hash === hash,
      ) ||
      sign.concepts.some((concept) =>
        concept.renderJobs.some((job) =>
          job.assets.some((asset) => asset.hash === hash),
        ),
      ),
  );
}

const PROJECT_ASSET_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/svg+xml",
]);

export async function downloadProjectAssetByRanges(
  input: Readonly<{
    signedUrl: string;
    expectedOrigin: string;
    expectedHash: string;
    maxBytes: number;
    fetcher?: typeof fetch;
    chunkBytes?: number;
    concurrency?: number;
    timeoutMs?: number;
  }>,
): Promise<Blob> {
  const signedUrl = new URL(input.signedUrl);
  if (
    signedUrl.protocol !== "https:" ||
    signedUrl.origin !== new URL(input.expectedOrigin).origin ||
    !/^[0-9a-f]{64}$/.test(input.expectedHash)
  )
    throw new Error("PROJECT_ASSET_SIGNED_URL_INVALID");
  const fetcher = input.fetcher ?? fetch;
  const timeoutMs = input.timeoutMs ?? 12_000;
  const metadata = await fetcher(signedUrl, {
    method: "HEAD",
    headers: { "accept-encoding": "identity" },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  const total = Number(metadata.headers.get("content-length"));
  const contentType = metadata.headers.get("content-type")?.split(";", 1)[0];
  if (
    !metadata.ok ||
    !Number.isSafeInteger(total) ||
    total <= 0 ||
    total > input.maxBytes ||
    !contentType ||
    !PROJECT_ASSET_IMAGE_TYPES.has(contentType) ||
    metadata.headers.get("accept-ranges") !== "bytes"
  )
    throw new Error("PROJECT_ASSET_METADATA_INVALID");

  const chunkBytes = input.chunkBytes ?? 4 * 1024 * 1024;
  const concurrency = input.concurrency ?? 4;
  if (
    !Number.isSafeInteger(chunkBytes) ||
    chunkBytes < 1 ||
    !Number.isSafeInteger(concurrency) ||
    concurrency < 1 ||
    concurrency > 8
  )
    throw new Error("PROJECT_ASSET_RANGE_CONFIG_INVALID");
  const ranges = Array.from(
    { length: Math.ceil(total / chunkBytes) },
    (_, index) => {
      const start = index * chunkBytes;
      return { start, end: Math.min(total - 1, start + chunkBytes - 1) };
    },
  );
  const output = new Uint8Array(total);
  let nextRange = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, ranges.length) }, async () => {
      while (nextRange < ranges.length) {
        const range = ranges[nextRange++];
        if (!range) return;
        const { response, bytes } = await fetchProjectAssetRange(
          fetcher,
          signedUrl,
          range,
          timeoutMs,
        );
        if (
          response.status !== 206 ||
          response.headers.get("content-range") !==
            `bytes ${range.start}-${range.end}/${total}` ||
          bytes.byteLength !== range.end - range.start + 1
        ) {
          throw new Error("PROJECT_ASSET_RANGE_INVALID");
        }
        output.set(bytes, range.start);
      }
    }),
  );
  const digest = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", output)),
    (byte) => byte.toString(16).padStart(2, "0"),
  ).join("");
  if (digest !== input.expectedHash)
    throw new Error("PROJECT_ASSET_HASH_INVALID");
  return new Blob([output], { type: contentType });
}

async function fetchProjectAssetRange(
  fetcher: typeof fetch,
  signedUrl: URL,
  range: Readonly<{ start: number; end: number }>,
  timeoutMs: number,
): Promise<Readonly<{ response: Response; bytes: Uint8Array }>> {
  let lastFailureCode = "PROJECT_ASSET_RANGE_NETWORK_FAILED";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetcher(signedUrl, {
        headers: {
          "accept-encoding": "identity",
          range: `bytes=${range.start}-${range.end}`,
        },
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (
        attempt === 0 &&
        [408, 429, 500, 502, 503, 504].includes(response.status)
      ) {
        await response.body?.cancel();
        await new Promise((resolve) => setTimeout(resolve, 200));
        continue;
      }
      if (response.status !== 206) {
        await response.body?.cancel();
        throw new Error("PROJECT_ASSET_RANGE_INVALID");
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      return { response, bytes };
    } catch (failure) {
      lastFailureCode = projectAssetRangeFailureCode(failure);
      if (lastFailureCode === "PROJECT_ASSET_RANGE_INVALID") break;
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 200));
        continue;
      }
    }
  }
  throw new Error(lastFailureCode);
}

function projectAssetRangeFailureCode(failure: unknown): string {
  if (failure instanceof Error) {
    if (failure.message === "PROJECT_ASSET_RANGE_INVALID")
      return failure.message;
    if (failure.name === "TimeoutError" || failure.name === "AbortError")
      return "PROJECT_ASSET_RANGE_TIMEOUT";
  }
  return "PROJECT_ASSET_RANGE_NETWORK_FAILED";
}
