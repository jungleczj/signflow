import { createHash } from "node:crypto";
import sharp from "sharp";
import { PROJECT_ASSET_MAX_BYTES } from "./project-assets";
import {
  isMockupCardUpdate,
  type MockupCardUpdate,
} from "./mockup-card-update";
import type { MockupTextLineInput } from "@signflow/vertical-signage/mockup-text-composition";
import type { MockupCardTextGeometry } from "./mockup-card-text-geometry";
import {
  buildMockupPrompt,
  type MockupPromptPlacement,
  type MockupPromptSpec,
} from "@signflow/vertical-signage";

export type ApprovedMockupDayScene = Readonly<{
  hash: string;
  mimeType: "image/png";
  widthPixels: number;
  heightPixels: number;
  sourceHash: string;
}>;

export type MockupGenerationCommand = Readonly<{
  signId: string;
  photoVersionId: string;
  cleanupVersionId: string | null;
  artworkVersionId: string;
  spec: MockupPromptSpec;
  placement: MockupPromptPlacement;
  nightView: boolean;
  cardUpdate?: MockupCardUpdate;
  approvedDayScene?: ApprovedMockupDayScene;
}>;

export type MockupGenerationStatus = Readonly<{
  id: string;
  cleanupVersionId: string | null;
  status: "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "MANUAL_REVIEW";
  dayUrl: string | null;
  nightUrl: string | null;
  canResume?: boolean;
  canRefine?: boolean;
  autoRefine?: boolean;
  cancelCandidateId?: string;
  cardElements?: readonly import("./mockup-generation-client").MockupCardElement[];
  refinementRequired?: Readonly<{ day: boolean; night: boolean }>;
  /** Read-only candidate while the job runs; never the published result. */
  preview?: Readonly<{
    candidateId: string;
    dayUrl: string | null;
    nightUrl: string | null;
  }> | null;
  placement?: MockupPromptPlacement | null;
  spec?: MockupPromptSpec;
  nightView?: boolean;
  artworkVersionId?: string;
  cardTextLines?: readonly MockupTextLineInput[];
  cardTextGeometry?: readonly MockupCardTextGeometry[];
  cardTextArtworkVersionIds?: readonly string[];
  renderedArtworkVersionIds?: readonly string[];
  renderedTextLineIds?: readonly string[];
  errorCode: string | null;
}>;

