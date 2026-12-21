export type SavedArtworkVersion = Readonly<{
  assetVersionId: string;
  assetHash: string;
  contentType: string;
  widthPixels: number | null;
  heightPixels: number | null;
  replayed?: boolean;
}>;

export type ArtworkWorkspaceRefreshResult<Workspace> = Readonly<{
  savedAsset: SavedArtworkVersion;
  workspace: Workspace | null;
  refreshPending: boolean;
}>;

export async function artworkEditUploadIdentity(
  input: Readonly<{
    projectId: string;
    signId: string;
    photoVersionId: string;
    replaceArtworkVersionId: string;
    expectedCurrentGenerationId: string | null;
    file: File;
  }>,
): Promise<Readonly<{ idempotencyKey: string; contentHash: string }>> {
  const contentHash = await artworkContentHash(input.file);
  const key = [
    "crop-artwork",
    input.projectId,
    input.signId,
    input.photoVersionId,
    input.replaceArtworkVersionId,
    input.expectedCurrentGenerationId ?? "none",
    input.file.type,
    contentHash,
  ].join(":");
  if (key.length > 200) throw new Error("IDEMPOTENCY_KEY_INVALID");
  return { idempotencyKey: key, contentHash };
}

export async function artworkContentHash(file: Blob): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    await file.arrayBuffer(),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export function hasPhotoArtwork(
  workspace: MockupWorkspace,
  signId: string,
  photoVersionId: string,
  artworkVersionId: string,
): boolean {
  return Boolean(
    workspace.signs
      .find((sign) => sign.id === signId)
      ?.artworks.some(
        (artwork) =>
          artwork.id === artworkVersionId &&
          artwork.photoVersionId === photoVersionId,
      ),
  );
}

export function isArtworkAssignmentConflict(cause: unknown): boolean {
  return (
    cause instanceof Error &&
    /PROJECT_ASSET_CONFLICT|PROJECT_ASSET_RECORD_FAILED \(40001\)/.test(
      cause.message,
    )
  );
}

export async function refreshArtworkAfterConflict(
  readWorkspace: () => Promise<MockupWorkspace>,
  signId: string,
  photoVersionId: string,
  artworkVersionId: string,
): Promise<
  Readonly<{ workspace: MockupWorkspace; artworkStillAssigned: boolean }>
> {
  const workspace = await readWorkspace();
  return {
    workspace,
    artworkStillAssigned: hasPhotoArtwork(
      workspace,
      signId,
      photoVersionId,
      artworkVersionId,
    ),
  };
}

export function optimisticReplacePhotoArtwork(
  workspace: MockupWorkspace,
  signId: string,
  photoVersionId: string,
  replacedArtworkVersionId: string,
  replacement: MockupAsset,
): MockupWorkspace {
  if (replacement.photoVersionId !== photoVersionId) {
    throw new Error("MOCKUP_ARTWORK_PHOTO_SCOPE_INVALID");
  }
  let signFound = false;
  const signs = workspace.signs.map((sign) => {
    if (sign.id !== signId) return sign;
    signFound = true;
    return {
      ...sign,
      artworks: [
        ...sign.artworks.filter(
          (artwork) =>
            !(
              artwork.photoVersionId === photoVersionId &&
              (artwork.id === replacedArtworkVersionId ||
                artwork.id === replacement.id)
            ),
        ),
        replacement,
      ],
    };
  });
  if (!signFound) throw new Error("MOCKUP_SIGN_NOT_FOUND");
  return { ...workspace, signs };
}

