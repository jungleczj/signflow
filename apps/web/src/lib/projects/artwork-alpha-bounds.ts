export type ArtworkAlphaImage = Readonly<{
  width: number;
  height: number;
  data: Uint8ClampedArray;
}>;

export type NormalizedArtworkAlphaBounds = Readonly<{
  left: number;
  top: number;
  width: number;
  height: number;
}>;

export const FULL_ARTWORK_ALPHA_BOUNDS: NormalizedArtworkAlphaBounds = {
  left: 0,
  top: 0,
  width: 1,
  height: 1,
};

// Ignore barely visible antialias/fringe pixels so isolated transparency
// residue cannot expand the user's selection frame beyond the visible logo.
const DEFAULT_VISIBLE_ALPHA_THRESHOLD = 16;

export function findArtworkAlphaBounds(
  image: ArtworkAlphaImage,
  alphaThreshold = DEFAULT_VISIBLE_ALPHA_THRESHOLD,
): NormalizedArtworkAlphaBounds | null {
  if (
    !Number.isInteger(image.width) ||
    !Number.isInteger(image.height) ||
    image.width < 1 ||
    image.height < 1 ||
    image.data.length !== image.width * image.height * 4 ||
    !Number.isFinite(alphaThreshold) ||
    alphaThreshold < 0 ||
    alphaThreshold > 255
  ) {
    throw new Error("ARTWORK_ALPHA_IMAGE_INVALID");
  }

  let left = image.width;
  let top = image.height;
  let right = -1;
  let bottom = -1;

  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      if (image.data[(y * image.width + x) * 4 + 3] <= alphaThreshold) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }

  if (right < left || bottom < top) return null;
  return {
    left: left / image.width,
    top: top / image.height,
    width: (right + 1 - left) / image.width,
    height: (bottom + 1 - top) / image.height,
  };
}
