import type { ChecklistSnapshot, CheckUpdate } from "@signflow/workflow-core";
import { signageDefaultPmChecklist } from "@signflow/vertical-signage";
import {
  SurveyChecklistError,
  type ChecklistSaveResult,
} from "./survey-checklist-client";

export type SurveyChecklistPort = Readonly<{
  read(projectId: string): Promise<ChecklistSnapshot>;
  save(command: CheckUpdate, traceId: string): Promise<ChecklistSaveResult>;
}>;
export type SurveyChecklistDependencies = Readonly<{
  port: SurveyChecklistPort;
  verifiedActorUserId(): Promise<string | null>;
  traceId?: () => string;
}>;

export async function getSurveyChecklist(
  _request: Request,
  projectId: string,
  deps: SurveyChecklistDependencies,
): Promise<Response> {
  return handle(projectId, deps, async () => ({
    snapshot: await deps.port.read(projectId),
  }));
}

export async function patchSurveyChecklist(
  request: Request,
  projectId: string,
  deps: SurveyChecklistDependencies,
): Promise<Response> {
  return handle(projectId, deps, async (traceId) => {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new SurveyChecklistError(
        "SURVEY_CHECKLIST_BODY_INVALID",
        null,
        400,
      );
    }
    const key = request.headers.get("idempotency-key")?.trim();
    if (!key || key.length > 200)
      throw new SurveyChecklistError("IDEMPOTENCY_KEY_INVALID", null, 400);
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new SurveyChecklistError(
        "SURVEY_CHECKLIST_BODY_INVALID",
        null,
        400,
      );
    const data = body as Record<string, unknown>;
    if (
      Object.keys(data).some(
        (field) => !["itemKey", "checked", "expectedVersion"].includes(field),
      ) ||
      !signageDefaultPmChecklist.items.some(
        (item) => item.key === data.itemKey,
      ) ||
      typeof data.checked !== "boolean" ||
      !Number.isSafeInteger(data.expectedVersion) ||
      Number(data.expectedVersion) < 0
    )
      throw new SurveyChecklistError(
        "SURVEY_CHECKLIST_BODY_INVALID",
        null,
        400,
      );
    const result = await deps.port.save(
      {
        projectId,
        itemKey: String(data.itemKey),
        checked: data.checked,
        expectedVersion: Number(data.expectedVersion),
        idempotencyKey: key,
      },
      traceId,
    );
    return { result };
  });
}

async function handle(
  projectId: string,
  deps: SurveyChecklistDependencies,
  operation: (trace: string) => Promise<object>,
): Promise<Response> {
  const traceId = deps.traceId?.() ?? crypto.randomUUID();
  const headers = { "cache-control": "no-store", "x-trace-id": traceId };
  try {
    if (!(await deps.verifiedActorUserId()))
      throw new SurveyChecklistError("AUTHENTICATION_REQUIRED", null, 401);
    if (!/^[1-9]\d*$/.test(projectId))
      throw new SurveyChecklistError("PROJECT_ID_INVALID", null, 400);
    return Response.json(
      { ...(await operation(traceId)), traceId },
      { headers },
    );
  } catch (error) {
    const known = error instanceof SurveyChecklistError;
    return Response.json(
      { code: known ? error.code : "SURVEY_CHECKLIST_FAILED", traceId },
      { status: known ? error.status : 503, headers },
    );
  }
}
