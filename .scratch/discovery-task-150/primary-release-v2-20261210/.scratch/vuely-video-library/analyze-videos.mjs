#!/usr/bin/env node

import { spawn } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ALLOWED_ARTIFACT_LABELS = new Set([
  "presenter-webcam",
  "recorder-controls",
  "cursor-emphasis",
  "loom-player",
  "browser-chrome",
  "os-chrome",
]);

export function parseFrameRate(value) {
  const text = String(value).trim();
  if (text.includes("/")) {
    const [numerator, denominator] = text.split("/").map(Number);
    if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
      throw new Error(`Invalid frame rate: ${value}`);
    }
    return numerator / denominator;
  }
  const rate = Number(text);
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error(`Invalid frame rate: ${value}`);
  }
  return rate;
}

export function applyArtifactMasks(pixels, width, height, seconds, regions) {
  const masked = Uint8Array.from(pixels);
  for (const region of regions) {
    if (seconds < region.startSeconds || seconds > region.endSeconds) continue;
    const startX = Math.max(0, Math.floor(region.x * width));
    const startY = Math.max(0, Math.floor(region.y * height));
    const endX = Math.min(width, Math.ceil((region.x + region.width) * width));
    const endY = Math.min(height, Math.ceil((region.y + region.height) * height));
    for (let y = startY; y < endY; y += 1) {
      for (let x = startX; x < endX; x += 1) {
        masked[y * width + x] = 127;
      }
    }
  }
  return masked;
}

export function hammingDistance(left, right) {
  let bits = left ^ right;
  let distance = 0;
  while (bits) {
    distance += Number(bits & 1n);
    bits >>= 1n;
  }
  return distance;
}

export function differenceHash(pixels, width, height) {
  if (width !== 9 || height !== 8 || pixels.length !== width * height) {
    throw new Error("differenceHash requires a 9x8 grayscale frame.");
  }
  let hash = 0n;
  let bit = 0n;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width - 1; x += 1) {
      if (pixels[y * width + x] < pixels[y * width + x + 1]) {
        hash |= 1n << bit;
      }
      bit += 1n;
    }
  }
  return hash;
}

export function buildFrameClusters(
  frames,
  { threshold, fps, maxClusterSeconds = Number.POSITIVE_INFINITY },
) {
  if (frames.length === 0) {
    return { processedFrameCount: 0, clusters: [], representativeFrames: [] };
  }

  const clusters = [];
  let start = 0;
  let anchorHash = frames[0].hash;
  for (let index = 1; index < frames.length; index += 1) {
    const exceedsVisualThreshold = hammingDistance(anchorHash, frames[index].hash) > threshold;
    const exceedsDuration = (index - start) / fps >= maxClusterSeconds;
    if (exceedsVisualThreshold || exceedsDuration) {
      clusters.push(createCluster(frames, start, index - 1, fps));
      start = index;
      anchorHash = frames[index].hash;
    }
  }
  clusters.push(createCluster(frames, start, frames.length - 1, fps));

  return {
    processedFrameCount: frames.length,
    clusters,
    representativeFrames: clusters.map((cluster) => cluster.representativeFrame),
  };
}

export function validateArtifactConfig(config) {
  const errors = [];
  for (let index = 1; index <= 19; index += 1) {
    const videoId = String(index).padStart(2, "0");
    const entry = config[videoId];
    if (!entry) {
      errors.push(`Missing video ${videoId} artifact configuration.`);
      continue;
    }
    if (!Array.isArray(entry.regions)) {
      errors.push(`Video ${videoId} regions must be an array.`);
      continue;
    }
    entry.regions.forEach((region, regionIndex) => {
      if (!ALLOWED_ARTIFACT_LABELS.has(region.label)) {
        errors.push(`Video ${videoId} region ${regionIndex} has unsupported label ${region.label}.`);
      }
      for (const field of ["startSeconds", "endSeconds", "x", "y", "width", "height"]) {
        if (!Number.isFinite(region[field])) {
          errors.push(`Video ${videoId} region ${regionIndex} has invalid ${field}.`);
        }
      }
      if (
        region.startSeconds < 0 ||
        region.endSeconds < region.startSeconds ||
        region.x < 0 ||
        region.y < 0 ||
        region.width <= 0 ||
        region.height <= 0 ||
        region.x + region.width > 1 ||
        region.y + region.height > 1
      ) {
        errors.push(`Video ${videoId} region ${regionIndex} is outside normalized bounds.`);
      }
    });
  }
  return errors;
}

