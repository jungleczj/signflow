import { createHash } from "node:crypto";
import {
  buildMockupPrompt,
  type MockupPromptPlacement,
  type MockupPromptSpec,
} from "@signflow/vertical-signage";

export type MockupGenerationCommand = Readonly<{
  signId: string;
  photoVersionId: string;
  cleanupVersionId: string;
  artworkVersionId: string;
  spec: MockupPromptSpec;
  placement: MockupPromptPlacement;
  nightView: boolean;
}>;

export type MockupGenerationStatus = Readonly<{
  id: string;
  cleanupVersionId: string;
  status: "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "MANUAL_REVIEW";
  dayUrl: string | null;
  nightUrl: string | null;
  placement?: MockupPromptPlacement | null;
  errorCode: string | null;
}>;

export interface MockupGenerationHttpDependencies {
  verifiedActorUserId(): Promise<string | null>;
  startJob(
    input: Readonly<{
      actorUserId: string;
      projectId: string;
      command: MockupGenerationCommand;
      idempotencyKey: string;
      commandHash: string;
      promptVersion: string;
      dayPrompt: string;
      nightPrompt: string | null;
      traceId: string;
    }>,
  ): Promise<Readonly<{ id: string; status: string; replayed: boolean }>>;
  readJob(
    input: Readonly<{
      traceId: string;
      actorUserId: string;
      projectId: string;
      jobId: string | null;
      signId: string | null;
      photoVersionId: string | null;
    }>,
  ): Promise<MockupGenerationStatus | null>;
  scheduleJob(jobId: string, traceId: string): void;
  traceId?(): string;
}

const isId = (value: unknown): value is string =>
  typeof value === "string" && /^[1-9]\d{0,18}$/.test(value);

export function logMockupGenerationStage(
  input: Readonly<{
    traceId: string;
    jobId?: string | null;
    stage: string;
    status: "ok" | "failed" | "skipped";
    startedAt: number;
    code?: string | null;
    mode?: "DAY" | "NIGHT";
  }>,
): void {
  const code =
    typeof input.code === "string" &&
    /^(?:MOCKUP_[A-Z0-9_]{1,80}|AUTHENTICATION_REQUIRED|IDEMPOTENCY_KEY_REQUIRED)$/.test(
      input.code,
    )
      ? input.code
      : null;
  const fields = {
    traceId: input.traceId,
    jobId: input.jobId ?? null,
    stage: input.stage,
    status: input.status,
    durationMs: Math.max(0, Date.now() - input.startedAt),
    ...(code ? { code } : {}),
    ...(input.mode ? { mode: input.mode } : {}),
  };
  if (input.status === "failed")
    console.warn("mockup.generation.stage", fields);
  else console.info("mockup.generation.stage", fields);
}

function response(code: string, status: number, traceId: string): Response {
  return Response.json(
    { code, traceId },
    { status, headers: { "cache-control": "private, no-store" } },
  );
}

async function actorUserId(
  d: MockupGenerationHttpDependencies,
  traceId: string,
): Promise<string | Response> {
  const actor = await d.verifiedActorUserId();
  if (!actor) return response("AUTHENTICATION_REQUIRED", 401, traceId);
  return actor;
}

