import type { MockupGenerationJob } from "../../../../../src/lib/projects/mockup-generation-client";
import type { MockupAsset } from "../../../../../src/lib/projects/mockup-read-model";

export function draftArtworksForPhoto(
  saved: MockupGenerationJob | null,
  active: readonly MockupAsset[],
) {
  if (!saved) return active;
  const rendered =
    saved.renderedArtworkVersionIds ??
    saved.spec?.composition?.artworkElements?.map(
      (item) => item.artworkVersionId,
    ) ??
    (saved.artworkVersionId ? [saved.artworkVersionId] : null);
  // A saved bitmap without any layer identity cannot safely be overlaid again.
  return rendered
    ? active.filter(
        (item) => item.photoVersionId != null && !rendered.includes(item.id),
      )
    : [];
}

/** A legacy saved job may point to an asset owned by another Sign. */
export function proposalArtworkForSign(
  generation: MockupGenerationJob | null,
  signArtworks: readonly MockupAsset[],
  photoArtworks: readonly MockupAsset[],
  currentPhotoVersionId?: string,
): Readonly<{
  generation: MockupGenerationJob | null;
  artwork: MockupAsset | null;
}> {
  const matchesCurrentPhoto = (asset: MockupAsset) =>
    currentPhotoVersionId === undefined ||
    asset.photoVersionId == null ||
    asset.photoVersionId === currentPhotoVersionId;
  const selected = generation?.artworkVersionId
    ? signArtworks.find((asset) => asset.id === generation.artworkVersionId)
    : null;
  if (selected && matchesCurrentPhoto(selected))
    return { generation, artwork: selected };
  if (generation?.artworkVersionId) {
    return {
      generation: null,
      artwork: photoArtworks.length === 1 ? photoArtworks[0]! : null,
    };
  }
  return {
    generation,
    artwork: photoArtworks.length === 1 ? photoArtworks[0]! : null,
  };
}
