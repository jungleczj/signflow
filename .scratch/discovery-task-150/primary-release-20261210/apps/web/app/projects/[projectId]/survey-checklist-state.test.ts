import { describe, it, expect, vi } from "vitest";
import { createSurveyChecklistController } from "./survey-checklist-state";
import {
  SurveyChecklistError,
  type ChecklistSaveResult,
} from "../../../src/lib/projects/survey-checklist-client";
const item = {
  key: "photos",
  label: "Photos",
  answerType: "CHECK" as const,
  checked: false,
  answered: false,
  version: 0,
  savedAt: null,
};
const snapshot = (projectId = "1") => ({
  projectId,
  organizationId: "1",
  templateKey: "pm",
  templateVersion: 1,
  canEdit: true,
  items: [item],
});
describe("survey checklist controller", () => {
  it.each([401, 403, 404])(
    "disables edits when a reload rejects access with %s",
    async (status) => {
      const load = vi
        .fn()
        .mockResolvedValueOnce(snapshot())
        .mockRejectedValueOnce(
          new SurveyChecklistError("DENIED", null, status),
        );
      const save = vi.fn();
      const controller = createSurveyChecklistController({ load, save });
      await controller.load("1");
      await controller.load("1");
      expect(controller.getState().snapshot?.canEdit).toBe(false);
      await controller.change("photos", true);
      expect(save).not.toHaveBeenCalled();
    },
  );
  it("ignores a read started before write access was denied", async () => {
    let finish!: (value: ReturnType<typeof snapshot>) => void;
    const load = vi
      .fn()
      .mockResolvedValueOnce(snapshot())
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
    const controller = createSurveyChecklistController({
      load,
      save: async () => {
        throw new SurveyChecklistError("DENIED", null, 403);
      },
    });
    await controller.load("1");
    const staleRead = controller.load("1");
    await controller.change("photos", true);
    finish(snapshot());
    await staleRead;
    expect(controller.getState().snapshot?.canEdit).toBe(false);
    expect(controller.getState().loading).toBe(false);
    expect(controller.getState().error?.status).toBe(403);
  });
  it.each([400, 401, 403, 404, 422])(
    "releases a definitively rejected intent (%s) so a fresh authorized read permits a new edit",
    async (status) => {
      const save = vi
        .fn()
        .mockRejectedValueOnce(
          new SurveyChecklistError("REJECTED", null, status),
        )
        .mockImplementation(async (command) => ({
          projectId: command.projectId,
          item: {
            ...item,
            checked: true,
            answered: true,
            version: 1,
            savedAt: "2026-10-03T00:00:00Z",
          },
          replayed: false,
        }));
      const createKey = vi
        .fn()
        .mockReturnValueOnce("first")
        .mockReturnValueOnce("second");
      const controller = createSurveyChecklistController({
        load: async () => snapshot(),
        save,
        createKey,
      });
      await controller.load("1");
      await controller.change("photos", true);
      expect(controller.getState().pending).toEqual({});
      await controller.retry("photos");
      expect(save).toHaveBeenCalledTimes(1);
      await controller.load("1");
      await controller.change("photos", true);
      expect(controller.getState().snapshot?.items[0].checked).toBe(true);
      expect(save.mock.calls[1]?.[0].idempotencyKey).toBe("second");
    },
  );
  it("does not retry an uncertain intent while current access is denied", async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce(snapshot())
      .mockRejectedValueOnce(new SurveyChecklistError("DENIED", null, 401))
      .mockResolvedValueOnce(snapshot());
    const save = vi
      .fn()
      .mockRejectedValue(new SurveyChecklistError("NETWORK", null, 0));
    const controller = createSurveyChecklistController({
      load,
      save,
      createKey: () => "uncertain",
    });
    await controller.load("1");
    await controller.change("photos", true);
    await controller.load("1");
    await controller.retry("photos");
    expect(save).toHaveBeenCalledTimes(1);
    await controller.load("1");
    await controller.retry("photos");
    expect(save.mock.calls[1]?.[0]).toEqual(save.mock.calls[0]?.[0]);
  });
  it("keeps confirmed values and retries the exact command", async () => {
    const save = vi
      .fn()
      .mockRejectedValueOnce(new SurveyChecklistError("NETWORK", null, 0))
      .mockImplementation(async (command) => ({
        projectId: command.projectId,
        item: {
          ...item,
          checked: true,
          answered: true,
          version: 1,
          savedAt: "2026-10-03T00:00:00Z",
        },
        replayed: true,
      }));
    const key = vi.fn().mockReturnValue("intent");
    const controller = createSurveyChecklistController({
      load: async () => snapshot(),
      save,
      createKey: key,
    });
    await controller.load("1");
    await controller.change("photos", true);
    expect(controller.getState().snapshot?.items[0].checked).toBe(false);
    await controller.retry("photos");
    expect(save.mock.calls[1][0]).toEqual(save.mock.calls[0][0]);
    expect(key).toHaveBeenCalledTimes(1);
    expect(controller.getState().snapshot?.items[0].checked).toBe(true);
  });
  it.each([401, 403])("does not retry %s", async (status) => {
    const save = vi
      .fn()
      .mockRejectedValue(new SurveyChecklistError("DENIED", null, status));
    const controller = createSurveyChecklistController({
      load: async () => snapshot(),
      save,
    });
    await controller.load("1");
    await controller.change("photos", true);
    await controller.retry("photos");
    expect(save).toHaveBeenCalledTimes(1);
  });
  it("reloads on conflict and clears old intent", async () => {
    const load = vi.fn().mockResolvedValue(snapshot());
    const controller = createSurveyChecklistController({
      load,
      save: async () => {
        throw new SurveyChecklistError("VERSION_CONFLICT", null, 409);
      },
    });
    await controller.load("1");
    await controller.change("photos", true);
    expect(load).toHaveBeenCalledTimes(2);
    expect(controller.getState().pending).toEqual({});
    expect(controller.getState().conflict).toBe(true);
  });
  it("discards late responses after project switch, even if abort ignored", async () => {
    let finish!: (value: ChecklistSaveResult) => void;
    const save = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const controller = createSurveyChecklistController({
      load: async (id) => snapshot(id),
      save,
    });
    await controller.load("1");
    const pending = controller.change("photos", true);
    await controller.load("2");
    finish({
      projectId: "1",
      item: {
        ...item,
        checked: true,
        answered: true,
        version: 1,
        savedAt: "2026-10-03T00:00:00Z",
      },
      replayed: false,
    });
    await pending;
    expect(controller.getState().snapshot).toEqual(snapshot("2"));
    expect(controller.getState().pending).toEqual({});
  });
  it("same-project reload preserves uncertain intent", async () => {
    const save = vi
      .fn()
      .mockRejectedValue(new SurveyChecklistError("NETWORK", null, 0));
    const controller = createSurveyChecklistController({
      load: async () => snapshot(),
      save,
      createKey: () => "first",
    });
    await controller.load("1");
    await controller.change("photos", true);
    await controller.load("1");
    await controller.change("photos", false);
    expect(save).toHaveBeenCalledTimes(1);
    expect(controller.getState().pending.photos.command.idempotencyKey).toBe(
      "first",
    );
  });
  it("stale reload cannot overwrite confirmed save", async () => {
    let finish!: (value: ReturnType<typeof snapshot>) => void;
    const load = vi
      .fn()
      .mockResolvedValueOnce(snapshot())
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
    const controller = createSurveyChecklistController({
      load,
      save: async (command) => ({
        projectId: command.projectId,
        item: {
          ...item,
          checked: true,
          answered: true,
          version: 1,
          savedAt: "2026-10-03T00:00:00Z",
        },
        replayed: false,
      }),
    });
    await controller.load("1");
    const reload = controller.load("1");
    await controller.change("photos", true);
    finish(snapshot());
    await reload;
    expect(controller.getState().snapshot?.items[0].version).toBe(1);
  });
  it("disables pending items and creates a new key for a later intent", async () => {
    let finish!: (value: ChecklistSaveResult) => void;
    const save = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      )
      .mockRejectedValue(new SurveyChecklistError("NETWORK", null, 0));
    const createKey = vi
      .fn()
      .mockReturnValueOnce("first")
      .mockReturnValueOnce("second");
    const controller = createSurveyChecklistController({
      load: async () => snapshot(),
      save,
      createKey,
    });
    await controller.load("1");
    const saving = controller.change("photos", true);
    await controller.change("photos", false);
    expect(save).toHaveBeenCalledTimes(1);
    finish({
      projectId: "1",
      item: {
        ...item,
        checked: true,
        answered: true,
        version: 1,
        savedAt: "2026-10-03T00:00:00Z",
      },
      replayed: false,
    });
    await saving;
    await controller.change("photos", false);
    expect(save.mock.calls[1][0]).toMatchObject({
      idempotencyKey: "second",
      expectedVersion: 1,
      checked: false,
    });
  });
});
