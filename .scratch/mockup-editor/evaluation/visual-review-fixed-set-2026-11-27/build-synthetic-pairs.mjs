#!/usr/bin/env node
// Diagnostic reviewer fixtures only. These images are never product mockups.
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "../../../../apps/web/node_modules/sharp/lib/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../..");
const sourcePath = path.join(root, ".scratch/phase-0-validation/evidence/synthetic-storefront-spike/storefront-day-front.png");
const source = await readFile(sourcePath);
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
if (sha(source) !== "717690c2cb1c122bfcbab6f815d5bba15f90e0c5a000d2b926923babd1b55623")
  throw new Error("Synthetic source changed");
const { width, height } = await sharp(source).metadata();
if (width !== 1536 || height !== 1024) throw new Error("Synthetic source dimensions changed");

const left = 489;
const top = 248;
const svg = (content) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="560" height="124" viewBox="0 0 560 124">${content}</svg>`);
const text = (color, dx = 0, dy = 0, small = true) =>
  `<g fill="${color}" font-family="Arial,DejaVu Sans,sans-serif" text-anchor="middle"><text x="${280 + dx}" y="${78 + dy}" font-size="78" font-weight="700" letter-spacing="3">STUDIO</text>${small ? `<text x="${280 + dx}" y="${110 + dy}" font-size="20" font-weight="700" letter-spacing="5">CUSTOM SIGNS</text>` : ""}</g>`;
const artwork = await sharp(svg(text("#ffffff"))).png().toBuffer();
const daySign = await sharp(svg(text("#35313d", 5, 5) + text("#ffffff"))).png().toBuffer();
const nightSign = await sharp(svg(text("#1a1226", 5, 5) + text("#fff8ff"))).png().toBuffer();
const unlitSmallSign = await sharp(svg(text("#1a1226", 5, 5) + text("#fff8ff", 0, 0, false) +
  `<g fill="#77727b" font-family="Arial,DejaVu Sans,sans-serif" text-anchor="middle"><text x="280" y="110" font-size="20" font-weight="700" letter-spacing="5">CUSTOM SIGNS</text></g>`)).png().toBuffer();
const glow = async (includeSmall) => sharp(svg(text("#e56dff", 0, 0, includeSmall)))
  .blur(13).png().toBuffer();
const [fullGlow, mainGlow] = await Promise.all([glow(true), glow(false)]);
const nightBase = await sharp(source).linear(0.33, -8).png().toBuffer();
const day = await sharp(source).composite([{ input: daySign, left, top }]).png().toBuffer();
async function nightCandidate(sign, light, panel) {
  const layers = [];
  if (panel) layers.push({ input: await sharp(svg(`<rect x="5" y="4" width="550" height="118" fill="#08070b"/>`)).png().toBuffer(), left, top });
  layers.push({ input: light, left, top, blend: "screen" });
  layers.push({ input: sign, left, top });
  return sharp(nightBase).composite(layers).png().toBuffer();
}
const files = {
  "synthetic-artwork.png": artwork,
  "synthetic-day.png": day,
  "synthetic-night-complete.png": await nightCandidate(nightSign, fullGlow, false),
  "synthetic-night-black-panel.png": await nightCandidate(nightSign, fullGlow, true),
  "synthetic-night-unlit-tagline.png": await nightCandidate(unlitSmallSign, mainGlow, false),
};
for (const [name, bytes] of Object.entries(files)) {
  const target = path.join(here, name);
  try {
    const existing = await readFile(target);
    if (sha(existing) !== sha(bytes)) throw new Error(`Frozen image would change: ${name}`);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
    await writeFile(target, bytes, { flag: "wx" });
  }
}
console.log(JSON.stringify({ sourceSha256: sha(source), outputs: Object.fromEntries(Object.entries(files).map(([name, bytes]) => [name, sha(bytes)])) }));