export function chunkItems(items, chunkSize) {
  if (!Number.isInteger(chunkSize) || chunkSize <= 0) {
    throw new Error("chunkSize must be a positive integer.");
  }
  const chunks = [];
  for (let index = 0; index < items.length; index += chunkSize) {
    chunks.push(items.slice(index, index + chunkSize));
  }
  return chunks;
}

function createCluster(frames, startIndex, endIndex, fps) {
  const representativeIndex = Math.floor((startIndex + endIndex) / 2);
  return {
    startFrame: frames[startIndex].index,
    endFrame: frames[endIndex].index,
    startSeconds: frames[startIndex].seconds,
    endSeconds: frames[endIndex].seconds,
    durationSeconds: (endIndex - startIndex + 1) / fps,
    representativeFrame: frames[representativeIndex].index,
  };
}

const MODULE_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
const DEFAULTS = {
  videos: path.join(MODULE_DIRECTORY, "videos"),
  config: path.join(MODULE_DIRECTORY, "artifact-masks.json"),
  output: path.join(MODULE_DIRECTORY, "evidence", "2026-09-26-frame-baseline"),
  threshold: 10,
  maxClusterSeconds: 15,
};

async function main() {
  const options = parseArguments(process.argv.slice(2));
  const config = JSON.parse(await readFile(options.config, "utf8"));
  const configErrors = validateArtifactConfig(config);
  if (configErrors.length) throw new Error(configErrors.join("\n"));

  const filenames = (await readdir(options.videos))
    .filter((filename) => filename.toLowerCase().endsWith(".mp4"))
    .sort();
  const videoIds = filenames.map(videoIdFromFilename);
  if (filenames.length !== 19 || new Set(videoIds).size !== 19) {
    throw new Error(`Expected 19 uniquely numbered MP4 files; found ${filenames.length}.`);
  }

  await mkdir(path.join(options.output, "reports"), { recursive: true });
  await mkdir(path.join(options.output, "contact-sheets-batched"), { recursive: true });

  const reports = [];
  for (const filename of filenames) {
    const videoId = videoIdFromFilename(filename);
    const videoPath = path.join(options.videos, filename);
    process.stdout.write(`[${videoId}/19] decoding every frame: ${filename}\n`);
    const metadata = await probeVideo(videoPath);
    const frames = await decodeEveryFrame(videoPath, metadata.fps, config[videoId].regions);
    const clusterResult = buildFrameClusters(frames, {
      threshold: options.threshold,
      fps: metadata.fps,
      maxClusterSeconds: options.maxClusterSeconds,
    });
    const expectedFrameEstimate = Math.round(metadata.durationSeconds * metadata.fps);
    const coverageRatio = frames.length / expectedFrameEstimate;
    if (coverageRatio < 0.995 || coverageRatio > 1.05) {
      throw new Error(
        `Video ${videoId} frame coverage ${coverageRatio.toFixed(5)} is outside 0.995–1.05.`,
      );
    }

    await renderMaskedContactSheets(
      videoPath,
      clusterResult.representativeFrames,
      config[videoId].regions,
      path.join(options.output, "contact-sheets-batched"),
      videoId,
    );

    const report = {
      videoId,
      filename,
      evidenceLabel: "OBSERVED",
      sourceImmutable: true,
      metadata,
      decodedFrameCount: frames.length,
      expectedFrameEstimate,
      coverageRatio,
      artifactMaskNotes: config[videoId].notes,
      artifactRegions: config[videoId].regions,
      clusterThresholdHammingBits: options.threshold,
      maxClusterSeconds: options.maxClusterSeconds,
      processedFrameCount: clusterResult.processedFrameCount,
      clusterCount: clusterResult.clusters.length,
      clusters: clusterResult.clusters.map((cluster, index) => ({
        ...cluster,
        contactSheetBatch: Math.floor(index / 32) + 1,
        contactSheetPage: Math.floor((index % 32) / 16) + 1,
        contactSheetCell: (index % 16) + 1,
      })),
    };
    reports.push(report);
    await writeJson(path.join(options.output, "reports", `${videoId}.json`), report);
  }

  const totalDecodedFrames = reports.reduce((sum, report) => sum + report.decodedFrameCount, 0);
  const totalExpectedFrames = reports.reduce((sum, report) => sum + report.expectedFrameEstimate, 0);
  const summary = {
    generatedAt: new Date().toISOString(),
    command: "node .scratch/vuely-video-library/analyze-videos.mjs",
    videoCoverage: `${reports.length}/19`,
    totalDecodedFrames,
    totalExpectedFrameEstimate: totalExpectedFrames,
    aggregateCoverageRatio: totalDecodedFrames / totalExpectedFrames,
    totalClusters: reports.reduce((sum, report) => sum + report.clusterCount, 0),
    productUiExclusions: [...ALLOWED_ARTIFACT_LABELS],
    reports: reports.map((report) => ({
      videoId: report.videoId,
      filename: report.filename,
      frames: report.decodedFrameCount,
      coverageRatio: report.coverageRatio,
      clusters: report.clusterCount,
    })),
  };
  await writeJson(path.join(options.output, "summary.json"), summary);
  await writeFile(path.join(options.output, "SUMMARY.md"), renderSummary(summary), "utf8");
  process.stdout.write(
    `Analyzed ${summary.videoCoverage}: ${summary.totalDecodedFrames} frames, ${summary.totalClusters} review states.\n`,
  );
}

