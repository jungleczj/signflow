import "server-only";

/**
 * Load the Inter TTF that the seller-side proposal DOM uses, so the date
 * stamped into the executed PDF matches the seller's typeface exactly.
 * Server-only: the browser preview fetches the same asset via
 * `fetchSignatureFontBytes` in the stamp helper's browser entry.
 */
export async function loadSignatureFontBytes(): Promise<Uint8Array | null> {
  try {
    const [{ readFile }, path] = await Promise.all([
      import("node:fs/promises"),
      import("node:path"),
    ]);
    const file = path.resolve(
      process.cwd(),
      "public/fonts/inter/inter-400.ttf",
    );
    return new Uint8Array(await readFile(file));
  } catch {
    return null;
  }
}
