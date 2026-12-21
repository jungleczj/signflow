import type { MockupGenerationJob } from "../../../../../src/lib/projects/mockup-generation-client";
import type { MockupAsset } from "../../../../../src/lib/projects/mockup-read-model";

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
