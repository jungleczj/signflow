import {
  assetUrl,
  type ArtworkItem,
} from "../../../../artwork/artwork-library-model";

/** Only raster/vector images can become a mockup artwork. The library also
 * stores print formats (PDF/EPS/AI) that the project asset endpoint rejects. */
const PICKABLE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/svg+xml",
]);

export function isPickableArtwork(item: ArtworkItem): boolean {
  return PICKABLE_MIME_TYPES.has(item.mimeType) && item.contentHash.length > 0;
}

export function filterPickableArtworks(
  items: readonly ArtworkItem[],
  query: string,
): ArtworkItem[] {
  const needle = query.trim().toLowerCase();
  return items.filter((item) => {
    if (!isPickableArtwork(item)) return false;
    if (!needle) return true;
    return (
      item.name.toLowerCase().includes(needle) ||
      item.tags.some((tag) => tag.toLowerCase().includes(needle))
    );
  });
}

export function artworkPickerThumbnailUrl(item: ArtworkItem): string {
  return assetUrl(item.contentHash, { version: item.id });
}

/** Names the downloaded library item as a File so the existing artwork upload
 * path can consume it unchanged. The extension follows the stored MIME type. */
export function libraryItemFileName(item: ArtworkItem): string {
  const extensions: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/svg+xml": "svg",
  };
  const extension = extensions[item.mimeType] ?? "png";
  const base = item.name.trim() || "library-artwork";
  return `${base}.${extension}`;
}
