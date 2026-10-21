import {
  SurveyorRosterDatabaseError,
  type SurveyorRosterEntry,
  type SurveyorRosterPort,
  type SurveyorRosterStatus,
} from "./surveyor-roster-http";

type SupabaseError = Readonly<{ code?: string; message?: string }>;
type SupabaseResult = Readonly<{ data: unknown; error: SupabaseError | null }>;

export type SupabaseSurveyorRosterClientLike = Readonly<{
  rpc(
    name: string,
    args: Readonly<Record<string, unknown>>,
  ): PromiseLike<SupabaseResult>;
}>;

export function createSupabaseSurveyorRosterPort(
  client: SupabaseSurveyorRosterClientLike,
): SurveyorRosterPort {
  return {
    async list(actorUserId) {
      const result = await client.rpc("organization_surveyors", {
        p_actor_user_id: actorUserId,
      });
      throwOnError(result.error, "organization_surveyors");
      if (!Array.isArray(result.data)) {
        throw new SurveyorRosterDatabaseError("organization_surveyors");
      }
      return result.data.map((value) => rosterEntry(value));
    },

    async add(command) {
      const row = firstRow(
        await client.rpc("add_organization_surveyor", {
          p_organization_id: command.organizationId,
          p_actor_user_id: command.actorUserId,
          p_email: command.email,
          p_idempotency_key: command.idempotencyKey,
          p_command_hash: command.commandHash,
          p_trace_id: command.traceId,
        }),
        "add_organization_surveyor",
      );
      return mutationResult(row, "add_organization_surveyor");
    },

    async setStatus(command) {
      const row = firstRow(
        await client.rpc("set_organization_surveyor_status", {
          p_organization_id: command.organizationId,
          p_actor_user_id: command.actorUserId,
          p_surveyor_id: command.surveyorId,
          p_expected_version: command.expectedVersion,
          p_status: command.status,
          p_idempotency_key: command.idempotencyKey,
          p_command_hash: command.commandHash,
          p_trace_id: command.traceId,
        }),
        "set_organization_surveyor_status",
      );
      const mutation = mutationResult(row, "set_organization_surveyor_status");
      const status = rosterStatus(row.status);
      if (!status) {
        throw new SurveyorRosterDatabaseError("set_organization_surveyor_status");
      }
      return { ...mutation, status };
    },
  };
}

function rosterEntry(value: unknown): SurveyorRosterEntry {
  const row = record(value);
  const id = positiveId(row.id);
  const email = string(row.email);
  const status = rosterStatus(row.status);
  const version = positiveInteger(row.version);
  if (!id || !email || !status || version === null) {
    throw new SurveyorRosterDatabaseError("organization_surveyors");
  }
  return { id, email, status, version };
}

function mutationResult(row: Record<string, unknown>, resource: string) {
  const surveyorId = positiveId(row.surveyor_id);
  const version = positiveInteger(row.resulting_version);
  if (!surveyorId || version === null || typeof row.replayed !== "boolean") {
    throw new SurveyorRosterDatabaseError(resource);
  }
  return { surveyorId, version, replayed: row.replayed };
}

function firstRow(result: SupabaseResult, resource: string): Record<string, unknown> {
  throwOnError(result.error, resource);
  if (!Array.isArray(result.data) || result.data.length !== 1) {
    throw new SurveyorRosterDatabaseError(resource);
  }
  return record(result.data[0]);
}

function throwOnError(error: SupabaseError | null, resource: string): void {
  if (!error) return;
  throw new SurveyorRosterDatabaseError(
    resource,
    typeof error.code === "string" ? error.code : null,
    typeof error.message === "string" ? error.message : null,
  );
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new SurveyorRosterDatabaseError("response_shape");
  }
  return value as Record<string, unknown>;
}

function positiveId(value: unknown): string | null {
  const candidate = String(value ?? "");
  return /^[1-9]\d*$/.test(candidate) ? candidate : null;
}

function positiveInteger(value: unknown): number | null {
  const candidate = Number(value);
  return Number.isSafeInteger(candidate) && candidate > 0 ? candidate : null;
}

function string(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function rosterStatus(value: unknown): SurveyorRosterStatus | null {
  return value === "active" || value === "disabled" ? value : null;
}
