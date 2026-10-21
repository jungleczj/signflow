import { describe, expect, it } from "vitest";

import {
  handleMockupCommand,
  handleMockupWorkspace,
  type MockupHttpDependencies,
} from "./mockup-http";
import { MockupDatabaseError } from "./supabase-mockup-port";

function dependencies(): MockupHttpDependencies & {
  commands: Array<Readonly<Record<string, unknown>>>;
} {
  const commands: Array<Readonly<Record<string, unknown>>> = [];
  return {
    commands,
    traceId: () => "trace-mockup",
    verifiedActorUserId: async () => "user-1",
    findActiveMembership: async () => ({
      organizationId: "7",
      actorUserId: "user-1",
      role: "owner",
    }),
    port: {
      async recordAsset() {
        throw new Error("unused");
      },
      async applyCommand(input) {
        commands.push(input);
        return { artifactId: "55", replayed: false };
      },
      async loadWorkspace() {
        return {
          projectId: "41",
          signs: [{ id: "12", photos: [], artworks: [], concepts: [] }],
        };
      },
    },
  };
}

function commandRequest(command: string, payload: Record<string, unknown>) {
  return new Request("https://signflow.test/api/projects/41/mockup", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "idempotency-key": `command-${command.toLowerCase()}-1`,
    },
    body: JSON.stringify({ signId: "12", command, payload }),
  });
}

describe("Mockup command boundary", () => {
  it("retires legacy cleanup writes even when credentials exist", async () => {
    const deps = dependencies();
    deps.imageCleanupCapability = () => ({ available: true, code: "READY", primary: "FLUX Fill", fallback: "Gemini Image" });
    const response = await handleMockupCommand(commandRequest("REQUEST_CLEANUP", { photoVersionId: "91", removeMask: { x: 0.1, y: 0.1, width: 0.3, height: 0.2 }, keepMask: { outside: true } }), "41", deps);
    expect(response.status).toBe(410);
    expect(deps.commands).toEqual([]);
  });
  it("normalizes a real calibration command and derives its hash server-side", async () => {
    const deps = dependencies();
    const response = await handleMockupCommand(
      commandRequest("CALIBRATE_PHOTO", {
        photoVersionId: "91",
        start: { x: 0.1, y: 0.5 },
        end: { x: 0.5, y: 0.5 },
        imageWidthPixels: 2000,
        imageHeightPixels: 1200,
        realLengthInches: 100,
        verificationErrorPercent: 1.5,
      }),
      "41",
      deps,
    );

    expect(response.status).toBe(201);
    expect(deps.commands).toEqual([
      expect.objectContaining({
        projectId: "41",
        signId: "12",
        command: "CALIBRATE_PHOTO",
        payload: {
          photoVersionId: "91",
          startX: 0.1,
          startY: 0.5,
          endX: 0.5,
          endY: 0.5,
          imageWidthPixels: 2000,
          imageHeightPixels: 1200,
          realLengthInches: 100,
          verificationErrorPercent: 1.5,
        },
        idempotencyKey: "command-calibrate_photo-1",
        traceId: "trace-mockup",
        commandHash: expect.stringMatching(/^[0-9a-f]{64}$/),
      }),
    ]);
  });

  it("rejects placement outside the photographed surface before persistence", async () => {
    const deps = dependencies();
    const response = await handleMockupCommand(
      commandRequest("CREATE_CONCEPT", {
        photoVersionId: "91",
        artworkVersionId: "92",
        measurementVersionId: null,
        raceway: false,
        faceColor: "#F4F0E6",
        anchorX: 1.1,
        anchorY: 0.4,
        widthInches: 96,
        rotationDegrees: 0,
      }),
      "41",
      deps,
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "MOCKUP_BODY_INVALID" });
    expect(deps.commands).toEqual([]);
  });

  it("rejects out-of-range visual adjustments before persistence", async () => {
    const deps = dependencies();
    const response = await handleMockupCommand(
      commandRequest("CREATE_CONCEPT", {
        photoVersionId: "91",
        artworkVersionId: "92",
        measurementVersionId: null,
        cleanupVersionId: null,
        raceway: false,
        faceColor: "#F4F0E6",
        anchorX: 0.5,
        anchorY: 0.4,
        widthInches: 96,
        rotationDegrees: 0,
        brightness: 99,
      }),
      "41",
      deps,
    );

    expect(response.status).toBe(400);
    expect(deps.commands).toEqual([]);
  });

  it("loads only persisted tenant Mockup artifacts", async () => {
    const deps = dependencies();
    const response = await handleMockupWorkspace(
      new Request("https://signflow.test/api/projects/41/mockup"),
      "41",
      deps,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      workspace: {
        projectId: "41",
        signs: [{ id: "12", photos: [], artworks: [], concepts: [] }],
      },
      capabilities: { imageCleanup: null },
      traceId: "trace-mockup",
    });
  });

  it("returns a safe database code when the persisted workspace RPC fails", async () => {
    const deps = dependencies();
    deps.port.loadWorkspace = async () => {
      throw new MockupDatabaseError("project_mockup_workspace", "PGRST202");
    };

    const response = await handleMockupWorkspace(
      new Request("https://signflow.test/api/projects/41/mockup"),
      "41",
      deps,
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      code: "MOCKUP_WORKSPACE_FAILED",
      databaseCode: "PGRST202",
      traceId: "trace-mockup",
    });
  });

  it("does not create a fake queued cleanup when the evaluated provider is unavailable", async () => {
    const deps = dependencies();
    deps.imageCleanupCapability = () => ({ available: false, code: "AI_CREDENTIAL_MISSING", primary: "FLUX Fill", fallback: "Gemini Image" });
    const response = await handleMockupCommand(
      commandRequest("REQUEST_CLEANUP", { photoVersionId: "91", removeMask: { x: 0.1, y: 0.1, width: 0.3, height: 0.2 }, keepMask: { outside: true } }),
      "41",
      deps,
    );
    expect(response.status).toBe(503);
    expect(deps.commands).toEqual([]);
  });
});
