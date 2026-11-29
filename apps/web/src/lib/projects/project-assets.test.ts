import { describe, expect, it, vi } from "vitest";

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
  mode?: string,
  expectedCurrentGenerationId?: string | null,
  replaceArtworkVersionId?: string,
): Request {
  const form = new FormData();
  form.set("kind", kind);
  form.set("projectId", "41");
  form.set("signId", "12");
  if (photoVersionId) form.set("photoVersionId", photoVersionId);
  if (mode) form.set("mode", mode);
  if (expectedCurrentGenerationId !== undefined) {
    form.set("expectedCurrentGenerationId", expectedCurrentGenerationId ?? "");
  }
  if (replaceArtworkVersionId) {
    form.set("replaceArtworkVersionId", replaceArtworkVersionId);
  }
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
    const body = (await response.json()) as {
      assetHash: string;
      assignmentId?: string;
    };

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

  it("accepts SVG without intrinsic geometry without inventing dimensions", async () => {
    const deps = dependencies();
    const response = await handleProjectAssetUpload(
      uploadRequest(
        "ARTWORK",
        new File(["<svg></svg>"], "logo.svg", {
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
      uploadMode: "REPLACE",
      widthPixels: null,
      heightPixels: null,
    });
  });

  it("records validated SVG viewBox dimensions for the artwork aspect ratio", async () => {
    const deps = dependencies();
    const response = await handleProjectAssetUpload(
      uploadRequest(
        "ARTWORK",
        new File(
          [
            '<svg width="195.000000" height="41.359375" viewBox="0 0 195 41.3594" xmlns="http://www.w3.org/2000/svg"><path d="M0 0h195v41H0z" fill="#4D6BFE"/></svg>',
          ],
          "logo.svg",
          { type: "image/svg+xml" },
        ),
        "72",
      ),
      deps,
    );

    expect(response.status).toBe(201);
    expect(deps.recorded[0]).toMatchObject({
      kind: "ARTWORK",
      photoVersionId: "72",
      widthPixels: 195,
      heightPixels: 41,
    });
  });

  it("accepts a standard XML declaration on an SVG while preserving the source bytes", async () => {
    const deps = dependencies();
    const svg = '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40"><path d="M0 0h120v40H0z"/></svg>';
    const response = await handleProjectAssetUpload(
      uploadRequest("ARTWORK", new File([svg], "logo.svg", {
        type: "image/svg+xml",
      }), "72"),
      deps,
    );

    expect(response.status).toBe(201);
    expect(deps.recorded[0]).toMatchObject({
      kind: "ARTWORK",
      widthPixels: 120,
      heightPixels: 40,
    });
  });

  it("uses the SVG viewBox when intrinsic width and height are omitted", async () => {
    const deps = dependencies();
    const response = await handleProjectAssetUpload(
      uploadRequest(
        "ARTWORK",
        new File(['<svg viewBox="0 0 200 80"></svg>'], "logo.svg", {
          type: "image/svg+xml",
        }),
        "72",
      ),
      deps,
    );

    expect(response.status).toBe(201);
    expect(deps.recorded[0]).toMatchObject({
      widthPixels: 200,
      heightPixels: 80,
    });
  });

  it("freezes replace and append modes for only the selected photo in the command hash", async () => {
    const asset = new File(["<svg></svg>"], "logo.svg", {
      type: "image/svg+xml",
    });
    const replace = dependencies();
    const append = dependencies();
    expect(
      (
        await handleProjectAssetUpload(
          uploadRequest("ARTWORK", asset, "72", "replace"),
          replace,
        )
      ).status,
    ).toBe(201);
    expect(
      (
        await handleProjectAssetUpload(
          uploadRequest("ARTWORK", asset, "72", "append"),
          append,
        )
      ).status,
    ).toBe(201);
    expect(replace.recorded[0]).toMatchObject({
      photoVersionId: "72",
      uploadMode: "REPLACE",
    });
    expect(append.recorded[0]).toMatchObject({
      photoVersionId: "72",
      uploadMode: "APPEND",
    });
    expect(replace.recorded[0]?.commandHash).not.toBe(
      append.recorded[0]?.commandHash,
    );
  });

  it("appends PNG artwork with a frozen current-generation guard", async () => {
    const deps = dependencies();
    const response = await handleProjectAssetUpload(
      uploadRequest(
        "ARTWORK",
        new File([PNG_32_BY_18], "additional-logo.png", { type: "image/png" }),
        "72",
        "keep-current-append",
        "805",
      ),
      deps,
    );
    expect(response.status).toBe(201);
    expect(deps.recorded[0]).toMatchObject({
      organizationId: "7",
      actorUserId: "user-1",
      projectId: "41",
      signId: "12",
      photoVersionId: "72",
      uploadMode: "KEEP_CURRENT_APPEND",
      expectedCurrentGenerationId: "805",
      contentType: "image/png",
    });
  });

  it("replaces only the requested artwork assignment and carries the expected generation", async () => {
    const deps = dependencies();
    const response = await handleProjectAssetUpload(
      uploadRequest(
        "ARTWORK",
        new File(["<svg></svg>"], "cropped.svg", { type: "image/svg+xml" }),
        "72",
        "replace-assignment",
        "805",
        "93",
      ),
      deps,
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      assetVersionId: "91",
      assignmentId: "7:41:12:72:91",
    });
    expect(deps.recorded[0]).toMatchObject({
      uploadMode: "REPLACE_ASSIGNMENT",
      expectedCurrentGenerationId: "805",
      replaceArtworkVersionId: "93",
    });
  });

  it("represents the confirmed absence of a current generation as null", async () => {
    const deps = dependencies();
    const response = await handleProjectAssetUpload(
      uploadRequest(
        "ARTWORK",
        new File(["<svg></svg>"], "logo.svg", { type: "image/svg+xml" }),
        "72",
        "replace",
        null,
      ),
      deps,
    );

    expect(response.status).toBe(201);
    expect(deps.recorded[0]).toMatchObject({
      expectedCurrentGenerationId: null,
    });
    expect(deps.recorded[0]).not.toHaveProperty("replaceArtworkVersionId");
  });

  it("requires the target assignment for replace-assignment before storage", async () => {
    const deps = dependencies();
    const response = await handleProjectAssetUpload(
      uploadRequest(
        "ARTWORK",
        new File(["<svg></svg>"], "cropped.svg", { type: "image/svg+xml" }),
        "72",
        "replace-assignment",
        "805",
      ),
      deps,
    );

    expect(response.status).toBe(400);
    expect(deps.stored).toEqual([]);
    expect(deps.recorded).toEqual([]);
  });

  it("rejects malformed expected-generation identifiers before storage", async () => {
    const deps = dependencies();
    const response = await handleProjectAssetUpload(
      uploadRequest(
        "ARTWORK",
        new File(["<svg></svg>"], "logo.svg", { type: "image/svg+xml" }),
        "72",
        "replace",
        "0",
      ),
      deps,
    );

    expect(response.status).toBe(400);
    expect(deps.stored).toEqual([]);
  });

  it("rejects an unsupported artwork mode before storage", async () => {
    const deps = dependencies();
    const response = await handleProjectAssetUpload(
      uploadRequest(
        "ARTWORK",
        new File(["<svg></svg>"], "logo.svg", { type: "image/svg+xml" }),
        "72",
        "replace-all",
      ),
      deps,
    );
    expect(response.status).toBe(400);
    expect(deps.stored).toEqual([]);
    expect(deps.recorded).toEqual([]);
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

  it("logs a safe trace for a photo-scoped artwork registration failure", async () => {
    const deps = dependencies();
    deps.recordAsset = async () => {
      throw {
        code: "MOCKUP_DATABASE_ERROR",
        databaseCode: "PGRST202",
        message: "logo name and storage path must not be logged",
      };
    };
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const response = await handleProjectAssetUpload(
      uploadRequest(
        "ARTWORK",
        new File(["<svg />"], "private-store-logo.svg", {
          type: "image/svg+xml",
        }),
        "72",
      ),
      deps,
    );

    expect(response.status).toBe(500);
    expect(warn).toHaveBeenCalledWith("project.asset.record_failed", {
      traceId: "trace-asset",
      kind: "ARTWORK",
      operation: "upload_artwork_to_photo",
      storageResult: "CREATED",
      databaseCode: "PGRST202",
    });
    expect(JSON.stringify(warn.mock.calls)).not.toContain("private-store-logo");
    warn.mockRestore();
  });

  it("returns a conflict response when artwork state changed during replacement", async () => {
    const deps = dependencies();
    deps.recordAsset = async () => {
      throw {
        code: "MOCKUP_DATABASE_ERROR",
        databaseCode: "40001",
        message: "MOCKUP_ARTWORK_ASSIGNMENT_STALE",
      };
    };
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const response = await handleProjectAssetUpload(
      uploadRequest(
        "ARTWORK",
        new File(["<svg />"], "private-store-logo.svg", {
          type: "image/svg+xml",
        }),
        "72",
      ),
      deps,
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      code: "PROJECT_ASSET_CONFLICT",
      databaseCode: "40001",
    });
    vi.restoreAllMocks();
  });
});

it("accepts frozen text paths mixed with only validated inline PNG images", async () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="18"><path d="M0 0H10V10Z"/><image width="32" height="18" href="data:image/png;base64,${Buffer.from(PNG_32_BY_18).toString("base64")}"/></svg>`;
  const d = dependencies();
  const r = await handleProjectAssetUpload(
    uploadRequest(
      "ARTWORK",
      new File([svg], "composition.svg", { type: "image/svg+xml" }),
      "19",
      "append",
    ),
    d,
  );
  expect(r.status).toBe(201);
});

it("retains local SVG gradient and symbol references without permitting external resources", async () => {
  const deps = dependencies();
  const response = await handleProjectAssetUpload(
    uploadRequest(
      "ARTWORK",
      new File(
        [
          '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><defs><linearGradient id="paint"><stop stop-color="#123456"/></linearGradient><path id="shape" d="M0 0H40V20Z"/></defs><use href="#shape" fill="url(#paint)"/></svg>',
        ],
        "local.svg",
        { type: "image/svg+xml" },
      ),
      "72",
    ),
    deps,
  );
  expect(response.status).toBe(201);
});
it.each([
  "data:image/svg+xml;base64,PHN2Zy8+",
  "data:image/png;base64,YmFk",
  "https://example.test/a.png",
  "file:///secret",
])("rejects unsafe composition image %s", async (href) => {
  const d = dependencies();
  const r = await handleProjectAssetUpload(
    uploadRequest(
      "ARTWORK",
      new File([`<svg><image href="${href}"/></svg>`], "bad.svg", {
        type: "image/svg+xml",
      }),
      "19",
      "append",
    ),
    d,
  );
  expect(r.status).toBe(400);
  expect(d.stored).toEqual([]);
});
