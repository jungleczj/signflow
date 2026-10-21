import { describe, expect, it, vi } from "vitest";

import {
  handleSurveyPhotoRequest,
  type SurveyPhotoHttpDependencies,
} from "./survey-photo-http";

const photo = {
  id: "9",
  originalPhotoVersionId: "5",
  signId: "3",
  stateVersion: 0,
  current: {
    kind: "ORIGINAL",
    contentHash: "b".repeat(64),
    mimeType: "image/jpeg",
    widthPixels: 500,
    heightPixels: 300,
  },
};
const workspace = {
  projectId: "11",
  organizationId: "2",
  signs: [{ id: "3", photos: [photo] }],
};
function deps(): SurveyPhotoHttpDependencies {
  return {
    verifiedActorUserId: vi.fn(async () => "actor"),
    rpc: vi.fn(async (name) => ({
      data:
        name === "read_project_survey_photos"
          ? structuredClone(workspace)
          : name === "read_survey_photo_enhancement_comparison"
            ? null
            : { stateVersion: 1 },
      error: null,
    })),
    loadBytes: vi.fn(async () => new Uint8Array()),
    storeBytes: vi.fn(async () => undefined),
    canProcessPhoto: vi.fn(async () => true),
    traceId: () => "trace",
  };
}

describe("handleSurveyPhotoRequest", () => {
  it("reads only the requested root photo from the authorized projection", async () => {
    const d = deps();
    const response = await handleSurveyPhotoRequest(
      new Request("http://local", { method: "GET" }),
      "11",
      "5",
      d,
    );
    expect(response.status).toBe(200);
    expect(
      (await response.json()).workspace.signs[0].photos[0]
        .enhancementComparison,
    ).toBeNull();
    expect(d.rpc).not.toHaveBeenCalledWith(
      "read_survey_photo_enhancement_comparison",
      expect.anything(),
    );
    expect(d.rpc).toHaveBeenCalledWith("read_project_survey_photos", {
      p_project_id: "11",
    });
  });

  it("adds the authorized immediate enhancement source to the photo detail read", async () => {
    const d = {
      ...deps(),
      rpc: vi.fn(async (name) => ({
        data:
          name === "read_project_survey_photos"
            ? {
                ...structuredClone(workspace),
                signs: [
                  {
                    id: "3",
                    photos: [
                      {
                        ...structuredClone(photo),
                        current: { ...photo.current, kind: "ENHANCE" },
                      },
                    ],
                  },
                ],
              }
            : {
                beforeContentHash: "a".repeat(64),
                afterContentHash: "b".repeat(64),
              },
        error: null,
      })),
    };
    const response = await handleSurveyPhotoRequest(
      new Request("http://local", { method: "GET" }),
      "11",
      "5",
      d,
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.workspace.signs[0].photos[0].enhancementComparison).toEqual({
      beforeContentHash: "a".repeat(64),
      afterContentHash: "b".repeat(64),
    });
    expect(d.rpc).toHaveBeenCalledWith(
      "read_survey_photo_enhancement_comparison",
      {
        p_project_id: "11",
        p_photo_id: "5",
      },
    );
  });

  it("reports a version race if the enhancement changes between the workspace and comparison reads", async () => {
    const d = {
      ...deps(),
      rpc: vi.fn(async (name) => ({
        data:
          name === "read_project_survey_photos"
            ? {
                ...structuredClone(workspace),
                signs: [
                  {
                    id: "3",
                    photos: [
                      {
                        ...structuredClone(photo),
                        current: { ...photo.current, kind: "ENHANCE" },
                      },
                    ],
                  },
                ],
              }
            : {
                beforeContentHash: "a".repeat(64),
                afterContentHash: "c".repeat(64),
              },
        error: null,
      })),
    };
    const response = await handleSurveyPhotoRequest(
      new Request("http://local", { method: "GET" }),
      "11",
      "5",
      d,
    );
    expect(response.status).toBe(409);
    expect((await response.json()).code).toBe("VERSION_CONFLICT");
  });

  it("reports a version race when Restore removes comparison between reads", async () => {
    const d = {
      ...deps(),
      rpc: vi.fn(async (name) => ({
        data:
          name === "read_project_survey_photos"
            ? {
                ...structuredClone(workspace),
                signs: [
                  {
                    id: "3",
                    photos: [
                      {
                        ...structuredClone(photo),
                        current: { ...photo.current, kind: "ENHANCE" },
                      },
                    ],
                  },
                ],
              }
            : null,
        error: null,
      })),
    };
    const response = await handleSurveyPhotoRequest(
      new Request("http://local", { method: "GET" }),
      "11",
      "5",
      d,
    );
    expect(response.status).toBe(409);
    expect((await response.json()).code).toBe("VERSION_CONFLICT");
  });

  it("rejects a comparison when the workspace state changes during the two authorized reads", async () => {
    let workspaceReads = 0;
    const d = {
      ...deps(),
      rpc: vi.fn(async (name) => {
        if (name === "read_survey_photo_enhancement_comparison") {
          return {
            data: {
              beforeContentHash: "a".repeat(64),
              afterContentHash: "b".repeat(64),
            },
            error: null,
          };
        }
        workspaceReads += 1;
        return {
          data: {
            ...structuredClone(workspace),
            signs: [
              {
                id: "3",
                photos: [
                  {
                    ...structuredClone(photo),
                    stateVersion: workspaceReads - 1,
                    current: {
                      ...photo.current,
                      kind: "ENHANCE",
                      processingVersionId: String(16 + workspaceReads),
                    },
                  },
                ],
              },
            ],
          },
          error: null,
        };
      }),
    };

    const response = await handleSurveyPhotoRequest(
      new Request("http://local", { method: "GET" }),
      "11",
      "5",
      d,
    );

    expect(response.status).toBe(409);
    expect((await response.json()).code).toBe("VERSION_CONFLICT");
    expect(workspaceReads).toBe(2);
  });

  it("does not issue a write without an authenticated actor and idempotency key", async () => {
    const d = { ...deps(), verifiedActorUserId: vi.fn(async () => null) };
    const response = await handleSurveyPhotoRequest(
      new Request("http://local", {
        method: "PATCH",
        body: JSON.stringify({ expectedVersion: 0, patch: { note: "x" } }),
      }),
      "11",
      "5",
      d,
    );
    expect(response.status).toBe(401);
    expect(d.rpc).not.toHaveBeenCalled();
  });

  it("writes state with the stable root photo id and server trace", async () => {
    const d = deps();
    const response = await handleSurveyPhotoRequest(
      new Request("http://local", {
        method: "PATCH",
        headers: { "idempotency-key": "once" },
        body: JSON.stringify({
          expectedVersion: 0,
          patch: { facadeDirection: "NE" },
        }),
      }),
      "11",
      "5",
      d,
    );
    expect(response.status).toBe(200);
    expect(d.rpc).toHaveBeenCalledWith("save_survey_photo_state", {
      p_project_id: "11",
      p_photo_id: "5",
      p_expected_version: 0,
      p_patch: { facadeDirection: "NE" },
      p_idempotency_key: "once",
      p_trace_id: "trace",
    });
  });

  it("records a real measured length against the current image dimensions", async () => {
    const d = deps();
    const response = await handleSurveyPhotoRequest(
      new Request("http://local", {
        method: "POST",
        headers: { "idempotency-key": "measure-once" },
        body: JSON.stringify({
          expectedVersion: 0,
          action: "SAVE_MEASUREMENT",
          input: {
            photoVersionId: "9",
            start: { x: 0.1, y: 0.4 },
            end: { x: 0.9, y: 0.4 },
            dimension: "WIDTH",
            length: 254,
            unit: "CM",
            notes: "Facade",
            core: true,
          },
        }),
      }),
      "11",
      "5",
      d,
    );
    expect(response.status).toBe(200);
    expect(d.rpc).toHaveBeenCalledWith(
      "save_survey_photo_measurement",
      expect.objectContaining({
        p_photo_id: "5",
        p_measurement_key: null,
        p_payload: expect.objectContaining({
          imageWidthPixels: 500,
          imageHeightPixels: 300,
          realLengthInches: 100,
          startX: 0.1,
          endX: 0.9,
          coreMeasurement: true,
        }),
      }),
    );
  });

  it("rejects stale current photo ids before saving a measurement", async () => {
    const d = deps();
    const response = await handleSurveyPhotoRequest(
      new Request("http://local", {
        method: "POST",
        headers: { "idempotency-key": "stale" },
        body: JSON.stringify({
          expectedVersion: 0,
          action: "SAVE_MEASUREMENT",
          input: {
            photoVersionId: "5",
            start: { x: 0.1, y: 0.4 },
            end: { x: 0.9, y: 0.4 },
            dimension: "WIDTH",
            length: 100,
            unit: "IN",
            notes: "",
            core: true,
          },
        }),
      }),
      "11",
      "5",
      d,
    );
    expect(response.status).toBe(400);
    expect(d.rpc).not.toHaveBeenCalledWith(
      "save_survey_photo_measurement",
      expect.anything(),
    );
  });

  it("rejects read-only members before downloading or writing a processed photo", async () => {
    const d = { ...deps(), canProcessPhoto: vi.fn(async () => false) };
    const response = await handleSurveyPhotoRequest(
      new Request("http://local", {
        method: "POST",
        headers: { "idempotency-key": "process-once" },
        body: JSON.stringify({
          expectedVersion: 0,
          action: "PROCESS",
          input: { operation: "ENHANCE" },
        }),
      }),
      "11",
      "5",
      d,
    );
    expect(response.status).toBe(403);
    expect(d.loadBytes).not.toHaveBeenCalled();
    expect(d.storeBytes).not.toHaveBeenCalled();
  });

  it("replays Process from the advanced projection without downloading, transforming, or storing bytes again", async () => {
    const advancedWorkspace = structuredClone(workspace);
    advancedWorkspace.signs[0].photos[0].stateVersion = 1;
    advancedWorkspace.signs[0].photos[0].current = {
      ...advancedWorkspace.signs[0].photos[0].current,
      kind: "ENHANCE",
      mimeType: "image/jpeg",
    };
    const d = {
      ...deps(),
      rpc: vi.fn(async (name) => ({
        data:
          name === "read_project_survey_photos"
            ? advancedWorkspace
            : { stateVersion: 1, replayed: true },
        error: null,
      })),
    };
    const response = await handleSurveyPhotoRequest(
      new Request("http://local", {
        method: "POST",
        headers: { "idempotency-key": "process-response-lost" },
        body: JSON.stringify({
          expectedVersion: 0,
          action: "PROCESS",
          input: { operation: "ENHANCE" },
        }),
      }),
      "11",
      "5",
      d,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      result: { stateVersion: 1, replayed: true },
    });
    expect(d.rpc).toHaveBeenCalledWith("apply_survey_photo_processing", {
      p_project_id: "11",
      p_photo_id: "5",
      p_expected_version: 0,
      p_payload: {
        kind: "ENHANCE",
        assetHash: "b".repeat(64),
        objectPath: `2/project-assets/${"b".repeat(64)}`,
        contentType: "image/jpeg",
        widthPixels: 500,
        heightPixels: 300,
        parameters: { kind: "enhance" },
        algorithmVersion: "survey-photo-v1",
      },
      p_idempotency_key: "process-response-lost",
      p_trace_id: "trace",
    });
    expect(d.loadBytes).not.toHaveBeenCalled();
    expect(d.storeBytes).not.toHaveBeenCalled();
  });

  it("returns safe SQLSTATE diagnostics without echoing database details", async () => {
    const d = {
      ...deps(),
      rpc: vi.fn(async () => ({
        data: null,
        error: {
          code: "23505",
          message:
            "duplicate key value violates unique constraint (private data)",
        },
      })),
    };
    const response = await handleSurveyPhotoRequest(
      new Request("http://local", {
        method: "PATCH",
        headers: { "idempotency-key": "diag" },
        body: JSON.stringify({ expectedVersion: 0, patch: { signId: "4" } }),
      }),
      "11",
      "5",
      d,
    );
    expect(response.status).toBe(409);
    const body = await response.json();
    expect(body).toMatchObject({
      code: "SURVEY_PHOTO_DATABASE_CONFLICT",
      databaseCode: "23505",
      traceId: "trace",
    });
    expect(JSON.stringify(body)).not.toContain("private data");
  });

  it("restores the latest enhancement without loading or storing bytes", async () => {
    const d = deps();
    const response = await handleSurveyPhotoRequest(
      new Request("http://local", {
        method: "POST",
        headers: { "idempotency-key": "restore-once" },
        body: JSON.stringify({
          expectedVersion: 0,
          action: "RESTORE_ENHANCEMENT",
          input: {},
        }),
      }),
      "11",
      "5",
      d,
    );
    expect(response.status).toBe(200);
    expect(d.rpc).toHaveBeenCalledWith("restore_survey_photo_enhancement", {
      p_project_id: "11",
      p_photo_id: "5",
      p_expected_version: 0,
      p_idempotency_key: "restore-once",
      p_trace_id: "trace",
    });
    expect(d.loadBytes).not.toHaveBeenCalled();
    expect(d.storeBytes).not.toHaveBeenCalled();
  });

  it("restores the currently applied Square Up/Crop without processing bytes", async () => {
    const d = deps();
    const response = await handleSurveyPhotoRequest(
      new Request("http://local", {
        method: "POST",
        headers: { "idempotency-key": "restore-square-once" },
        body: JSON.stringify({
          expectedVersion: 0,
          action: "RESTORE_SQUARE_UP",
          input: {},
        }),
      }),
      "11",
      "5",
      d,
    );
    expect(response.status).toBe(200);
    expect(d.rpc).toHaveBeenCalledWith("restore_survey_photo_square_up", {
      p_project_id: "11",
      p_photo_id: "5",
      p_expected_version: 0,
      p_idempotency_key: "restore-square-once",
      p_trace_id: "trace",
    });
    expect(d.loadBytes).not.toHaveBeenCalled();
    expect(d.storeBytes).not.toHaveBeenCalled();
  });

  it("rejects Square Up/Crop restore without photo writer membership", async () => {
    const d = { ...deps(), canProcessPhoto: vi.fn(async () => false) };
    const response = await handleSurveyPhotoRequest(
      new Request("http://local", {
        method: "POST",
        headers: { "idempotency-key": "restore-square-denied" },
        body: JSON.stringify({
          expectedVersion: 0,
          action: "RESTORE_SQUARE_UP",
          input: {},
        }),
      }),
      "11",
      "5",
      d,
    );
    expect(response.status).toBe(403);
    expect(d.rpc).not.toHaveBeenCalledWith(
      "restore_survey_photo_square_up",
      expect.anything(),
    );
  });

  it("lets the database replay a Restore whose first response was lost after the workspace advanced", async () => {
    const advancedWorkspace = structuredClone(workspace);
    advancedWorkspace.signs[0].photos[0].stateVersion = 1;
    const d = {
      ...deps(),
      rpc: vi.fn(async (name) => ({
        data:
          name === "read_project_survey_photos"
            ? advancedWorkspace
            : { stateVersion: 1, replayed: true },
        error: null,
      })),
    };
    const response = await handleSurveyPhotoRequest(
      new Request("http://local", {
        method: "POST",
        headers: { "idempotency-key": "restore-response-lost" },
        body: JSON.stringify({
          expectedVersion: 0,
          action: "RESTORE_ENHANCEMENT",
          input: {},
        }),
      }),
      "11",
      "5",
      d,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      result: { stateVersion: 1, replayed: true },
    });
    expect(d.rpc).toHaveBeenCalledWith("restore_survey_photo_enhancement", {
      p_project_id: "11",
      p_photo_id: "5",
      p_expected_version: 0,
      p_idempotency_key: "restore-response-lost",
      p_trace_id: "trace",
    });
    expect(d.loadBytes).not.toHaveBeenCalled();
    expect(d.storeBytes).not.toHaveBeenCalled();
  });

  it("does not restore without a photo writer membership", async () => {
    const d = { ...deps(), canProcessPhoto: vi.fn(async () => false) };
    const response = await handleSurveyPhotoRequest(
      new Request("http://local", {
        method: "POST",
        headers: { "idempotency-key": "restore-denied" },
        body: JSON.stringify({
          expectedVersion: 0,
          action: "RESTORE_ENHANCEMENT",
          input: {},
        }),
      }),
      "11",
      "5",
      d,
    );
    expect(response.status).toBe(403);
    expect(d.rpc).not.toHaveBeenCalledWith(
      "restore_survey_photo_enhancement",
      expect.anything(),
    );
  });
});
