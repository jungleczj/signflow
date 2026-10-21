import { expect, it, vi } from "vitest";
import {
  loadSurveyChecklist,
  saveSurveyCheck,
  type ChecklistFetcher,
} from "./survey-checklist-client";

const item = {
  key: "width",
  label: "Width",
  answerType: "CHECK",
  checked: false,
  answered: true,
  version: 2,
  savedAt: "2026-10-03T00:00:00Z",
};
const snapshot = {
  projectId: "41",
  organizationId: "7",
  templateKey: "signage.pm.default",
  templateVersion: 1,
  canEdit: true,
  items: [item],
};
it("uses no-store authenticated GET and validates project", async () => {
  const fetcher = vi.fn<ChecklistFetcher>(async () =>
    Response.json({ snapshot }),
  );
  expect(await loadSurveyChecklist("41", undefined, fetcher)).toEqual(snapshot);
  expect(fetcher.mock.calls[0]?.[1]).toMatchObject({
    cache: "no-store",
    credentials: "same-origin",
  });
  await expect(
    loadSurveyChecklist("42", undefined, fetcher),
  ).rejects.toMatchObject({ code: "SURVEY_CHECKLIST_RESPONSE_INVALID" });
});
it("saves exact intent without regenerating its key", async () => {
  const fetcher = vi.fn<ChecklistFetcher>(async () =>
    Response.json({ result: { projectId: "41", item, replayed: true } }),
  );
  const command = {
    projectId: "41",
    itemKey: "width",
    checked: false,
    expectedVersion: 1,
    idempotencyKey: "same-key",
  };
  await saveSurveyCheck(command, undefined, fetcher);
  await saveSurveyCheck(command, undefined, fetcher);
  for (const call of fetcher.mock.calls) {
    expect(call[1]?.headers).toMatchObject({ "idempotency-key": "same-key" });
    expect(JSON.parse(String(call[1]?.body))).toEqual({
      itemKey: "width",
      checked: false,
      expectedVersion: 1,
    });
  }
});
it.each([
  null,
  { ...snapshot, canEdit: "true" },
  { ...snapshot, items: [{ ...item, checked: "false" }] },
  { ...snapshot, items: [{ ...item, version: -1 }] },
  { ...snapshot, items: [{ ...item, savedAt: "yesterday" }] },
])("rejects malformed success data %j", async (value) => {
  await expect(
    loadSurveyChecklist("41", undefined, async () =>
      Response.json({ snapshot: value }),
    ),
  ).rejects.toMatchObject({ code: "SURVEY_CHECKLIST_RESPONSE_INVALID" });
});
it("preserves error trace but rejects HTML success", async () => {
  await expect(
    loadSurveyChecklist("41", undefined, async () =>
      Response.json(
        { code: "VERSION_CONFLICT", traceId: "trace-1" },
        { status: 409 },
      ),
    ),
  ).rejects.toMatchObject({ status: 409, traceId: "trace-1" });
  await expect(
    loadSurveyChecklist("41", undefined, async () => new Response("html")),
  ).rejects.toMatchObject({ code: "SURVEY_CHECKLIST_RESPONSE_INVALID" });
});
it("preserves server traces when successful responses fail parsing", async () => {
  await expect(
    loadSurveyChecklist("41", undefined, async () =>
      Response.json(
        { snapshot: null },
        { headers: { "x-trace-id": "invalid-read" } },
      ),
    ),
  ).rejects.toMatchObject({ status: 502, traceId: "invalid-read" });
  await expect(
    saveSurveyCheck(
      {
        projectId: "41",
        itemKey: "width",
        checked: true,
        expectedVersion: 0,
        idempotencyKey: "intent",
      },
      undefined,
      async () => Response.json({ result: null, traceId: "invalid-save" }),
    ),
  ).rejects.toMatchObject({ status: 502, traceId: "invalid-save" });
  await expect(
    loadSurveyChecklist(
      "41",
      undefined,
      async () =>
        new Response("html", { headers: { "x-trace-id": "invalid-json" } }),
    ),
  ).rejects.toMatchObject({ status: 502, traceId: "invalid-json" });
});
