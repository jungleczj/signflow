import type { SurveyChecklistPort } from "./survey-checklist-http";
import {
  parseChecklistSnapshot,
  parseChecklistSave,
  SurveyChecklistError,
} from "./survey-checklist-client";
export type SupabaseSurveyChecklistClientLike = Readonly<{
  rpc(
    name: string,
    args: Record<string, unknown>,
  ): PromiseLike<{
    data: unknown;
    error: { message?: string; code?: string } | null;
  }>;
}>;
const errors: Record<string, number> = {
  AUTHENTICATION_REQUIRED: 401,
  PROJECT_ACCESS_DENIED: 404,
  SURVEY_CHECKLIST_WRITE_FORBIDDEN: 403,
  VERSION_CONFLICT: 409,
  IDEMPOTENCY_CONFLICT: 409,
  SURVEY_CHECKLIST_COMMAND_INVALID: 400,
  SURVEY_CHECKLIST_ITEM_INVALID: 400,
  SURVEY_CHECKLIST_CONFIGURATION_REQUIRED: 503,
};
export function createSupabaseSurveyChecklistPort(
  client: SupabaseSurveyChecklistClientLike,
): SurveyChecklistPort {
  async function rpc(
    name: string,
    args: Record<string, unknown>,
    traceId: string | null,
  ) {
    let result;
    try {
      result = await client.rpc(name, args);
    } catch {
      throw new SurveyChecklistError(
        "SURVEY_CHECKLIST_DATABASE_FAILED",
        traceId,
        503,
      );
    }
    if (result.error) {
      if (result.error.code === "PGRST202") {
        throw new SurveyChecklistError(
          "SURVEY_CHECKLIST_SCHEMA_UNAVAILABLE",
          traceId,
          503,
        );
      }
      const code =
        result.error.message && Object.hasOwn(errors, result.error.message)
          ? result.error.message
          : "SURVEY_CHECKLIST_DATABASE_FAILED";
      throw new SurveyChecklistError(code, traceId, errors[code] ?? 503);
    }
    return result.data;
  }
  return {
    async read(projectId) {
      return parseChecklistSnapshot(
        await rpc(
          "read_project_survey_checklist",
          { p_project_id: projectId },
          null,
        ),
        projectId,
      );
    },
    async save(command, traceId) {
      return parseChecklistSave(
        await rpc(
          "save_project_survey_check",
          {
            p_project_id: command.projectId,
            p_item_key: command.itemKey,
            p_checked: command.checked,
            p_expected_version: command.expectedVersion,
            p_idempotency_key: command.idempotencyKey,
            p_trace_id: traceId,
          },
          traceId,
        ),
        command,
      );
    },
  };
}
