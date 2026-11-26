import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";

// Next dev can retain a manifest entry after its CSS output disappears. The
// resulting route renders without styles until the generated build is reset.
export function repairMissingDevCss(webRoot, log = console.warn) {
  const buildDir = path.join(webRoot, ".next-dev");
  const manifestPath = path.join(buildDir, "app-build-manifest.json");
  if (!existsSync(manifestPath)) return [];

  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch {
    return [];
  }

  const missing = [...new Set(Object.values(manifest.pages ?? {}).flat())]
    .filter(
      (asset) =>
        typeof asset === "string" &&
        asset.startsWith("static/css/") &&
        !asset.split("/").includes(".."),
    )
    .filter((asset) => !existsSync(path.join(buildDir, asset)));

  if (missing.length > 0) {
    log(`[next dev] Restoring missing CSS outputs: ${missing.join(", ")}`);
    rmSync(buildDir, { recursive: true, force: true });
  }
  return missing;
}
