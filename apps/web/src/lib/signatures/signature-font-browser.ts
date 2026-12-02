/**
 * Browser-side loader for the Inter TTF used by the seller's proposal DOM.
 * The stamped client date uses the same typeface as the seller-side text.
 */
export async function fetchSignatureFontBytes(): Promise<Uint8Array | null> {
  try {
    const response = await fetch("/fonts/inter/inter-400.ttf", {
      cache: "force-cache",
    });
    if (!response.ok) return null;
    return new Uint8Array(await response.arrayBuffer());
  } catch {
    return null;
  }
}
