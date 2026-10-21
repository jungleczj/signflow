import { describe, expect, it } from "vitest";
import {
  checkProgress,
  mergeCheckResponse,
  unansweredChecks,
  type CheckTemplate,
  type ChecklistSnapshot,
} from "./index";

const template: CheckTemplate = {
  key: "pickleball.fixture.checks",
  version: 1,
  items: [
    { key: "surface", label: "Check court surface", answerType: "CHECK" },
    { key: "net", label: "Check net", answerType: "CHECK" },
  ],
};
function snapshot(): ChecklistSnapshot {
  return {
    organizationId: "org",
    projectId: "project",
    templateKey: template.key,
    templateVersion: 1,
    canEdit: true,
    items: unansweredChecks(template),
  };
}
describe("CHECK contract", () => {
  it.each([
    { version: 0, savedAt: "2026-10-03T00:00:00Z" },
    { version: 1, savedAt: null },
    { version: 0, savedAt: null },
  ])(
    "rejects answered responses without a persisted version and timestamp %j",
    (patch) => {
      expect(() =>
        checkProgress([
          {
            ...unansweredChecks(template)[0]!,
            ...patch,
            answered: true,
            checked: true,
          },
        ]),
      ).toThrow("CHECK_RESPONSE_INVALID");
      expect(() =>
        mergeCheckResponse(snapshot(), "project", {
          ...unansweredChecks(template)[0]!,
          ...patch,
          answered: true,
          checked: true,
        }),
      ).toThrow("CHECK_RESPONSE_INVALID");
    },
  );
  it("starts unanswered and reports the next unfinished item for portable templates", () => {
    const items = unansweredChecks(template);
    expect(items[0]).toEqual({
      key: "surface",
      label: "Check court surface",
      answerType: "CHECK",
      checked: false,
      answered: false,
      version: 0,
      savedAt: null,
    });
    expect(checkProgress(items)).toEqual({
      completed: 0,
      total: 2,
      nextKey: "surface",
    });
    expect(checkProgress([])).toEqual({
      completed: 0,
      total: 0,
      nextKey: null,
    });
  });
  it("merges a newer response without mutating the snapshot and supports unchecking", () => {
    const original = snapshot();
    const checked = {
      ...original.items[0]!,
      checked: true,
      answered: true,
      version: 1,
      savedAt: "2026-10-03T00:00:00Z",
    };
    const updated = mergeCheckResponse(original, "project", checked);
    expect(original.items[0]?.checked).toBe(false);
    expect(checkProgress(updated.items)).toEqual({
      completed: 1,
      total: 2,
      nextKey: "net",
    });
    const unchecked = mergeCheckResponse(updated, "project", {
      ...checked,
      checked: false,
      version: 2,
    });
    expect(checkProgress(unchecked.items)).toEqual({
      completed: 0,
      total: 2,
      nextKey: "surface",
    });
    expect(mergeCheckResponse(updated, "other", checked)).toBe(updated);
    expect(mergeCheckResponse(unchecked, "project", checked)).toBe(unchecked);
    expect(mergeCheckResponse(updated, "project", checked)).toBe(updated);
  });
  it("rejects malformed template keys, duplicate items, versions and booleans", () => {
    expect(() => unansweredChecks({ ...template, key: "" })).toThrow();
    expect(() => unansweredChecks({ ...template, version: 0 })).toThrow();
    expect(() =>
      unansweredChecks({
        ...template,
        items: [template.items[0]!, template.items[0]!],
      }),
    ).toThrow();
    const original = snapshot();
    for (const patch of [
      { key: "unknown" },
      { version: -1 },
      { version: 1.5 },
      { checked: "true" },
      { answered: "false" },
    ]) {
      expect(() =>
        mergeCheckResponse(original, "project", {
          ...original.items[0]!,
          ...patch,
        } as never),
      ).toThrow();
    }
  });
});