export async function handleMockupGenerationStart(
  request: Request,
  projectId: string,
  d: MockupGenerationHttpDependencies,
): Promise<Response> {
  const traceId = d.traceId?.() ?? crypto.randomUUID();
  const startedAt = Date.now();
  let stage = "validate";
  let stageStartedAt = startedAt;
  const fail = (code: string, status: number): Response => {
    logMockupGenerationStage({
      traceId,
      stage,
      status: "failed",
      startedAt: stageStartedAt,
      code,
    });
    return response(code, status, traceId);
  };
  const key = request.headers.get("idempotency-key")?.trim();
  if (!key || key.length > 200) return fail("IDEMPOTENCY_KEY_REQUIRED", 400);
  try {
    stage = "auth";
    stageStartedAt = Date.now();
    const actor = await actorUserId(d, traceId);
    if (actor instanceof Response) return fail("AUTHENTICATION_REQUIRED", 401);
    logMockupGenerationStage({
      traceId,
      stage,
      status: "ok",
      startedAt: stageStartedAt,
    });
    stage = "validate";
    stageStartedAt = Date.now();
    if (!isId(projectId)) return fail("MOCKUP_BODY_INVALID", 400);
    const raw = await request.text();
    if (raw.length > 20_000) return fail("MOCKUP_BODY_INVALID", 400);
    const body = JSON.parse(raw) as Record<string, unknown>;
    if (!body || typeof body !== "object" || Array.isArray(body))
      return fail("MOCKUP_BODY_INVALID", 400);
    const command = body as MockupGenerationCommand;
    if (
      !isId(command.signId) ||
      !isId(command.photoVersionId) ||
      !isId(command.cleanupVersionId) ||
      !isId(command.artworkVersionId) ||
      typeof command.nightView !== "boolean" ||
      !command.spec ||
      typeof command.spec !== "object" ||
      !command.placement ||
      typeof command.placement !== "object"
    )
      return fail("MOCKUP_BODY_INVALID", 400);
    let dayPrompt: string;
    let nightPrompt: string | null;
    try {
      dayPrompt = buildMockupPrompt(
        command.spec,
        command.placement,
        "DAY",
      ).text;
      nightPrompt = command.nightView
        ? buildMockupPrompt(command.spec, command.placement, "NIGHT").text
        : null;
    } catch {
      return fail("MOCKUP_SPEC_INVALID", 400);
    }
    logMockupGenerationStage({
      traceId,
      stage,
      status: "ok",
      startedAt: stageStartedAt,
    });
    const canonical = JSON.stringify({
      actorUserId: actor,
      projectId,
      command,
      promptVersion: "mockup-sign-v1",
      dayPrompt,
      nightPrompt,
    });
    const commandHash = createHash("sha256").update(canonical).digest("hex");
    stage = "start_rpc";
    stageStartedAt = Date.now();
    const started = await d.startJob({
      actorUserId: actor,
      projectId,
      command,
      idempotencyKey: key,
      commandHash,
      promptVersion: "mockup-sign-v1",
      dayPrompt,
      nightPrompt,
      traceId,
    });
    if (!isId(started.id)) return fail("MOCKUP_JOB_INVALID", 500);
    logMockupGenerationStage({
      traceId,
      jobId: started.id,
      stage: "start_rpc",
      status: "ok",
      startedAt: stageStartedAt,
    });
    if (!started.replayed) d.scheduleJob(started.id, traceId);
    else
      logMockupGenerationStage({
        traceId,
        jobId: started.id,
        stage: "schedule",
        status: "skipped",
        startedAt: stageStartedAt,
      });
    return Response.json(
      { jobId: started.id, status: started.status, traceId },
      {
        status: 202,
        headers: { "cache-control": "private, no-store" },
      },
    );
  } catch (error) {
    const code = safeCode(error);
    logMockupGenerationStage({
      traceId,
      stage,
      status: "failed",
      startedAt: stageStartedAt,
      code,
    });
    if (
      code === "MOCKUP_SCHEMA_NOT_DEPLOYED" ||
      code === "MOCKUP_MODEL_NOT_APPROVED"
    )
      return response(code, 503, traceId);
    if (
      code === "MOCKUP_JOB_ALREADY_RUNNING" ||
      code === "MOCKUP_PREVIOUS_RESULT_UNCONFIRMED"
    )
      return response(code, 409, traceId);
    return response("MOCKUP_START_FAILED", 409, traceId);
  }
}

export async function handleMockupGenerationRead(
  request: Request,
  projectId: string,
  d: MockupGenerationHttpDependencies,
): Promise<Response> {
  const traceId = d.traceId?.() ?? crypto.randomUUID();
  const startedAt = Date.now();
  let stage = "read_validate";
  let stageStartedAt = startedAt;
  const fail = (code: string, status: number): Response => {
    logMockupGenerationStage({
      traceId,
      stage,
      status: "failed",
      startedAt: stageStartedAt,
      code,
    });
    return response(code, status, traceId);
  };
  try {
    stage = "read_auth";
    stageStartedAt = Date.now();
    const actor = await actorUserId(d, traceId);
    if (actor instanceof Response) return fail("AUTHENTICATION_REQUIRED", 401);
    logMockupGenerationStage({
      traceId,
      stage,
      status: "ok",
      startedAt: stageStartedAt,
    });
    stage = "read_validate";
    stageStartedAt = Date.now();
    const query = new URL(request.url).searchParams;
    const jobId = query.get("jobId");
    const signId = query.get("signId");
    const photoVersionId = query.get("photoVersionId");
    if (
      !isId(projectId) ||
      (jobId !== null
        ? !isId(jobId) || signId !== null || photoVersionId !== null
        : !isId(signId) || !isId(photoVersionId))
    )
      return fail("MOCKUP_BODY_INVALID", 400);
    logMockupGenerationStage({
      traceId,
      stage,
      status: "ok",
      startedAt: stageStartedAt,
    });
    stage = "read_rpc";
    stageStartedAt = Date.now();
    const job = await d.readJob({
      traceId,
      actorUserId: actor,
      projectId,
      jobId,
      signId,
      photoVersionId,
    });
    if (!job && jobId !== null) return fail("MOCKUP_JOB_NOT_FOUND", 404);
    return Response.json(
      { job, traceId },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const code = safeCode(error);
    logMockupGenerationStage({
      traceId,
      stage,
      status: "failed",
      startedAt: stageStartedAt,
      code,
    });
    if (code === "MOCKUP_SCHEMA_NOT_DEPLOYED")
      return response(code, 503, traceId);
    return response("MOCKUP_READ_FAILED", 500, traceId);
  }
}

function safeCode(error: unknown): string {
  return error instanceof Error &&
    /^MOCKUP_[A-Z0-9_]{1,80}$/.test(error.message)
    ? error.message
    : "MOCKUP_INTERNAL_ERROR";
}
