import { describe, expect, it, vi } from "vitest";
import {
  getSurveyChecklist,
  patchSurveyChecklist,
} from "./survey-checklist-http";
import { SurveyChecklistError } from "./survey-checklist-client";
import { createSupabaseSurveyChecklistPort } from "./supabase-survey-checklist-port";

const snapshot = {
  projectId: "41",
  organizationId: "7",
  templateKey: "signage.pm.default",
  templateVersion: 1,
  canEdit: true,
  items: [
    {
      key: "width",
      label: "Width",
      answerType: "CHECK" as const,
      checked: false,
      answered: false,
      version: 0,
      savedAt: null,
    },
  ],
};
const dependencies = () => ({
  verifiedActorUserId: vi.fn(async () => "actor"),
  traceId: () => "test-trace",
  port: {
    read: vi.fn(async () => snapshot),
    save: vi.fn(async () => ({
      projectId: "41",
      item: {
        ...snapshot.items[0]!,
        checked: true,
        answered: true,
        version: 1,
        savedAt: "2026-10-03T00:00:00Z",
      },
      replayed: false,
    })),
  },
});
function request(body: unknown, key = "intent-1") {
  return new Request("http://local/api/projects/41/survey-checklist", {
    method: "PATCH",
    headers: { "content-type": "application/json", "idempotency-key": key },
    body: JSON.stringify(body),
  });
}
describe("survey checklist HTTP boundary", () => {
  it("reads without writing and marks result no-store", async () => {
    const deps = dependencies();
    const result = await getSurveyChecklist(
      new Request("http://local"),
      "41",
      deps,
    );
    expect(result.status).toBe(200);
    expect(result.headers.get("cache-control")).toBe("no-store");
    expect(await result.json()).toEqual({ snapshot, traceId: "test-trace" });
    expect(deps.port.save).not.toHaveBeenCalled();
  });
  it("rejects unauthenticated reads before port access", async () => {
    const deps = { ...dependencies(), verifiedActorUserId: async () => null };
    expect(
      (await getSurveyChecklist(new Request("http://local"), "41", deps))
        .status,
    ).toBe(401);
    expect(deps.port.read).not.toHaveBeenCalled();
  });
  it("rejects unauthenticated saves before reading the request or reaching the port", async () => {
    const deps = { ...dependencies(), verifiedActorUserId: async () => null };
    const response = await patchSurveyChecklist(
      request({ itemKey: "width", checked: true, expectedVersion: 0 }),
      "41",
      deps,
    );
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-trace-id")).toBe("test-trace");
    expect(deps.port.save).not.toHaveBeenCalled();
  });
  it.each([
    { itemKey: "width", checked: "true", expectedVersion: 0 },
    { itemKey: "width", checked: true, expectedVersion: -1 },
    { itemKey: "other", checked: true, expectedVersion: 0 },
    {
      itemKey: "width",
      checked: true,
      expectedVersion: 0,
      organizationId: "2",
    },
  ])("rejects invalid command without invoking save %j", async (body) => {
    const deps = dependencies();
    expect((await patchSurveyChecklist(request(body), "41", deps)).status).toBe(
      400,
    );
    expect(deps.port.save).not.toHaveBeenCalled();
  });
  it("sends explicit boolean, response version and original intent key", async () => {
    const deps = dependencies();
    const result = await patchSurveyChecklist(
      request({ itemKey: "width", checked: false, expectedVersion: 2 }),
      "41",
      deps,
    );
    expect(result.status).toBe(200);
    expect(deps.port.save).toHaveBeenCalledWith(
      {
        projectId: "41",
        itemKey: "width",
        checked: false,
        expectedVersion: 2,
        idempotencyKey: "intent-1",
      },
      "test-trace",
    );
    expect(result.headers.get("cache-control")).toBe("no-store");
  });
  it.each([403, 404, 409, 503])(
    "preserves safe server failure %i and trace",
    async (status) => {
      const deps = dependencies();
      deps.port.save.mockRejectedValue(
        new SurveyChecklistError("CHECK_FAILED", null, status),
      );
      const response = await patchSurveyChecklist(
        request({ itemKey: "width", checked: true, expectedVersion: 0 }),
        "41",
        deps,
      );
      expect(response.status).toBe(status);
      expect(await response.json()).toEqual({
        code: "CHECK_FAILED",
        traceId: "test-trace",
      });
    },
  );
  it("does not leak unexpected errors", async () => {
    const deps = dependencies();
    deps.port.read.mockRejectedValue(new Error("private connection details"));
    const response = await getSurveyChecklist(
      new Request("http://local"),
      "41",
      deps,
    );
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("private connection details");
  });
  it("returns a diagnosable no-store response when the checklist RPC is missing", async () => {
    const deps = {
      ...dependencies(),
      port: createSupabaseSurveyChecklistPort({
        rpc: vi.fn().mockResolvedValue({
          data: null,
          error: {
            code: "PGRST202",
            message:
              "Could not find api.read_project_survey_checklist in schema cache",
          },
        }),
      }),
    };
    const response = await getSurveyChecklist(
      new Request("http://local"),
      "41",
      deps,
    );
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-trace-id")).toBe("test-trace");
    expect(await response.json()).toEqual({
      code: "SURVEY_CHECKLIST_SCHEMA_UNAVAILABLE",
      traceId: "test-trace",
    });
  });
});
