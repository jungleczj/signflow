import { describe, expect, it } from "vitest";

import { createSupabaseMockupPort } from "./supabase-mockup-port";

describe("Supabase Mockup port", () => {
  it("records a photo with server-owned organization, actor and idempotency fields", async () => {
    const calls: Array<Readonly<Record<string, unknown>>> = [];
    const port = createSupabaseMockupPort({
      async rpc(name, args) {
        calls.push({ name, args });
        return {
          data: [{ artifact_id: 91, replayed: false }],
          error: null,
        };
      },
    });

    await expect(
      port.recordAsset({
        kind: "PHOTO",
        organizationId: "7",
        actorUserId: "user-1",
        projectId: "41",
        signId: "12",
        assetHash: "a".repeat(64),
        objectPath: `7/project-assets/${"a".repeat(64)}`,
        contentType: "image/png",
        widthPixels: 32,
        heightPixels: 18,
        capturedAt: null,
        idempotencyKey: "upload-photo-1",
        commandHash: "b".repeat(64),
        traceId: "trace-1",
      }),
    ).resolves.toEqual({ assetVersionId: "91", replayed: false });

    expect(calls).toEqual([
      {
        name: "apply_mockup_command",
        args: {
          p_project_id: "41",
          p_sign_id: "12",
          p_command: "UPLOAD_PHOTO",
          p_payload: {
            assetHash: "a".repeat(64),
            objectPath: `7/project-assets/${"a".repeat(64)}`,
            contentType: "image/png",
            widthPixels: 32,
            heightPixels: 18,
            capturedAt: null,
          },
          p_idempotency_key: "upload-photo-1",
          p_command_hash: "b".repeat(64),
          p_trace_id: "trace-1",
        },
      },
    ]);
  });

  it("returns the persisted artifact workspace rather than a preview fixture", async () => {
    const projection = {
      projectId: "41",
      signs: [{ id: "12", photos: [], artworks: [], concepts: [] }],
    };
    const port = createSupabaseMockupPort({
      async rpc(name) {
        expect(name).toBe("project_mockup_workspace");
        return { data: projection, error: null };
      },
    });

    await expect(port.loadWorkspace("user-1", "41")).resolves.toEqual(
      projection,
    );
  });

  it("records artwork and its selected photo in one authorized database command", async () => {
    const calls: Array<Readonly<Record<string, unknown>>> = [];
    const port = createSupabaseMockupPort({
      async rpc(name, args) {
        calls.push({ name, args });
        return {
          data: [{ artifact_id: 93, replayed: false }],
          error: null,
        };
      },
    });

    await expect(
      port.recordAsset({
        kind: "ARTWORK",
        organizationId: "7",
        actorUserId: "user-1",
        projectId: "41",
        signId: "12",
        photoVersionId: "72",
        uploadMode: "REPLACE_ASSIGNMENT",
        expectedCurrentGenerationId: "805",
        replaceArtworkVersionId: "92",
        assetHash: "a".repeat(64),
        objectPath: `7/project-assets/${"a".repeat(64)}`,
        contentType: "image/svg+xml",
        widthPixels: null,
        heightPixels: null,
        capturedAt: null,
        idempotencyKey: "upload-artwork-1",
        commandHash: "b".repeat(64),
        traceId: "trace-1",
      }),
    ).resolves.toEqual({ assetVersionId: "93", replayed: false });

    expect(calls).toEqual([
      {
        name: "upload_artwork_to_photo",
        args: {
          p_project_id: "41",
          p_sign_id: "12",
          p_photo_version_id: "72",
          p_payload: {
            assetHash: "a".repeat(64),
            objectPath: `7/project-assets/${"a".repeat(64)}`,
            contentType: "image/svg+xml",
            widthPixels: null,
            heightPixels: null,
            uploadMode: "REPLACE_ASSIGNMENT",
            expectedCurrentGenerationId: "805",
            replaceArtworkVersionId: "92",
          },
          p_idempotency_key: "upload-artwork-1",
          p_command_hash: "b".repeat(64),
          p_trace_id: "trace-1",
        },
      },
    ]);
  });

  it.each(["REPLACE", "APPEND"] as const)(
    "omits the assignment replacement id for %s uploads",
    async (uploadMode) => {
      const calls: Array<Readonly<Record<string, unknown>>> = [];
      const port = createSupabaseMockupPort({
        async rpc(name, args) {
          calls.push({ name, args });
          return {
            data: [{ artifact_id: 97, replayed: false }],
            error: null,
          };
        },
      });

      await port.recordAsset({
        kind: "ARTWORK",
        organizationId: "7",
        actorUserId: "user-1",
        projectId: "41",
        signId: "12",
        photoVersionId: "73",
        uploadMode,
        expectedCurrentGenerationId: null,
        assetHash: "d".repeat(64),
        objectPath: `7/project-assets/${"d".repeat(64)}`,
        contentType: "image/png",
        widthPixels: 240,
        heightPixels: 120,
        capturedAt: null,
        idempotencyKey: `upload-${uploadMode.toLowerCase()}`,
        commandHash: "e".repeat(64),
        traceId: "trace-1",
      });

      const args = calls[0]?.args as {
        p_payload: Record<string, unknown>;
      };
      expect(args.p_payload.uploadMode).toBe(uploadMode);
      expect(args.p_payload).not.toHaveProperty("replaceArtworkVersionId");
    },
  );
});
