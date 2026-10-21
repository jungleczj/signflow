import { describe, it, expect, vi } from "vitest";
import { createSupabaseSurveyChecklistPort } from "./supabase-survey-checklist-port";
const command = {
  projectId: "1",
  itemKey: "photos",
  checked: true,
  expectedVersion: 0,
  idempotencyKey: "intent",
};
describe("survey checklist RPC adapter", () => {
  it("sends only frozen RPC parameters", async () => {
    const item = {
      key: "photos",
      label: "Photos",
      answerType: "CHECK",
      checked: true,
      answered: true,
      version: 1,
      savedAt: "2026-10-03T00:00:00Z",
    };
    const rpc = vi.fn().mockResolvedValue({
      data: { projectId: "1", item, replayed: false },
      error: null,
    });
    await createSupabaseSurveyChecklistPort({ rpc }).save(command, "trace");
    expect(rpc).toHaveBeenCalledWith("save_project_survey_check", {
      p_project_id: "1",
      p_item_key: "photos",
      p_checked: true,
      p_expected_version: 0,
      p_idempotency_key: "intent",
      p_trace_id: "trace",
    });
  });
  it.each([
    ["AUTHENTICATION_REQUIRED", 401],
    ["PROJECT_ACCESS_DENIED", 404],
    ["SURVEY_CHECKLIST_WRITE_FORBIDDEN", 403],
    ["VERSION_CONFLICT", 409],
    ["IDEMPOTENCY_CONFLICT", 409],
    ["secret SQL token", 503],
  ])("maps %s safely", async (message, status) => {
    const port = createSupabaseSurveyChecklistPort({
      rpc: vi
        .fn()
        .mockResolvedValue({ data: null, error: { message, code: "42501" } }),
    });
    await expect(port.save(command, "trace")).rejects.toMatchObject({
      status,
      traceId: "trace",
    });
    try {
      await port.save(command, "trace");
    } catch (error) {
      expect(String(error)).not.toContain("secret SQL token");
    }
  });
  it.each(["read", "save"] as const)(
    "identifies an unavailable %s RPC without exposing PostgREST details",
    async (operation) => {
      const rpc = vi.fn().mockResolvedValue({
        data: null,
        error: {
          code: "PGRST202",
          message:
            "Could not find the api.read_project_survey_checklist function in the schema cache",
          details: "private SQL details",
        },
      });
      const port = createSupabaseSurveyChecklistPort({ rpc });
      const call =
        operation === "read" ? port.read("1") : port.save(command, "trace");
      await expect(call).rejects.toMatchObject({
        code: "SURVEY_CHECKLIST_SCHEMA_UNAVAILABLE",
        status: 503,
        traceId: operation === "read" ? null : "trace",
      });
      await expect(call).rejects.not.toThrow(/schema cache|private SQL/);
    },
  );
  it("rejects malformed and wrong-project snapshots", async () => {
    const rpc = vi
      .fn()
      .mockResolvedValue({ data: { projectId: "2" }, error: null });
    await expect(
      createSupabaseSurveyChecklistPort({ rpc }).read("1"),
    ).rejects.toMatchObject({ status: 502 });
  });
});
