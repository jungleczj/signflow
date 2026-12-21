import { describe, expect, it, vi } from "vitest";

import {
  handleMockupCommand,
  handleMockupWorkspace,
  type MockupHttpDependencies,
} from "./mockup-http";
import { MockupDatabaseError } from "./supabase-mockup-port";
import { mockupWorkspaceFromApi } from "./mockup-read-model";

function savedImageWorkspace() {
  const firstPhotoHash = "a".repeat(64);
  const secondPhotoHash = "b".repeat(64);
  const activeCleanupHash = "c".repeat(64);
  const historicalCleanupHash = "d".repeat(64);
  return {
    firstPhotoHash,
    secondPhotoHash,
    activeCleanupHash,
    historicalCleanupHash,
    value: {
      projectId: "41",
      organizationId: "7",
      signs: [
        {
          id: "12",
          name: "Main storefront",
          photos: [
            {
              id: "91",
              cleanupSessionId: "101",
              activeCleanupVersionId: "201",
              content_hash: firstPhotoHash,
              mime_type: "image/jpeg",
              width_pixels: 2400,
              height_pixels: 1600,
              created_at: "2026-10-30T00:00:00Z",
            },
            {
              id: "92",
              cleanupSessionId: null,
              activeCleanupVersionId: null,
              content_hash: secondPhotoHash,
              mime_type: "image/jpeg",
              width_pixels: 2400,
              height_pixels: 1600,
              created_at: "2026-10-30T00:01:00Z",
            },
          ],
          measurements: [],
          artworks: [
            {
              id: "93",
              photo_version_id: "91",
              content_hash: "e".repeat(64),
              mime_type: "image/png",
              width_pixels: 800,
              height_pixels: 300,
              created_at: "2026-10-30T00:02:00Z",
            },
          ],
          cleanups: [
            {
              id: "201",
              status: "SUCCEEDED",
              clean_plate_hash: activeCleanupHash,
              created_at: "2026-10-30T00:03:00Z",
              sessionOwned: true,
            },
            {
              id: "200",
              status: "SUCCEEDED",
              clean_plate_hash: historicalCleanupHash,
              created_at: "2026-10-29T00:03:00Z",
              sessionOwned: true,
            },
          ],
          concepts: [],
        },
      ],
    },
  };
}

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

describe("authorized workspace read scheduling", () => {
  it("overlaps the two authorized reads but waits for membership before signing or returning", async () => {
    const deps = dependencies();
    let releaseMembership!: (
      value: Awaited<ReturnType<typeof deps.findActiveMembership>>,
    ) => void;
    deps.findActiveMembership = () =>
      new Promise((resolve) => {
        releaseMembership = resolve;
      });
    let workspaceStarted = false;
    deps.port.loadWorkspace = async () => {
      workspaceStarted = true;
      return savedImageWorkspace().value;
    };
    const signAsset = vi.fn(
      async () =>
        "https://storage.example/storage/v1/render/image/sign/project-assets/fixture",
    );
    let returned = false;
    const responsePromise = handleMockupWorkspace(
      new Request("https://signflow.test/api/projects/41/mockup"),
      "41",
      {
        ...deps,
        createDisplayAssetUrl: signAsset,
      },
    ).then((response) => {
      returned = true;
      return response;
    });
    try {
      await vi.waitFor(() => expect(workspaceStarted).toBe(true), {
        timeout: 100,
      });
      expect(returned).toBe(false);
      expect(signAsset).not.toHaveBeenCalled();
    } finally {
      releaseMembership({
        organizationId: "7",
        actorUserId: "user-1",
        role: "owner",
      });
      const response = await responsePromise;
      expect(response.status).toBe(200);
    }
    expect(signAsset).toHaveBeenCalled();
  });

  it("keeps membership denial authoritative when the concurrent RPC fails first", async () => {
    const deps = dependencies();
    deps.findActiveMembership = async () => null;
    const read = vi.fn(async () => {
      throw new MockupDatabaseError("project_mockup_workspace", "42501");
    });
    deps.port.loadWorkspace = read;
    const signAsset = vi.fn(async () => "unused");
    const response = await handleMockupWorkspace(
      new Request("https://signflow.test/api/projects/41/mockup"),
      "41",
      {
        ...deps,
        createDisplayAssetUrl: signAsset,
      },
    );
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      code: "PROJECT_ACCESS_DENIED",
    });
    expect(read).toHaveBeenCalledOnce();
    expect(signAsset).not.toHaveBeenCalled();
  });

  it("never returns or signs workspace data for a mismatched membership actor", async () => {
    const deps = dependencies();
    deps.findActiveMembership = async () => ({
      organizationId: "7",
      actorUserId: "different-actor",
      role: "owner",
    });
    deps.port.loadWorkspace = async () => savedImageWorkspace().value;
    const signAsset = vi.fn(async () => "unused");
    const response = await handleMockupWorkspace(
      new Request("https://signflow.test/api/projects/41/mockup"),
      "41",
      {
        ...deps,
        createDisplayAssetUrl: signAsset,
      },
    );
    expect(response.status).toBe(403);
    expect(await response.text()).not.toContain("Main storefront");
    expect(signAsset).not.toHaveBeenCalled();
  });

  it("does no downstream work without a verified actor", async () => {
    const deps = dependencies();
    deps.verifiedActorUserId = async () => null;
    const read = vi.fn(async () => savedImageWorkspace().value);
    const membership = vi.fn(async () => null);
    deps.port.loadWorkspace = read;
    deps.findActiveMembership = membership;
    const response = await handleMockupWorkspace(
      new Request("https://signflow.test/api/projects/41/mockup"),
      "41",
      deps,
    );
    expect(response.status).toBe(401);
    expect(read).not.toHaveBeenCalled();
    expect(membership).not.toHaveBeenCalled();
  });
});