function parseArguments(argumentsList) {
  const options = { ...DEFAULTS };
  for (let index = 0; index < argumentsList.length; index += 1) {
    const argument = argumentsList[index];
    if (argument === "--videos" || argument === "--config" || argument === "--output") {
      const value = argumentsList[index + 1];
      if (!value) throw new Error(`${argument} requires a path.`);
      options[argument.slice(2)] = path.resolve(value);
      index += 1;
    } else if (argument === "--threshold" || argument === "--max-cluster-seconds") {
      const value = Number(argumentsList[index + 1]);
      if (!Number.isFinite(value) || value <= 0) throw new Error(`${argument} requires a number.`);
      if (argument === "--threshold") options.threshold = value;
      else options.maxClusterSeconds = value;
      index += 1;
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }
  return options;
}

function videoIdFromFilename(filename) {
  const match = /^(\d{2})_/.exec(filename);
  if (!match) throw new Error(`Video filename must begin with a two-digit id: ${filename}`);
  return match[1];
}

async function probeVideo(videoPath) {
  const output = await runProcess("ffprobe", [
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-show_entries",
    "stream=width,height,avg_frame_rate:format=duration",
    "-of",
    "json",
    videoPath,
  ]);
  const result = JSON.parse(output);
  const stream = result.streams?.[0];
  if (!stream) throw new Error(`No video stream in ${videoPath}.`);
  return {
    width: Number(stream.width),
    height: Number(stream.height),
    fps: parseFrameRate(stream.avg_frame_rate),
    durationSeconds: Number(result.format.duration),
  };
}

async function decodeEveryFrame(videoPath, fps, regions) {
  const frameByteLength = 9 * 8;
  const child = spawn("ffmpeg", buildDecodeFfmpegArgs(videoPath));
  const frames = [];
  let pending = Buffer.alloc(0);
  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  child.stdout.on("data", (chunk) => {
    pending = Buffer.concat([pending, chunk]);
    while (pending.length >= frameByteLength) {
      const rawFrame = pending.subarray(0, frameByteLength);
      pending = pending.subarray(frameByteLength);
      const index = frames.length;
      const seconds = index / fps;
      const masked = applyArtifactMasks(rawFrame, 9, 8, seconds, regions);
      frames.push({ index, seconds, hash: differenceHash(masked, 9, 8) });
    }
  });
  const exitCode = await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", resolve);
  });
  if (exitCode !== 0) throw new Error(`ffmpeg decode failed (${exitCode}): ${stderr.trim()}`);
  if (pending.length !== 0) throw new Error(`Incomplete raw frame (${pending.length} bytes).`);
  return frames;
}

