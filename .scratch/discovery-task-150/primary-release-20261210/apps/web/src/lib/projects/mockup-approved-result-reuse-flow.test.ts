import { describe, expect, it, vi } from "vitest";
import type { MockupPromptSpec } from "@signflow/vertical-signage";

import {
  loadMockupGenerationJob,
  submitMockupGeneration,
} from "./mockup-generation-client";
import {
  handleMockupGenerationRead,
  handleMockupGenerationStart,
  type MockupGenerationHttpDependencies,
} from "./mockup-generation-http";
import {
  savedMockupImageUrl,
  selectMockupPreviewJob,
} from "../../../app/projects/[projectId]/mockups/new/mockup-editor";

const command = {
  projectId: "11",
  signId: "39",
  photoVersionId: "19",
  cleanupVersionId: "22",
  artworkVersionId: "43",
  idempotencyKey: "repeat-approved-mockup",
  spec: {
    signType: "Channel Letters",
    fabrication: "Channel Letters",
    material: "Acrylic",
    mounting: "Flush Mount",
    lighting: "Front-lit",
    face: { enabled: true, color: { source: "CUSTOM", srgb: "#442288" } },
    return: { enabled: true, color: { source: "CUSTOM", srgb: "#111111" } },
    led: { enabled: true, color: { source: "CUSTOM", srgb: "#8855dd" } },
    backer: { enabled: false },
  } as MockupPromptSpec,
  placement: {
    centerX: 0.5,
    centerY: 0.35,
    widthRatio: 0.3,
    rotationDegrees: 0,
  },
  nightView: true,
};

describe("approved mockup result reuse", () => {
  it("reads and displays the existing DAY/NIGHT assets without scheduling generation", async () => {
    const dependencies: MockupGenerationHttpDependencies = {
      verifiedActorUserId: async () => "actor-1",
      startJob: vi.fn(async () => ({
        id: "88",
        status: "SUCCEEDED" as const,
        replayed: true,
      })),
      readJob: vi.fn(async () => ({
        id: "88",
        status: "SUCCEEDED" as const,
        cleanupVersionId: "22",
        dayUrl: "/api/projects/11/assets/saved-day",
        nightUrl: "/api/projects/11/assets/saved-night",
        errorCode: null,
      })),
      scheduleJob: vi.fn(),
      traceId: () => "reuse-trace",
    };
    const fetcher = vi.fn(async (resource: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(
        new URL(String(resource), "https://signflow.test"),
        init,
      );
      return request.method === "POST"
        ? handleMockupGenerationStart(request, "11", dependencies)
        : handleMockupGenerationRead(request, "11", dependencies);
    });

    const started = await submitMockupGeneration(command, { fetcher });
    expect(started).toMatchObject({ jobId: "88", status: "SUCCEEDED" });
    expect(dependencies.scheduleJob).not.toHaveBeenCalled();

    const { job } = await loadMockupGenerationJob("11", started.jobId, {
      fetcher,
    });
    const preview = selectMockupPreviewJob(job, command.cleanupVersionId);
    expect(savedMockupImageUrl(preview, command.cleanupVersionId, false)).toBe(
      "/api/projects/11/assets/saved-day",
    );
    expect(savedMockupImageUrl(preview, command.cleanupVersionId, true)).toBe(
      "/api/projects/11/assets/saved-night",
    );
    expect(dependencies.readJob).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: "actor-1",
        projectId: "11",
        jobId: "88",
      }),
    );
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("never schedules a terminal result even if its replay flag is malformed", async () => {
    const dependencies: MockupGenerationHttpDependencies = {
      verifiedActorUserId: async () => "actor-1",
      startJob: vi.fn(async () => ({
        id: "88",
        status: "SUCCEEDED" as const,
        replayed: false,
      })),
      readJob: vi.fn(async () => null),
      scheduleJob: vi.fn(),
      traceId: () => "reuse-trace",
    };
    const response = await handleMockupGenerationStart(
      new Request("https://signflow.test/api/projects/11/mockup/generation", {
        method: "POST",
        headers: { "idempotency-key": command.idempotencyKey },
        body: JSON.stringify(command),
      }),
      "11",
      dependencies,
    );
    expect(response.status).toBe(202);
    expect(dependencies.scheduleJob).not.toHaveBeenCalled();
  });
});
