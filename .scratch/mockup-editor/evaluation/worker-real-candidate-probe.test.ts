import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  executeMockupGenerationJob,
  type MockupGenerationClaim,
  type MockupGenerationWorkerDependencies,
} from "../../../apps/web/src/lib/projects/mockup-generation-worker";

const runRoot = join(import.meta.dirname, "runs");
const hash = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");

async function probe(dayPath: string | null, nightPath: string | null) {
  const source = join(runRoot, "real-sign4-night-v2");
  const manifest = JSON.parse(
    await readFile(join(source, "source-manifest.json"), "utf8"),
  );
  const clean = new Uint8Array(await readFile(join(source, "clean-plate.png")));
  const artwork = new Uint8Array(await readFile(join(source, "artwork.png")));
  expect(hash(clean)).toBe(manifest.cleanPlate.hash);
  expect(hash(artwork)).toBe(manifest.artwork.hash);

  const day = dayPath ? new Uint8Array(await readFile(dayPath)) : clean;
  const night = nightPath ? new Uint8Array(await readFile(nightPath)) : null;
  const organizationId = "7";
  const cleanPath = `${organizationId}/project-assets/${hash(clean)}`;
  const artworkPath = `${organizationId}/project-assets/${hash(artwork)}`;
  const claim: MockupGenerationClaim = {
    jobId: "22",
    leaseToken: "00000000-0000-4000-8000-000000000022",
    organizationId,
    projectId: manifest.projectId,
    signId: manifest.signId,
    photoVersionId: manifest.photoVersionId,
    cleanupVersionId: manifest.activeCleanupVersionId,
    artworkVersionId: manifest.artwork.id,
    cleanPlate: { path: cleanPath, hash: hash(clean), mimeType: "image/png" },
    artwork: { path: artworkPath, hash: hash(artwork), mimeType: "image/png" },
    spec: manifest.spec,
    placement: manifest.placement,
    dayPrompt: "OFFLINE DAY candidate QA probe",
    nightPrompt: night ? "OFFLINE NIGHT candidate QA probe" : null,
    profile: {
      routeKey: "image.mockup.generate",
      provider: "GOOGLE",
      modelId: "gemini-nano-banana-2.1",
      status: "APPROVED",
      evaluatedAt: "2026-10-30T00:00:00Z",
      endpoint:
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent",
      timeoutMs: 120000,
      maxInputBytes: 36 * 1024 * 1024,
      maxOutputBytes: 16 * 1024 * 1024,
      unitCostMicros: null,
    },
  };
  const completeJob = vi.fn(async () => {});
  const storeBlob = vi.fn(async () => {});
  const fetcher = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    const request = JSON.parse(String(init?.body));
    const prompt = request.contents[0].parts[0].text as string;
    const chosen = prompt.includes("NIGHT") ? night : day;
    if (!chosen) throw new Error("OFFLINE_CANDIDATE_MISSING");
    return Response.json({
      candidates: [
        {
          content: {
            parts: [
              {
                inlineData: {
                  mimeType: chosen === clean ? "image/png" : "image/jpeg",
                  data: Buffer.from(chosen).toString("base64"),
                },
              },
            ],
          },
        },
      ],
      usageMetadata: { promptTokenCount: 1, totalTokenCount: 2 },
    });
  });
  const d: MockupGenerationWorkerDependencies = {
    apiKey: "offline-only",
    claimJob: async () => claim,
    loadBlob: async (path) => {
      if (path === cleanPath) return clean;
      if (path === artworkPath) return artwork;
      throw new Error("OFFLINE_ASSET_MISSING");
    },
    storeBlob,
    completeJob,
    fetcher: fetcher as typeof fetch,
  };
  const outcome = await executeMockupGenerationJob("22", "offline-qa", d);
  return {
    outcome,
    final: completeJob.mock.calls[0]?.[0],
    fetchCount: fetcher.mock.calls.length,
    storedCount: storeBlob.mock.calls.length,
  };
}

describe("Task 22 frozen Sign 4 real candidate through actual worker", () => {
  it("reports NIGHT v2 downstream QA, using an unchanged clean plate as the DAY control", async () => {
    const nightPath = join(runRoot, "real-sign4-night-v2", "candidate.jpg");
    const result = await probe(null, nightPath);
    console.log("SIGN4_NIGHT_V2_WORKER_PROBE", result);
    expect(result.fetchCount).toBe(2);
    expect(result.final).toBeDefined();
  });

  it("reports DAY downstream QA once its frozen candidate exists", async () => {
    const dayPath = join(runRoot, "real-sign4-day", "candidate.jpg");
    let dayExists = true;
    try {
      await readFile(dayPath);
    } catch {
      dayExists = false;
    }
    if (!dayExists) return;
    const result = await probe(dayPath, null);
    console.log("SIGN4_DAY_WORKER_PROBE", result);
    expect(result.fetchCount).toBe(1);
    expect(result.final).toBeDefined();
  });

  it("reports the paired real DAY and NIGHT v2 candidates in one frozen job", async () => {
    const dayPath = join(runRoot, "real-sign4-day", "candidate.jpg");
    const nightPath = join(runRoot, "real-sign4-night-v2", "candidate.jpg");
    const result = await probe(dayPath, nightPath);
    console.log("SIGN4_PAIRED_WORKER_PROBE", result);
    expect(result.fetchCount).toBe(2);
    expect(result.final).toBeDefined();
  });
});
