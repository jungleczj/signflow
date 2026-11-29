import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { describe, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: vi.fn() }));

import { createMockupGenerationWorkerDependencies } from "./mockup-generation-server";
import { reviewMockupCandidate } from "./mockup-visual-review-provider";

const enabled = process.env.RUN_SIGNFLOW_RECOVER_JOB_86 === "1";

describe.skipIf(!enabled)("recover authorized job 86 from its stored candidates", () => {
  it("reviews the existing PNG files and records a rejected attempt", async () => {
    const state = JSON.parse(
      readFileSync("/private/tmp/signflow-job86-recovery.json", "utf8"),
    );
    assert.equal(state.jobId, "86");
    assert.equal(state.traceId, "84af2fac-0dc6-42db-b392-333b5f5598b9");
    assert.equal(state.status, "RUNNING");
    assert.equal(state.attemptState, "CALL_STARTED");
    assert.equal(state.attemptNo, 1);
    assert.equal(state.spec.backer.enabled, false);
    assert.equal(state.spec.lighting, "Halo");

    const d = createMockupGenerationWorkerDependencies();
    const dayHash = "c7c19a398fb3390f57978dcdacb28a4050e8e1f277dfc6145b037d7238283a0b";
    const nightHash = "1b884702a7789b947a8ab9427e69094c723dcad15a5c6b7896b19fab17aaedce";
    const dayPath = `${state.orgId}/project-assets/${dayHash}`;
    const nightPath = `${state.orgId}/project-assets/${nightHash}`;
    const [cleanPlate, artwork, day, night, profile] = await Promise.all([
      d.loadBlob(state.cleanPlate.path),
      d.loadBlob(state.artwork.path),
      d.loadBlob(dayPath),
      d.loadBlob(nightPath),
      d.loadReviewProfile!(state.jobId, state.leaseToken),
    ]);
    for (const [bytes, hash] of [
      [cleanPlate, state.cleanPlate.hash],
      [artwork, state.artwork.hash],
      [day, dayHash],
      [night, nightHash],
    ] as const) {
      assert.equal(createHash("sha256").update(bytes).digest("hex"), hash);
    }
    const review = await reviewMockupCandidate({
      profile,
      apiKey: d.apiKey,
      cleanPlate,
      artwork,
      day,
      night,
      hashes: {
        cleanPlate: state.cleanPlate.hash,
        artwork: state.artwork.hash,
        day: dayHash,
        night: nightHash,
      },
      spec: state.spec,
      placement: state.placement,
      selectionMode: "COLLECT_ALL_PASS",
      fetcher: d.fetcher,
    });
    writeFileSync(
      "/private/tmp/signflow-job86-review.json",
      JSON.stringify(review),
      { mode: 0o600 },
    );
    console.info("job86_visual_review", {
      verdict: review.verdict,
      confidence: review.confidence,
      checks: review.checks,
    });
    // A visible dark rectangle and unlit tagline must never auto-publish.
    assert.notEqual(review.verdict, "PASS");
    assert.ok(
      review.checks.sceneConsistency !== "PASS" ||
        review.checks.nightSignPresent !== "PASS",
    );
    const metadata = await sharp(day).metadata();
    assert.ok(metadata.width && metadata.height);
    const results = (hash: string, path: string, mode: "DAY" | "NIGHT") => ({
      hash,
      path,
      mimeType: "image/png" as const,
      widthPixels: metadata.width!,
      heightPixels: metadata.height!,
      usage:
        mode === "DAY"
          ? { promptTokenCount: 7661, candidatesTokenCount: 1483, totalTokenCount: 9144 }
          : { promptTokenCount: 9390, candidatesTokenCount: 1481, totalTokenCount: 11343 },
      elapsedMs: mode === "DAY" ? 14955 : 20658,
    });
    const status = await d.completeAttempt!({
      jobId: state.jobId,
      leaseToken: state.leaseToken,
      attemptNo: 1,
      day: results(dayHash, dayPath, "DAY"),
      night: results(nightHash, nightPath, "NIGHT"),
      review,
      generationCostMicros: 1_000_000,
      traceId: state.traceId,
    });
    console.info("job86_recorded_status", status);
    assert.equal(status, "QUEUED");
  }, 180_000);
});
