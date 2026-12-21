import assert from "node:assert/strict";
import test from "node:test";

import {
  applyArtifactMasks,
  buildFrameClusters,
  buildContactSheetFfmpegArgs,
  buildDecodeFfmpegArgs,
  chunkItems,
  differenceHash,
  hammingDistance,
  parseFrameRate,
  validateArtifactConfig,
} from "./analyze-videos.mjs";

test("parseFrameRate converts fractional and integer rates", () => {
  assert.equal(parseFrameRate("30000/1001").toFixed(3), "29.970");
  assert.equal(parseFrameRate("30/1"), 30);
  assert.equal(parseFrameRate("24"), 24);
});

test("applyArtifactMasks masks only active normalized regions", () => {
  const pixels = Uint8Array.from({ length: 16 }, (_, index) => index);
  const regions = [
    {
      label: "presenter-webcam",
      startSeconds: 1,
      endSeconds: 3,
      x: 0,
      y: 0.5,
      width: 0.5,
      height: 0.5,
    },
  ];

  assert.deepEqual(
    [...applyArtifactMasks(pixels, 4, 4, 0.5, regions)],
    [...pixels],
  );
  assert.deepEqual(
    [...applyArtifactMasks(pixels, 4, 4, 2, regions)],
    [0, 1, 2, 3, 4, 5, 6, 7, 127, 127, 10, 11, 127, 127, 14, 15],
  );
});

test("hammingDistance compares fixed-width frame hashes", () => {
  assert.equal(hammingDistance(0b1010n, 0b0011n), 2);
  assert.equal(hammingDistance(0n, (1n << 64n) - 1n), 64);
});

test("differenceHash ignores a masked recording artifact but detects page structure", () => {
  const base = Uint8Array.from({ length: 72 }, () => 20);
  const artifactChanged = Uint8Array.from(base);
  artifactChanged[0] = 250;
  artifactChanged[1] = 250;
  const pageChanged = Uint8Array.from(base);
  for (let y = 0; y < 8; y += 1) pageChanged[y * 9 + 7] = 250;
  const mask = [
    {
      label: "recorder-controls",
      startSeconds: 0,
      endSeconds: 10,
      x: 0,
      y: 0,
      width: 2 / 9,
      height: 1 / 8,
    },
  ];

  const baseHash = differenceHash(applyArtifactMasks(base, 9, 8, 1, mask), 9, 8);
  const artifactHash = differenceHash(
    applyArtifactMasks(artifactChanged, 9, 8, 1, mask),
    9,
    8,
  );
  const pageHash = differenceHash(applyArtifactMasks(pageChanged, 9, 8, 1, mask), 9, 8);

  assert.equal(artifactHash, baseHash);
  assert.notEqual(pageHash, baseHash);
});

test("buildFrameClusters processes every frame and retains state boundaries", () => {
  const frames = [0n, 0n, 1n, 1n, 0xffn, 0xffn].map((hash, index) => ({
    index,
    seconds: index / 2,
    hash,
  }));

  const result = buildFrameClusters(frames, { threshold: 2, fps: 2 });

  assert.equal(result.processedFrameCount, frames.length);
  assert.deepEqual(
    result.clusters.map(({ startFrame, endFrame }) => [startFrame, endFrame]),
    [
      [0, 3],
      [4, 5],
    ],
  );
  assert.deepEqual(result.representativeFrames, [1, 4]);
});

test("validateArtifactConfig requires explicit 19-video coverage and allowed labels", () => {
  const valid = Object.fromEntries(
    Array.from({ length: 19 }, (_, index) => [
      String(index + 1).padStart(2, "0"),
      { regions: [] },
    ]),
  );
  valid["01"].regions.push({
    label: "recorder-controls",
    startSeconds: 0,
    endSeconds: 10,
    x: 0,
    y: 0,
    width: 0.1,
    height: 0.2,
  });

  assert.deepEqual(validateArtifactConfig(valid), []);
  delete valid["19"];
  assert.match(validateArtifactConfig(valid).join("\n"), /missing video 19/i);
});

test("chunkItems bounds contact-sheet selector size without dropping representatives", () => {
  const representatives = Array.from({ length: 70 }, (_, index) => index * 10);
  const chunks = chunkItems(representatives, 32);

  assert.deepEqual(chunks.map((chunk) => chunk.length), [32, 32, 6]);
  assert.deepEqual(chunks.flat(), representatives);
});

test("contact-sheet export uses explicit RGB PNG instead of range-sensitive MJPEG", () => {
  const argumentsList = buildContactSheetFfmpegArgs({
    videoPath: "/tmp/input.mp4",
    representativeFrames: [1, 20],
    regions: [],
    outputDirectory: "/tmp/output",
    videoId: "04",
    batchIndex: 0,
  });

  assert.match(argumentsList[argumentsList.indexOf("-vf") + 1], /format=rgb24/);
  assert.match(argumentsList.at(-1), /\.png$/);
});

test("raw frame decoding preserves the source time base instead of duplicating VFR frames", () => {
  const argumentsList = buildDecodeFfmpegArgs("/tmp/input.mp4");

  assert.deepEqual(
    argumentsList.slice(argumentsList.indexOf("-fps_mode"), argumentsList.indexOf("-fps_mode") + 2),
    ["-fps_mode", "passthrough"],
  );
});
