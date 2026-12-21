import {
  mergeCheckResponse,
  type ChecklistSnapshot,
  type CheckUpdate,
} from "@signflow/workflow-core";
import {
  loadSurveyChecklist,
  saveSurveyCheck,
  SurveyChecklistError,
} from "../../../src/lib/projects/survey-checklist-client";
export type SurveyChecklistPending = Readonly<{
  command: CheckUpdate;
  status: "saving" | "failed";
  error: SurveyChecklistError | null;
  retryable: boolean;
}>;
export type SurveyChecklistState = Readonly<{
  projectId: string | null;
  snapshot: ChecklistSnapshot | null;
  loading: boolean;
  error: SurveyChecklistError | null;
  pending: Readonly<Record<string, SurveyChecklistPending>>;
  conflict: boolean;
}>;
export function createSurveyChecklistController(
  deps: {
    load?: typeof loadSurveyChecklist;
    save?: typeof saveSurveyCheck;
    createKey?: () => string;
  } = {},
) {
  const read = deps.load ?? loadSurveyChecklist,
    save = deps.save ?? saveSurveyCheck;
  let state: SurveyChecklistState = {
    projectId: null,
    snapshot: null,
    loading: false,
    error: null,
    pending: {},
    conflict: false,
  };
  let generation = 0,
    readGeneration = 0,
    disposed = false;
  const aborts = new Set<AbortController>(),
    listeners = new Set<() => void>();
  function update(patch: Partial<SurveyChecklistState>) {
    if (disposed) return;
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  }
  const failure = (error: unknown) =>
    error instanceof SurveyChecklistError
      ? error
      : new SurveyChecklistError("SURVEY_CHECKLIST_FAILED", null, 503);
  const accessDenied = (error: SurveyChecklistError) =>
    [401, 403, 404].includes(error.status);
  function revokeAccess() {
    // A read started before this denial is no longer authorization evidence.
    readGeneration++;
    update({
      loading: false,
      snapshot: state.snapshot && { ...state.snapshot, canEdit: false },
    });
  }
  function clear(key: string) {
    const pending = { ...state.pending };
    delete pending[key];
    return pending;
  }
  async function load(projectId: string) {
    if (disposed) return;
    if (state.projectId !== projectId) {
      generation++;
      aborts.forEach((controller) => controller.abort());
      aborts.clear();
      update({
        projectId,
        snapshot: null,
        pending: {},
        conflict: false,
        error: null,
      });
    }
    const current = generation,
      request = ++readGeneration,
      controller = new AbortController();
    aborts.add(controller);
    update({ loading: true, error: null });
    try {
      let snapshot = await read(projectId, controller.signal);
      if (disposed || current !== generation || request !== readGeneration)
        return;
      if (state.snapshot)
        for (const item of state.snapshot.items)
          snapshot = mergeCheckResponse(snapshot, projectId, item);
      update({ snapshot, loading: false });
    } catch (error) {
      if (!disposed && current === generation && request === readGeneration) {
        const problem = failure(error);
        if (accessDenied(problem)) revokeAccess();
        update({ loading: false, error: problem });
      }
    } finally {
      aborts.delete(controller);
    }
  }
  async function run(command: CheckUpdate) {
    const current = generation,
      controller = new AbortController();
    aborts.add(controller);
    update({
      pending: {
        ...state.pending,
        [command.itemKey]: {
          command,
          status: "saving",
          error: null,
          retryable: false,
        },
      },
      error: null,
      conflict: false,
    });
    try {
      const result = await save(command, controller.signal);
      if (
        disposed ||
        current !== generation ||
        state.projectId !== command.projectId
      )
        return;
      update({
        snapshot: state.snapshot
          ? mergeCheckResponse(state.snapshot, result.projectId, result.item)
          : null,
        pending: clear(command.itemKey),
      });
    } catch (error) {
      if (disposed || current !== generation) return;
      const problem = failure(error);
      if (problem.status === 409) {
        update({
          pending: clear(command.itemKey),
          conflict: true,
          error: problem,
        });
        await load(command.projectId);
        if (current === generation) update({ conflict: true, error: problem });
      } else {
        if (accessDenied(problem)) revokeAccess();
        const retryable = problem.status === 0 || problem.status >= 500;
        update({
          error: problem,
          pending: retryable
            ? {
                ...state.pending,
                [command.itemKey]: {
                  command,
                  status: "failed",
                  error: problem,
                  retryable: true,
                },
              }
            : clear(command.itemKey),
        });
      }
    } finally {
      aborts.delete(controller);
    }
  }
  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    load,
    async change(itemKey: string, checked: boolean) {
      if (disposed || !state.snapshot?.canEdit || state.pending[itemKey])
        return;
      const item = state.snapshot.items.find((item) => item.key === itemKey);
      if (!item) return;
      await run({
        projectId: state.snapshot.projectId,
        itemKey,
        checked,
        expectedVersion: item.version,
        idempotencyKey: (deps.createKey ?? (() => crypto.randomUUID()))(),
      });
    },
    async retry(itemKey: string) {
      const pending = state.pending[itemKey];
      if (
        !disposed &&
        state.snapshot?.canEdit &&
        pending?.status === "failed" &&
        pending.retryable
      )
        await run(pending.command);
    },
    dispose() {
      disposed = true;
      generation++;
      aborts.forEach((controller) => controller.abort());
      aborts.clear();
      listeners.clear();
    },
  };
}
