import { expect, it } from "vitest";
import { checkProgress, unansweredChecks } from "@signflow/workflow-core";
import { signageDefaultPmChecklist } from "./index";
it("initializes the registered signage checklist with the confirmed labels and order", () => {
  expect(signageDefaultPmChecklist.key).toBe("signage.pm.default");
  expect(signageDefaultPmChecklist.version).toBe(1);
  expect(
    unansweredChecks(signageDefaultPmChecklist).map(
      ({ key, label, answerType }) => ({ key, label, answerType }),
    ),
  ).toEqual([
    { key: "facade_type", label: "Check facade type", answerType: "CHECK" },
    { key: "power_source", label: "Power Source", answerType: "CHECK" },
    { key: "width", label: "Width", answerType: "CHECK" },
  ]);
  expect(checkProgress(unansweredChecks(signageDefaultPmChecklist))).toEqual({
    completed: 0,
    total: 3,
    nextKey: "facade_type",
  });
});
