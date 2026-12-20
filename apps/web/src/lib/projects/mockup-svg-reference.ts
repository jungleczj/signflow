// Render small vector originals at source, before raster sampling loses narrow
// strokes. Only model references use this density. Composition coordinates and
// all confirmed placements remain in their original coordinate systems.
export function svgReferenceDensity(
  width: number,
  height: number,
  density: number,
): number {
  const longest = Math.max(width, height);
  if (!Number.isFinite(longest) || longest < 1 || longest >= 512)
    return density;
  return Math.min(72 * 512, Math.floor((512 * density) / longest));
}
