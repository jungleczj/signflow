import { describe, expect, it } from "vitest";

import {
  handleProjectAssetUpload,
  projectAssetObjectPath,
  type ProjectAssetHttpDependencies,
} from "./project-assets";

const PNG_32_BY_18 = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49,
  0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x20, 0x00, 0x00, 0x00, 0x12, 0x08, 0x06,
  0x00, 0x00, 0x00,
]);

function dependencies(): ProjectAssetHttpDependencies & {
  stored: Array<Readonly<Record<string, unknown>>>;
  recorded: Array<Readonly<Record<string, unknown>>>;
} {
  const stored: Array<Readonly<Record<string, unknown>>> = [];
  const recorded: Array<Readonly<Record<string, unknown>>> = [];
  return {
    stored,
    recorded,
    traceId: () => "trace-asset",
    verifiedActorUserId: async () => "user-1",
    findActiveMembership: async () => ({
      organizationId: "7",
      actorUserId: "user-1",
      role: "owner",
    }),
    async storeAsset(input) {
      stored.push(input);
      return "CREATED";
    },
    async recordAsset(input) {
      recorded.push(input);
      return { assetVersionId: "91", replayed: false };
    },
  };
}

function uploadRequest(
  kind: "PHOTO" | "ARTWORK",
  file: File,
  photoVersionId?: string,
): Request {
  const form = new FormData();
  form.set("kind", kind);
  form.set("projectId", "41");
  form.set("signId", "12");
  if (photoVersionId) form.set("photoVersionId", photoVersionId);
  form.set("file", file);
  return new Request("https://signflow.test/api/projects/project-assets", {
    method: "POST",
    headers: { "idempotency-key": `upload-${kind.toLowerCase()}-1` },
    body: form,
  });
}

describe("Project photo and artwork upload", () => {
  it("stores real photo bytes under a PII-free content address and records verified dimensions", async () => {
    const deps = dependencies();
    const response = await handleProjectAssetUpload(
      uploadRequest(
        "PHOTO",
        new File([PNG_32_BY_18], "customer storefront.png", {
          type: "image/png",
        }),
      ),
      deps,
    );
    const body = (await response.json()) as { assetHash: string };

    expect(response.status).toBe(201);
    expect(body.assetHash).toMatch(/^[0-9a-f]{64}$/);
    expect(projectAssetObjectPath("7", body.assetHash)).toBe(
      `7/project-assets/${body.assetHash}`,
    );
    expect(deps.stored).toEqual([
      {
        organizationId: "7",
        objectPath: `7/project-assets/${body.assetHash}`,
        contentType: "image/png",
        bytes: PNG_32_BY_18,
      },
    ]);
    expect(deps.recorded).toEqual([
      expect.objectContaining({
        kind: "PHOTO",
        organizationId: "7",
        actorUserId: "user-1",
        projectId: "41",
        signId: "12",
        assetHash: body.assetHash,
        widthPixels: 32,
        heightPixels: 18,
        idempotencyKey: "upload-photo-1",
        traceId: "trace-asset",
      }),
    ]);
  });

  it("accepts SVG only as artwork and never invents raster dimensions", async () => {
    const deps = dependencies();
    const response = await handleProjectAssetUpload(
      uploadRequest(
        "ARTWORK",
        new File(['<svg viewBox="0 0 20 10"></svg>'], "logo.svg", {
          type: "image/svg+xml",
        }),
        "72",
      ),
      deps,
    );

    expect(response.status).toBe(201);
    expect(deps.recorded[0]).toMatchObject({
      kind: "ARTWORK",
      photoVersionId: "72",
      widthPixels: null,
      heightPixels: null,
    });
  });

  it("requires the selected photo when uploading artwork", async () => {
    const deps = dependencies();
    const response = await handleProjectAssetUpload(
      uploadRequest(
        "ARTWORK",
        new File(['<svg viewBox="0 0 20 10"></svg>'], "logo.svg", {
          type: "image/svg+xml",
        }),
      ),
      deps,
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: "PROJECT_ASSET_PHOTO_REQUIRED",
    });
    expect(deps.stored).toEqual([]);
    expect(deps.recorded).toEqual([]);
  });

  it("rejects an SVG masquerading as a site photo before Storage", async () => {
    const deps = dependencies();
    const response = await handleProjectAssetUpload(
      uploadRequest(
        "PHOTO",
        new File(["<svg></svg>"], "storefront.svg", {
          type: "image/svg+xml",
        }),
      ),
      deps,
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: "PROJECT_ASSET_TYPE_UNSUPPORTED",
    });
    expect(deps.stored).toEqual([]);
    expect(deps.recorded).toEqual([]);
  });

  it("requires an active session and an idempotency key", async () => {
    const deps = dependencies();
    deps.verifiedActorUserId = async () => null;
    const response = await handleProjectAssetUpload(
      uploadRequest(
        "PHOTO",
        new File([PNG_32_BY_18], "storefront.png", { type: "image/png" }),
      ),
      deps,
    );

    expect(response.status).toBe(401);
    expect(deps.stored).toEqual([]);
  });

  it("reports a missing private bucket instead of a generic false success", async () => {
    const deps = dependencies();
    deps.storeAsset = async () => {
      throw { statusCode: "404", message: "Bucket not found" };
    };

    const response = await handleProjectAssetUpload(
      uploadRequest(
        "PHOTO",
        new File([PNG_32_BY_18], "storefront.png", { type: "image/png" }),
      ),
      deps,
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      code: "PROJECT_ASSET_BUCKET_MISSING",
      traceId: "trace-asset",
    });
    expect(deps.recorded).toEqual([]);
  });

  it("returns a safe database code when immutable asset recording fails", async () => {
    const deps = dependencies();
    deps.recordAsset = async () => {
      throw { code: "MOCKUP_DATABASE_ERROR", databaseCode: "42703" };
    };

    const response = await handleProjectAssetUpload(
      uploadRequest(
        "PHOTO",
        new File([PNG_32_BY_18], "storefront.png", { type: "image/png" }),
      ),
      deps,
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      code: "PROJECT_ASSET_RECORD_FAILED",
      databaseCode: "42703",
      traceId: "trace-asset",
    });
  });
});
