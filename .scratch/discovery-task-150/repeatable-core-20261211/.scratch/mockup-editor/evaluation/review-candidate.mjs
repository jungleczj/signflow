#!/usr/bin/env node
// Read-only counterpart of the production DAY scene-drift check.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "../../../apps/web/node_modules/sharp/lib/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const caseName = process.argv[2];
if (!/^(front-day|right-day|front-night)$/.test(caseName ?? "")) {
  throw new Error("Use front-day|right-day|front-night");
}
const run = path.join(here, "runs", caseName);
const manifest = JSON.parse(
  await readFile(path.join(run, "manifest.json"), "utf8"),
);
if (!manifest.output?.file)
  throw new Error("No candidate output for this case");
const source = await readFile(
  path.join(
    here,
    "../../../.scratch/phase-0-validation/evidence/synthetic-storefront-spike",
    caseName === "right-day"
      ? "storefront-day-right.png"
      : "storefront-day-front.png",
  ),
);
const candidate = await readFile(path.join(run, manifest.output.file));
const { data: original, info } = await sharp(source)
  .resize(256, 256, { fit: "fill" })
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const edited = await sharp(candidate)
  .resize(manifest.dimensions.width, manifest.dimensions.height, {
    fit: "cover",
  })
  .resize(256, 256, { fit: "fill" })
  .removeAlpha()
  .raw()
  .toBuffer();
const artwork = await sharp(path.join(run, "artwork.png")).metadata();
const bounds = {
  left: manifest.placement.centerX - manifest.placement.widthRatio / 2,
  right: manifest.placement.centerX + manifest.placement.widthRatio / 2,
  top:
    manifest.placement.centerY -
    (manifest.placement.widthRatio * artwork.height) / artwork.width / 2,
  bottom:
    manifest.placement.centerY +
    (manifest.placement.widthRatio * artwork.height) / artwork.width / 2,
};
const exclusion = {
  left: bounds.left - Math.min(0.1, bounds.left / 2),
  right: bounds.right + Math.min(0.1, (1 - bounds.right) / 2),
  top: bounds.top - Math.min(0.1, bounds.top / 2),
  bottom: bounds.bottom + Math.min(0.1, (1 - bounds.bottom) / 2),
};
let sampled = 0;
let drifted = 0;
let deltaSum = 0;
for (let y = 0; y < info.height; y += 4) {
  for (let x = 0; x < info.width; x += 4) {
    const nx = x / info.width;
    const ny = y / info.height;
    if (
      nx >= exclusion.left &&
      nx <= exclusion.right &&
      ny >= exclusion.top &&
      ny <= exclusion.bottom
    )
      continue;
    const offset = (y * info.width + x) * 3;
    const delta =
      Math.abs(original[offset] - edited[offset]) +
      Math.abs(original[offset + 1] - edited[offset + 1]) +
      Math.abs(original[offset + 2] - edited[offset + 2]);
    sampled++;
    deltaSum += delta;
    if (delta > 60) drifted++;
  }
}
const report = {
  caseName,
  sampled,
  drifted,
  driftFraction: drifted / sampled,
  meanRgbDelta: deltaSum / sampled,
  productionDaySceneCheck: drifted / sampled < 0.2 ? "PASS" : "FAIL",
};
console.log(JSON.stringify(report));