export interface MockupGenerationHttpDependencies {
  verifiedActorUserId(): Promise<string | null>;
  cancelJob?(
    input: Readonly<{
      actorUserId: string;
      projectId: string;
      jobId: string;
      candidateId: string;
      idempotencyKey: string;
      traceId: string;
    }>,
  ): Promise<Readonly<{ id: string; status: string; replayed: boolean }>>;
  startRefinement?(
    input: Readonly<{
      actorUserId: string;
      projectId: string;
      currentJobId: string;
      idempotencyKey: string;
      traceId: string;
      automatic?: boolean;
    }>,
  ): Promise<Readonly<{ id: string; status: string; replayed: boolean }>>;
  verifyTextComposition?(
    input: Readonly<{
      actorUserId: string;
      projectId: string;
      command: MockupGenerationCommand;
    }>,
  ): Promise<void>;
  startJob(
    input: Readonly<{
      actorUserId: string;
      projectId: string;
      command: MockupGenerationCommand;
      approvedDaySceneBytes?: Uint8Array;
      idempotencyKey: string;
      commandHash: string;
      promptVersion: string;
      dayPrompt: string;
      nightPrompt: string | null;
      traceId: string;
    }>,
  ): Promise<
    Readonly<{
      id: string;
      status: string;
      replayed: boolean;
      scheduleRequired?: boolean;
    }>
  >;
  readJob(
    input: Readonly<{
      traceId: string;
      actorUserId: string;
      projectId: string;
      jobId: string | null;
      signId: string | null;
      photoVersionId: string | null;
      statusOnly?: boolean;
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
    providerHttpStatus?: number;
    failurePoint?: "FETCH" | "RESPONSE_BODY";
    failureCategory?: "DNS" | "CONNECT" | "TLS" | "SOCKET" | "UNKNOWN";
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
  const failurePoint =
    input.failurePoint === "FETCH" || input.failurePoint === "RESPONSE_BODY"
      ? input.failurePoint
      : null;
  const failureCategory =
    input.failureCategory &&
    ["DNS", "CONNECT", "TLS", "SOCKET", "UNKNOWN"].includes(
      input.failureCategory,
    )
      ? input.failureCategory
      : null;
  const fields = {
    traceId: input.traceId,
    jobId: input.jobId ?? null,
    stage: input.stage,
    status: input.status,
    durationMs: Math.max(0, Date.now() - input.startedAt),
    ...(code ? { code } : {}),
    ...(Number.isInteger(input.providerHttpStatus) &&
    input.providerHttpStatus! >= 300 &&
    input.providerHttpStatus! <= 599
      ? { providerHttpStatus: input.providerHttpStatus }
      : {}),
    ...(failurePoint && failureCategory
      ? { failurePoint, failureCategory }
      : {}),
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

// The start RPC currently accepts v1. The command hash still captures the
// full current prompt text, so content revisions remain distinguishable.
const MOCKUP_PROMPT_VERSION = "mockup-sign-v1";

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
    const key = request.headers.get("idempotency-key")?.trim();
    if (!key || key.length > 200) return fail("IDEMPOTENCY_KEY_REQUIRED", 400);
    if (!isId(projectId)) return fail("MOCKUP_BODY_INVALID", 400);
    const query = new URL(request.url).searchParams;
    const cancelId = query.get("cancel");
    if (cancelId !== null) {
      if (
        !isId(cancelId) ||
        query.getAll("cancel").length !== 1 ||
        query.has("refine") ||
        query.has("resume") ||
        !/^[A-Za-z0-9._:-]{1,128}$/.test(key)
      )
        return fail("MOCKUP_BODY_INVALID", 400);
      let body: unknown;
      try {
        const raw = await request.text();
        if (raw.length > 1000) return fail("MOCKUP_BODY_INVALID", 400);
        body = JSON.parse(raw);
      } catch {
        return fail("MOCKUP_BODY_INVALID", 400);
      }
      if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body) ||
        Object.keys(body).length !== 1 ||
        !("candidateId" in body) ||
        typeof body.candidateId !== "string" ||
        !/^[a-f0-9]{32}$/.test(body.candidateId)
      )
        return fail("MOCKUP_BODY_INVALID", 400);
      if (!d.cancelJob) return fail("MOCKUP_SCHEMA_NOT_DEPLOYED", 503);
      const stopped = await d.cancelJob({
        actorUserId: actor,
        projectId,
        jobId: cancelId,
        candidateId: body.candidateId,
        idempotencyKey: key,
        traceId,
      });
      if (
        stopped.id !== cancelId ||
        !["RUNNING", "SUCCEEDED", "MANUAL_REVIEW", "FAILED"].includes(
          stopped.status,
        )
      )
        return fail("MOCKUP_JOB_INVALID", 500);
      return Response.json(
        { jobId: stopped.id, status: stopped.status, traceId },
        {
          status: 200,
          headers: { "cache-control": "private, no-store" },
        },
      );
    }
    const refineId = query.get("refine");
    if (refineId !== null) {
      if (!isId(refineId) || new URL(request.url).searchParams.has("resume"))
        return fail("MOCKUP_BODY_INVALID", 400);
      if (!d.startRefinement) return fail("MOCKUP_REFINEMENT_UNAVAILABLE", 503);
      const started = await d.startRefinement({
        actorUserId: actor,
        projectId,
        currentJobId: refineId,
        idempotencyKey: key,
        traceId,
        ...(query.get("automatic") === "1" ? { automatic: true } : {}),
      });
      if (
        !isId(started.id) ||
        !["QUEUED", "RUNNING", "SUCCEEDED", "FAILED", "MANUAL_REVIEW"].includes(
          started.status,
        )
      )
        return fail("MOCKUP_JOB_INVALID", 500);
      if (started.status === "QUEUED") d.scheduleJob(started.id, traceId);
      return Response.json(
        { jobId: started.id, status: started.status, traceId },
        {
          status: started.replayed ? 200 : 202,
          headers: { "cache-control": "private, no-store" },
        },
      );
    }
    const resumeId = new URL(request.url).searchParams.get("resume");
    if (resumeId !== null) {
      if (!isId(resumeId) || key !== `resume:${resumeId}`)
        return fail("MOCKUP_BODY_INVALID", 400);
      stage = "resume";
      const job = await d.readJob({
        actorUserId: actor,
        traceId,
        projectId,
        jobId: resumeId,
        photoVersionId: null,
        signId: null,
        statusOnly: true,
      });
      if (!job || job.id !== resumeId) return fail("MOCKUP_JOB_NOT_FOUND", 404);
      // This resumes an existing command. A competing callback can only win
      // the same atomic QUEUED -> RUNNING lease, never create a second job.
      if (job.status !== "QUEUED" || !job.canResume)
        return new Response(null, { status: 204 });
      d.scheduleJob(job.id, traceId);
      return new Response(null, { status: 202 });
    }
    let raw: string;
    let approvedFile: File | null = null;
    if (
      request.headers
        .get("content-type")
        ?.toLowerCase()
        .startsWith("multipart/form-data")
    ) {
      const contentLength = Number(request.headers.get("content-length") ?? 0);
      if (contentLength > PROJECT_ASSET_MAX_BYTES + 65_536)
        return fail("MOCKUP_APPROVED_DAY_SCENE_TOO_LARGE", 413);
      let form: FormData;
      try {
        form = await request.formData();
      } catch {
        return fail("MOCKUP_BODY_INVALID", 400);
      }
      const commandValue = form.get("command");
      const file = form.get("approvedDayScene");
      if (
        typeof commandValue !== "string" ||
        form.getAll("command").length !== 1
      )
        return fail("MOCKUP_BODY_INVALID", 400);
      if (
        !(file instanceof File) ||
        form.getAll("approvedDayScene").length !== 1
      )
        return fail("MOCKUP_APPROVED_DAY_SCENE_INVALID", 400);
      raw = commandValue;
      approvedFile = file;
    } else {
      raw = await request.text();
    }
    if (raw.length > 100_000) return fail("MOCKUP_BODY_INVALID", 400);
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return fail("MOCKUP_BODY_INVALID", 400);
    }
    if (!body || typeof body !== "object" || Array.isArray(body))
      return fail("MOCKUP_BODY_INVALID", 400);
    if (
      body.cardUpdate !== undefined &&
      (!isMockupCardUpdate(body.cardUpdate) ||
        approvedFile ||
        body.approvedDayScene !== undefined)
    ) {
      return fail("MOCKUP_CARD_UPDATE_INVALID", 400);
    }
    let approvedDayScene: ApprovedMockupDayScene | undefined;
    let approvedDaySceneBytes: Uint8Array | undefined;
    if (approvedFile) {
      const reference = body.approvedDayScene;
      const sourceHash =
        reference && typeof reference === "object" && !Array.isArray(reference)
          ? (reference as Record<string, unknown>).sourceHash
          : null;
      if (
        typeof sourceHash !== "string" ||
        !/^[a-f0-9]{64}$/.test(sourceHash) ||
        approvedFile.type !== "image/png" ||
        approvedFile.size === 0
      )
        return fail("MOCKUP_APPROVED_DAY_SCENE_INVALID", 400);
      if (approvedFile.size > PROJECT_ASSET_MAX_BYTES)
        return fail("MOCKUP_APPROVED_DAY_SCENE_TOO_LARGE", 413);
      approvedDaySceneBytes = new Uint8Array(await approvedFile.arrayBuffer());
      if (
        ![0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every(
          (byte, index) => approvedDaySceneBytes?.[index] === byte,
        )
      )
        return fail("MOCKUP_APPROVED_DAY_SCENE_INVALID", 400);
      try {
        const image = sharp(approvedDaySceneBytes, {
          limitInputPixels: 40_000_000,
          failOn: "error",
        });
        const metadata = await image.metadata();
        if (
          metadata.format !== "png" ||
          !metadata.width ||
          !metadata.height ||
          (metadata.pages ?? 1) !== 1
        )
          return fail("MOCKUP_APPROVED_DAY_SCENE_INVALID", 400);
        // Decode pixels as well: a valid IHDR alone does not make a valid PNG.
        await image.stats();
        approvedDayScene = {
          hash: createHash("sha256")
            .update(approvedDaySceneBytes)
            .digest("hex"),
          mimeType: "image/png",
          widthPixels: metadata.width,
          heightPixels: metadata.height,
          sourceHash,
        };
      } catch {
        return fail("MOCKUP_APPROVED_DAY_SCENE_INVALID", 400);
      }
    } else if (body.approvedDayScene !== undefined) {
      // References are accepted only with their validated bytes in this request.
      return fail("MOCKUP_APPROVED_DAY_SCENE_INVALID", 400);
    }
    const command: MockupGenerationCommand = {
      ...(body as MockupGenerationCommand),
      ...(approvedDayScene ? { approvedDayScene } : {}),
    };
    if (
      !isId(command.signId) ||
      !isId(command.photoVersionId) ||
      (command.cleanupVersionId !== null && !isId(command.cleanupVersionId)) ||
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
    const card = command.cardUpdate;
    const composition = command.spec.composition;
    if (
      card &&
      (card.kind === "artwork"
        ? card.id !== command.artworkVersionId || composition !== undefined
        : card.kind === "text"
          ? composition?.textLines.length !== 1 ||
            composition.textLines[0]?.id !== card.id ||
            composition.artworkElements.length !== 0
          : !composition ||
            composition.textLines.length + composition.artworkElements.length <
              1)
    ) {
      return fail("MOCKUP_CARD_UPDATE_INVALID", 400);
    }
    if (command.spec.composition !== undefined) {
      if (!d.verifyTextComposition)
        return fail("MOCKUP_TEXT_VERIFICATION_UNAVAILABLE", 503);
      try {
        await d.verifyTextComposition({
          actorUserId: actor,
          projectId,
          command,
        });
      } catch {
        return fail("MOCKUP_TEXT_SOURCE_NOT_CURRENT", 409);
      }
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
      promptVersion: MOCKUP_PROMPT_VERSION,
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
      ...(approvedDaySceneBytes ? { approvedDaySceneBytes } : {}),
      idempotencyKey: key,
      commandHash,
      promptVersion: MOCKUP_PROMPT_VERSION,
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
    if (
      started.status === "QUEUED" &&
      (!started.replayed || started.scheduleRequired)
    )
      d.scheduleJob(started.id, traceId);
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
    if (code === "MOCKUP_CREDIT_QUOTA_EXCEEDED")
      return response(code, 403, traceId);
    if (code === "MOCKUP_PROJECT_ACCESS_DENIED")
      return response(code, 403, traceId);
    if (code === "MOCKUP_ALREADY_QUALIFIED")
      return response(code, 409, traceId);
    if (
      code === "MOCKUP_SCHEMA_NOT_DEPLOYED" ||
      code === "MOCKUP_REFINEMENT_UNAVAILABLE" ||
      code === "MOCKUP_MODEL_NOT_APPROVED" ||
      code === "MOCKUP_APPROVED_DAY_SCENE_STORE_FAILED"
    )
      return response(code, 503, traceId);
    if (
      code === "MOCKUP_PREVIEW_INVALID" ||
      code === "MOCKUP_CANCEL_NOT_READY" ||
      code === "MOCKUP_JOB_ALREADY_RUNNING" ||
      code === "MOCKUP_IDEMPOTENCY_CONFLICT" ||
      code === "MOCKUP_SOURCE_STALE" ||
      code === "MOCKUP_PREVIOUS_RESULT_UNCONFIRMED" ||
      code === "MOCKUP_GENERATION_CURRENT_CONFLICT" ||
      code === "MOCKUP_CARD_UPDATE_MODE_CONFLICT" ||
      code === "MOCKUP_CARD_BASE_INVALID"
    )
      return response(code, 409, traceId);
    if (
      code === "MOCKUP_COMMAND_INVALID" ||
      code === "MOCKUP_APPROVED_DAY_SCENE_SOURCE_MISMATCH"
    )
      return response(code, 409, traceId);
    if (
      code === "MOCKUP_APPROVED_DAY_SCENE_INVALID" ||
      code === "MOCKUP_CARD_UPDATE_INVALID"
    )
      return response(code, 400, traceId);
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