describe("Mockup command boundary", () => {
  it("retires legacy cleanup writes even when credentials exist", async () => {
    const deps = dependencies();
    deps.imageCleanupCapability = () => ({
      available: true,
      code: "AVAILABLE",
    });
    const response = await handleMockupCommand(
      commandRequest("REQUEST_CLEANUP", {
        photoVersionId: "91",
        removeMask: { x: 0.1, y: 0.1, width: 0.3, height: 0.2 },
        keepMask: { outside: true },
      }),
      "41",
      deps,
    );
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
    expect(await response.json()).toMatchObject({
      code: "MOCKUP_BODY_INVALID",
    });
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
      capabilities: { generateMockups: false, imageCleanup: null },
      traceId: "trace-mockup",
    });
  });

  it("signs only saved photo originals and active Cleanup outputs after the authorized workspace read", async () => {
    const deps = dependencies();
    const fixture = savedImageWorkspace();
    const events: string[] = [];
    const signedHashes: string[] = [];
    deps.verifiedActorUserId = async () => {
      events.push("actor-verified");
      return "user-1";
    };
    deps.findActiveMembership = async () => {
      events.push("membership-verified");
      return { organizationId: "7", actorUserId: "user-1", role: "owner" };
    };
    deps.port.loadWorkspace = async () => {
      events.push("workspace-read");
      return fixture.value;
    };
    const depsWithSigning = Object.assign(deps, {
      createDisplayAssetUrl: async (input: {
        organizationId: string;
        assetHash: string;
        expiresIn: number;
        transform: { width: number; quality: number };
      }) => {
        events.push("asset-sign");
        signedHashes.push(input.assetHash);
        expect(input.organizationId).toBe("7");
        expect(input.expiresIn).toBe(600);
        expect(input.transform).toEqual(
          input.transform.width === 128
            ? { width: 128, height: 96, resize: "cover", quality: 70 }
            : { width: 1600, quality: 82 },
        );
        return `https://storage.example/storage/v1/render/image/sign/project-assets/7/${input.assetHash}`;
      },
    });

    const response = await handleMockupWorkspace(
      new Request("https://signflow.test/api/projects/41/mockup"),
      "41",
      depsWithSigning,
    );
    const body = (await response.json()) as { workspace: unknown };
    const workspace = mockupWorkspaceFromApi(body.workspace);

    expect(response.status).toBe(200);
    expect(events.slice(0, 3)).toEqual([
      "actor-verified",
      "membership-verified",
      "workspace-read",
    ]);
    expect(events.slice(3).every((event) => event === "asset-sign")).toBe(true);
    expect(signedHashes.sort()).toEqual(
      [
        fixture.firstPhotoHash,
        fixture.secondPhotoHash,
        fixture.activeCleanupHash,
        fixture.firstPhotoHash,
        fixture.secondPhotoHash,
      ].sort(),
    );
    expect(workspace.signs[0]?.photos.map((photo) => photo.assetUrl)).toEqual([
      `https://storage.example/storage/v1/render/image/sign/project-assets/7/${fixture.firstPhotoHash}`,
      `https://storage.example/storage/v1/render/image/sign/project-assets/7/${fixture.secondPhotoHash}`,
    ]);
    expect(
      workspace.signs[0]?.cleanups.map((cleanup) => cleanup.assetUrl),
    ).toEqual([
      `https://storage.example/storage/v1/render/image/sign/project-assets/7/${fixture.activeCleanupHash}`,
      `/api/projects/41/assets/${fixture.historicalCleanupHash}`,
    ]);
    expect(deps.commands).toEqual([]);
  });

  it("reports allowlisted workspace timing and signed asset count without sensitive values", async () => {
    const deps = dependencies();
    const fixture = savedImageWorkspace();
    const actorId = "actor-secret-987654321012345";
    const organizationId = "987654321012345";
    fixture.value.organizationId = organizationId;
    deps.verifiedActorUserId = async () => actorId;
    deps.findActiveMembership = async (verifiedActorId) => ({
      organizationId,
      actorUserId: verifiedActorId,
      role: "owner",
    });
    deps.port.loadWorkspace = async () => fixture.value;
    const depsWithSigning = Object.assign(deps, {
      createDisplayAssetUrl: async ({
        organizationId: signedOrganizationId,
        assetHash,
      }: {
        organizationId: string;
        assetHash: string;
      }) =>
        `https://storage.example/storage/v1/render/image/sign/project-assets/${signedOrganizationId}/${assetHash}?token=SIGNED-URL-SECRET`,
    });

    const response = await handleMockupWorkspace(
      new Request("https://signflow.test/api/projects/41/mockup"),
      "41",
      depsWithSigning,
    );
    const serverTiming = response.headers.get("server-timing");

    expect(response.status).toBe(200);
    expect(serverTiming).not.toBeNull();
    expect(serverTiming ?? "").toMatch(
      /^identity_membership;dur=\d+(?:\.\d+)?, workspace_read;dur=\d+(?:\.\d+)?, display_url_signing;dur=\d+(?:\.\d+)?, signed_asset_count;desc="3"$/,
    );
    expect(serverTiming).not.toContain(actorId);
    expect(serverTiming).not.toContain(organizationId);
    expect(serverTiming).not.toContain(fixture.firstPhotoHash);
    expect(serverTiming).not.toContain("storage.example");
    expect(serverTiming).not.toContain("SIGNED-URL-SECRET");
  });

  it("keeps the authenticated asset proxy as fallback when a saved image cannot be signed", async () => {
    const deps = dependencies();
    const fixture = savedImageWorkspace();
    deps.port.loadWorkspace = async () => fixture.value;
    const depsWithSigning = Object.assign(deps, {
      createDisplayAssetUrl: async ({ assetHash }: { assetHash: string }) => {
        if (assetHash === fixture.firstPhotoHash)
          throw new Error("Storage signing unavailable");
        return `https://storage.example/storage/v1/render/image/sign/project-assets/7/${assetHash}`;
      },
    });

    const response = await handleMockupWorkspace(
      new Request("https://signflow.test/api/projects/41/mockup"),
      "41",
      depsWithSigning,
    );
    const body = (await response.json()) as { workspace: unknown };
    const workspace = mockupWorkspaceFromApi(body.workspace);

    expect(response.status).toBe(200);
    expect(workspace.signs[0]?.photos[0]?.assetUrl).toBe(
      `/api/projects/41/assets/${fixture.firstPhotoHash}`,
    );
    expect(workspace.signs[0]?.photos[1]?.assetUrl).toBe(
      `https://storage.example/storage/v1/render/image/sign/project-assets/7/${fixture.secondPhotoHash}`,
    );
    expect(deps.commands).toEqual([]);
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
    deps.imageCleanupCapability = () => ({
      available: false,
      code: "AI_CREDENTIAL_MISSING",
    });
    const response = await handleMockupCommand(
      commandRequest("REQUEST_CLEANUP", {
        photoVersionId: "91",
        removeMask: { x: 0.1, y: 0.1, width: 0.3, height: 0.2 },
        keepMask: { outside: true },
      }),
      "41",
      deps,
    );
    expect(response.status).toBe(503);
    expect(deps.commands).toEqual([]);
  });
});

it.each([["owner", true], ["viewer", false], ["unrecognized", false]] as const)(
  "returns the verified %s generation permission for the current workspace",
  async (role, allowed) => {
    const deps = dependencies();
    deps.findActiveMembership = async () => ({
      organizationId: "7", actorUserId: "user-1", role,
    });
    deps.port.loadWorkspace = async () => savedImageWorkspace().value;
    const response = await handleMockupWorkspace(
      new Request("https://signflow.test/api/projects/41/mockup"),
      "41", deps,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      capabilities: { generateMockups: allowed },
    });
  },
);

it("rejects a workspace from a different organization before returning any sign or generation permission", async () => {
  const deps = dependencies();
  deps.port.loadWorkspace = async () => ({
    ...savedImageWorkspace().value,
    organizationId: "8",
  });
  const response = await handleMockupWorkspace(
    new Request("https://signflow.test/api/projects/41/mockup"), "41", deps,
  );
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({ code: "PROJECT_ACCESS_DENIED", traceId: "trace-mockup" });
});
