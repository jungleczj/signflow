import type { CheckTemplate } from "@signflow/workflow-core";

export const signageDefaultPmChecklist: CheckTemplate = Object.freeze({
  key: "signage.pm.default",
  version: 1,
  items: Object.freeze([
    Object.freeze({
      key: "facade_type",
      label: "Check facade type",
      answerType: "CHECK" as const,
    }),
    Object.freeze({
      key: "power_source",
      label: "Power Source",
      answerType: "CHECK" as const,
    }),
    Object.freeze({
      key: "width",
      label: "Width",
      answerType: "CHECK" as const,
    }),
  ]),
});
