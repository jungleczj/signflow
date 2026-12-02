#!/usr/bin/env node
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("../../", import.meta.url)));
const manifestPath = join(
  root,
  "scripts/sign-codes/data-sources/manifest.json",
);

function parseArgs(argv) {
  const options = { only: [], force: false, list: false, strict: true };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--force") options.force = true;
    else if (arg === "--list") options.list = true;
    else if (arg === "--no-strict") options.strict = false;
    else if (arg === "--only") options.only.push(argv[++index]);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
}

function download(url, target) {
  const result = spawnSync(
    "curl",
    [
      "-fL",
      "--retry",
      "3",
      "--connect-timeout",
      "30",
      "--max-time",
      "900",
      "-o",
      target,
      url,
    ],
    { encoding: "utf8" },
  );
  if (result.status !== 0) {
    throw new Error(`download failed (${result.status}): ${url}`);
  }
}

function verify(source, path) {
  const bytes = statSync(path).size;
  if (source.bytes !== undefined && bytes !== source.bytes) {
    throw new Error(
      `${source.id}: byte size ${bytes} != pinned ${source.bytes}`,
    );
  }
  if (!source.sha256) return;
  const digest = sha256FileSync(path);
  if (digest !== source.sha256) {
    throw new Error(
      `${source.id}: sha256 ${digest} != pinned ${source.sha256}`,
    );
  }
}

function sha256FileSync(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function extractDerivedZip(source, allSources) {
  const children = allSources.filter((item) => item.derivedFrom === source.id);
  if (!children.length) return;
  const zipPath = join(root, source.cachePath);
  const result = spawnSync("unzip", ["-p", zipPath], {
    encoding: "buffer",
    maxBuffer: 256 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(`unzip failed for ${source.id}`);
  }
  for (const child of children) {
    const target = join(root, child.cachePath);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, result.stdout);
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const sources = manifest.sources.filter(
    (source) => !options.only.length || options.only.includes(source.id),
  );

  if (options.list) {
    for (const source of sources) {
      console.log(
        `${source.id}\t${source.source}\t${source.cachePath}\t${source.sha256 ?? "no-hash"}`,
      );
    }
    return;
  }

  for (const source of sources) {
    if (source.derivedFrom) {
      console.log(`${source.id}: derived, created with ${source.derivedFrom}`);
      continue;
    }
    const target = join(root, source.cachePath);
    mkdirSync(dirname(target), { recursive: true });
    const alreadyValid =
      existsSync(target) &&
      (!source.sha256 || sha256FileSync(target) === source.sha256);
    if (alreadyValid && !options.force) {
      console.log(`${source.id}: cached (${source.cachePath})`);
    } else {
      const temp = `${target}.download-${process.pid}`;
      console.log(`${source.id}: downloading ${source.url}`);
      try {
        download(source.url, temp);
        if (options.strict) verify(source, temp);
        renameSync(temp, target);
      } finally {
        if (existsSync(temp)) rmSync(temp, { force: true });
      }
    }
    if (source.id.includes("gazetteer") && source.url.endsWith(".zip")) {
      extractDerivedZip(source, manifest.sources);
    }
  }

  for (const source of sources) {
    if (!source.derivedFrom) continue;
    const target = join(root, source.cachePath);
    if (!existsSync(target)) {
      throw new Error(`${source.id}: derived file missing ${source.cachePath}`);
    }
    if (options.strict) verify(source, target);
    console.log(`${source.id}: verified derived file`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