export function buildDecodeFfmpegArgs(videoPath) {
  return [
    "-hide_banner",
    "-loglevel",
    "error",
    "-i",
    videoPath,
    "-an",
    "-sn",
    "-vf",
    "scale=9:8:flags=area,format=gray",
    "-pix_fmt",
    "gray",
    "-fps_mode",
    "passthrough",
    "-f",
    "rawvideo",
    "pipe:1",
  ];
}

async function renderMaskedContactSheets(
  videoPath,
  representativeFrames,
  regions,
  outputDirectory,
  videoId,
) {
  const batches = chunkItems(representativeFrames, 32);
  for (let batchIndex = 0; batchIndex < batches.length; batchIndex += 1) {
    await runProcess(
      "ffmpeg",
      buildContactSheetFfmpegArgs({
        videoPath,
        representativeFrames: batches[batchIndex],
        regions,
        outputDirectory,
        videoId,
        batchIndex,
      }),
    );
  }
}

export function buildContactSheetFfmpegArgs({
  videoPath,
  representativeFrames,
  regions,
  outputDirectory,
  videoId,
  batchIndex,
}) {
  const drawboxes = regions.map(
    (region) =>
      `drawbox=x=iw*${region.x}:y=ih*${region.y}:w=iw*${region.width}:h=ih*${region.height}:color=white:t=fill:enable='between(t\\,${region.startSeconds}\\,${region.endSeconds})'`,
  );
  const selection = representativeFrames.map((frame) => `eq(n\\,${frame})`).join("+");
  const filters = [
    ...drawboxes,
    `select='${selection}'`,
    "scale=400:-2:flags=lanczos",
    "tile=4x4:padding=4:margin=4:color=white",
    "format=rgb24",
  ].join(",");
  const outputPattern = path.join(
    outputDirectory,
    `${videoId}-batch-${String(batchIndex + 1).padStart(2, "0")}-page-%03d.png`,
  );
  return [
    "-hide_banner",
    "-loglevel",
    "error",
    "-i",
    videoPath,
    "-an",
    "-sn",
    "-vf",
    filters,
    "-vsync",
    "vfr",
    outputPattern,
  ];
}

function runProcess(command, argumentsList) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, argumentsList);
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.once("error", reject);
    child.once("close", (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(`${command} failed (${code}): ${stderr.trim()}`));
    });
  });
}

async function writeJson(filePath, value) {
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function renderSummary(summary) {
  const rows = summary.reports
    .map(
      (report) =>
        `| ${report.videoId} | ${report.frames} | ${(report.coverageRatio * 100).toFixed(2)}% | ${report.clusters} |`,
    )
    .join("\n");
  return `# Vuely frame-analysis summary\n\n- Generated: ${summary.generatedAt}\n- Video coverage: ${summary.videoCoverage}\n- Decoded frames: ${summary.totalDecodedFrames}\n- Estimated frames: ${summary.totalExpectedFrameEstimate}\n- Aggregate coverage: ${(summary.aggregateCoverageRatio * 100).toFixed(2)}%\n- Review states: ${summary.totalClusters}\n\n| Video | Decoded frames | Coverage | Review states |\n| --- | ---: | ---: | ---: |\n${rows}\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    process.stderr.write(`${error.stack ?? error.message}\n`);
    process.exitCode = 1;
  });
}