export function optimisticUploadPhotoArtwork(
  workspace: MockupWorkspace,
  signId: string,
  photoVersionId: string,
  mode: "replace" | "append",
  uploadedArtwork: MockupAsset,
): MockupWorkspace {
  if (uploadedArtwork.photoVersionId !== photoVersionId) {
    throw new Error("MOCKUP_ARTWORK_PHOTO_SCOPE_INVALID");
  }
  let signFound = false;
  const signs = workspace.signs.map((sign) => {
    if (sign.id !== signId) return sign;
    signFound = true;
    return {
      ...sign,
      artworks: [
        ...sign.artworks.filter(
          (artwork) =>
            artwork.id !== uploadedArtwork.id &&
            (mode === "append" || artwork.photoVersionId !== photoVersionId),
        ),
        uploadedArtwork,
      ],
    };
  });
  if (!signFound) throw new Error("MOCKUP_SIGN_NOT_FOUND");
  return { ...workspace, signs };
}

export async function persistArtworkAndRefreshWorkspace<Workspace>(
  upload: () => Promise<SavedArtworkVersion>,
  readWorkspace: () => Promise<Workspace>,
  containsSavedArtwork: (
    workspace: Workspace,
    savedAsset: SavedArtworkVersion,
  ) => boolean,
  onCommitted?: (savedAsset: SavedArtworkVersion) => void,
): Promise<ArtworkWorkspaceRefreshResult<Workspace>> {
  const savedAsset = await upload();
  try {
    onCommitted?.(savedAsset);
  } catch {
    // The upload is already persisted; continue with the canonical readback.
  }
  try {
    const workspace = await retryArtworkWorkspaceRefresh(
      readWorkspace,
      containsSavedArtwork,
      savedAsset,
    );
    return { savedAsset, workspace, refreshPending: false };
  } catch {
    return { savedAsset, workspace: null, refreshPending: true };
  }
}

export async function retryArtworkWorkspaceRefresh<Workspace>(
  readWorkspace: () => Promise<Workspace>,
  containsSavedArtwork: (
    workspace: Workspace,
    savedAsset: SavedArtworkVersion,
  ) => boolean,
  savedAsset: SavedArtworkVersion,
): Promise<Workspace> {
  const workspace = await readWorkspace();
  if (!containsSavedArtwork(workspace, savedAsset)) {
    throw new Error("ARTWORK_WORKSPACE_REFRESH_STALE");
  }
  return workspace;
}
import type {
  MockupAsset,
  MockupWorkspace,
} from "../../../../../src/lib/projects/mockup-read-model";
import { projectAssetDownloadUrl } from "../../../../../src/lib/projects/project-asset-url";
import type { NormalizedArtworkCrop } from "../../../../../src/lib/projects/artwork-image-processing";

const MAX_ARTWORK_EDIT_PIXELS = 8_000_000;

export function artworkCropSourceUrl(assetUrl: string): string {
  return projectAssetDownloadUrl(assetUrl);
}

export function artworkCropBounds(
  imageWidth: number,
  imageHeight: number,
  crop: NormalizedArtworkCrop,
): Readonly<{ left: number; top: number; width: number; height: number }> {
  if (
    !Number.isInteger(imageWidth) ||
    !Number.isInteger(imageHeight) ||
    imageWidth < 1 ||
    imageHeight < 1 ||
    ![crop.x, crop.y, crop.width, crop.height].every(Number.isFinite)
  ) {
    throw new Error("ARTWORK_IMAGE_INVALID");
  }
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  const left = Math.min(imageWidth - 1, Math.floor(clamp(crop.x) * imageWidth));
  const top = Math.min(
    imageHeight - 1,
    Math.floor(clamp(crop.y) * imageHeight),
  );
  const right = Math.max(
    left + 1,
    Math.min(imageWidth, Math.ceil(clamp(crop.x + crop.width) * imageWidth)),
  );
  const bottom = Math.max(
    top + 1,
    Math.min(imageHeight, Math.ceil(clamp(crop.y + crop.height) * imageHeight)),
  );
  const width = right - left;
  const height = bottom - top;
  if (width * height > MAX_ARTWORK_EDIT_PIXELS) {
    throw new Error("ARTWORK_IMAGE_TOO_LARGE");
  }
  return { left, top, width, height };
}
