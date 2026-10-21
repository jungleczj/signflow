import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";

export type PreviewOpportunityAction =
  | "START_REVIEW"
  | "CONFIRM"
  | "REJECT"
  | "MERGE"
  | "ASSIGN"
  | "NEXT_ACTION"
  | "SUPPRESS";

export function applyPreviewOpportunityCommand(
  record: OpportunityRecord,
  action: PreviewOpportunityAction,
  body: Readonly<Record<string, unknown>>,
): OpportunityRecord {
  const next: OpportunityRecord = {
    ...record,
    version: record.version + 1,
  };

  if (action === "START_REVIEW") {
    requireStage(record, ["NEW"]);
    return Object.freeze({ ...next, stage: "REVIEW" });
  }
  if (action === "CONFIRM") {
    requireStage(record, ["REVIEW"]);
    return Object.freeze({ ...next, stage: "CONFIRMED" });
  }
  if (action === "REJECT") {
    requireStage(record, ["NEW", "REVIEW"]);
    return Object.freeze({ ...next, stage: "REJECTED" });
  }
  if (action === "MERGE") {
    requireStage(record, ["REVIEW"]);
    return Object.freeze({ ...next, stage: "MERGED" });
  }
  if (action === "ASSIGN") {
    requireNonTerminal(record);
    return Object.freeze({ ...next, assigneeUserId: "preview-user" });
  }
  if (action === "NEXT_ACTION") {
    requireNonTerminal(record);
    const nextAction = readRequiredString(
      body.nextAction,
      "NEXT_ACTION_REQUIRED",
    );
    const nextActionDueAt = readRequiredString(
      body.nextActionDueAt,
      "NEXT_ACTION_DUE_AT_REQUIRED",
    );
    return Object.freeze({ ...next, nextAction, nextActionDueAt });
  }

  requireStage(record, ["NEW", "REVIEW", "CONFIRMED"]);
  return Object.freeze({ ...next, stage: "SUPPRESSED" });
}

function requireStage(
  record: OpportunityRecord,
  allowed: readonly string[],
): void {
  if (!allowed.includes(record.stage)) {
    throw new Error("PREVIEW_REVIEW_TRANSITION_INVALID");
  }
}

function requireNonTerminal(record: OpportunityRecord): void {
  requireStage(record, ["NEW", "REVIEW", "CONFIRMED"]);
}

function readRequiredString(value: unknown, code: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(code);
  return value.trim();
}
