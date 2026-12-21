import { describe, expect, it, vi } from "vitest";

import {
  handleProjectMapAssetRead,
  handleProjectMapAssetUpload,
  PROJECT_MAP_ASSET_MAX_BYTES,
  projectMapAssetObjectPath,
  type ProjectMapAssetHttpDependencies,
} from "./project-map-assets";

const HASH = "b".repeat(64);

function dependencies(): ProjectMapAssetHttpDependencies & {
  stored: Array<Readonly<Record<string, unknown>>>;
} {
  const stored: Array<Readonly<Record<string, unknown>>> = [];
  return {
    stored,
    traceId: () => "trace-map-asset",
    verifiedActorUserId: async () => "user-a",
    findActiveMembership: async () => ({
      organizationId: "7",
      actorUserId: "user-a",
      role: "owner",
    }),
    async storeMapAsset(input) {
      stored.push(input);
      return "CREATED";
    },
    async loadProjectWorkspace() {
      return {
        project: { id: "41", organization_id: "7" },
        sites: [],
        contacts: [],
        surveyors: [],
        maps: [
          {
            id: "4",
            organization_id: "7",
            map_type: "FLOOR_PLAN",
            asset_hash: HASH,
          },
        ],
        signs: [],
        opportunity_links: [],
        stage_events: [],
      };
    },
    createSignedMapAssetUrl: async () =>
      "https://storage.example.test/signed/project-map",
  };
}

function uploadRequest(file: File): Request {
  const form = new FormData();
  form.set("file", file);
  return new Request("https://signflow.test/api/projects/map-assets", {
    method: "POST",
    body: form,
  });
}

describe("Project map asset upload boundary", () => {
  it("derives a PII-free organization-scoped object path", () => {
    expect(projectMapAssetObjectPath("7", HASH)).toBe(`7/project-maps/${HASH}`);
  });

  it("hashes and stores a real supported image under its content address", async () => {
    const deps = dependencies();
    const bytes = new TextEncoder().encode("real floor plan image bytes");
    const response = await handleProjectMapAssetUpload(
      uploadRequest(
        new File([bytes], "client lobby.png", { type: "image/png" }),
      ),
      deps,
    );
    const expectedHash = await crypto.subtle.digest("SHA-256", bytes);
    const expectedHex = Array.from(new Uint8Array(expectedHash), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      assetHash: expectedHex,
      replayed: false,
      traceId: "trace-map-asset",
    });
    expect(deps.stored).toEqual([
      {
        organizationId: "7",
        objectPath: `7/project-maps/${expectedHex}`,
        contentType: "image/png",
        bytes,
      },
    ]);
  });

  it.each([
    [
      new File(["svg"], "plan.svg", { type: "image/svg+xml" }),
      "MAP_ASSET_TYPE_UNSUPPORTED",
    ],
    [
      new File([new Uint8Array(PROJECT_MAP_ASSET_MAX_BYTES + 1)], "huge.png", {
        type: "image/png",
      }),
      "MAP_ASSET_TOO_LARGE",
    ],
  ])("rejects unsafe files before Storage", async (file, code) => {
    const deps = dependencies();
    const response = await handleProjectMapAssetUpload(
      uploadRequest(file),
      deps,
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code });
    expect(deps.stored).toEqual([]);
  });

  it("requires an authenticated active organization membership", async () => {
    const deps = dependencies();
    deps.verifiedActorUserId = async () => null;

    const response = await handleProjectMapAssetUpload(
      uploadRequest(new File(["image"], "plan.png", { type: "image/png" })),
      deps,
    );

    expect(response.status).toBe(401);
    expect(deps.stored).toEqual([]);
  });

  it("reports an existing content-addressed object as an idempotent replay", async () => {
    const deps = dependencies();
    deps.storeMapAsset = vi.fn(async (): Promise<"REPLAYED"> => "REPLAYED");

    const response = await handleProjectMapAssetUpload(
      uploadRequest(
        new File(["same bytes"], "plan.webp", { type: "image/webp" }),
      ),
      deps,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ replayed: true });
  });
});

describe("Project map asset read boundary", () => {
  it("redirects only a tenant-scoped Project map to a short-lived signed URL", async () => {
    const deps = dependencies();
    const response = await handleProjectMapAssetRead(
      new Request("https://signflow.test/api/projects/41/maps/4/asset"),
      "41",
      "4",
      deps,
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://storage.example.test/signed/project-map",
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("fails closed when the requested map does not belong to the Project", async () => {
    const deps = dependencies();
    const signer = vi.fn(deps.createSignedMapAssetUrl);
    deps.createSignedMapAssetUrl = signer;

    const response = await handleProjectMapAssetRead(
      new Request("https://signflow.test/api/projects/41/maps/999/asset"),
      "41",
      "999",
      deps,
    );

    expect(response.status).toBe(404);
    expect(signer).not.toHaveBeenCalled();
  });
});
