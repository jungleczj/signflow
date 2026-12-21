import { randomUUID } from "node:crypto";

export type WorkspaceSettingsDependencies = Readonly<{
  verifiedActorUserId(): Promise<string | null>;
  readSettings(): Promise<unknown>;
  saveSettings(input: {
    values: Record<string, unknown>;
    expectedVersion: number;
    idempotencyKey: string;
    actorUserId: string;
  }): Promise<unknown>;
}>;

function json(body: unknown, status: number): Response {
  return Response.json(body, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

export async function handleWorkspaceSettingsRead(
  dependencies: WorkspaceSettingsDependencies,
): Promise<Response> {
  const actor = await dependencies.verifiedActorUserId();
  if (!actor) return json({ code: "AUTHENTICATION_REQUIRED" }, 401);
  try {
    const result = await dependencies.readSettings();
    return json(result, 200);
  } catch (error) {
    const message = error instanceof Error ? error.message : "UNKNOWN";
    if (message.includes("ACTIVE_MEMBERSHIP_REQUIRED")) {
      return json({ code: "ACTIVE_MEMBERSHIP_REQUIRED" }, 403);
    }
    return json({ code: "WORKSPACE_SETTINGS_UNAVAILABLE" }, 503);
  }
}

export async function handleWorkspaceSettingsSave(
  request: Request,
  dependencies: WorkspaceSettingsDependencies,
): Promise<Response> {
  const actor = await dependencies.verifiedActorUserId();
  if (!actor) return json({ code: "AUTHENTICATION_REQUIRED" }, 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ code: "WORKSPACE_SETTINGS_BODY_INVALID" }, 400);
  }
  if (typeof body !== "object" || body === null) {
    return json({ code: "WORKSPACE_SETTINGS_BODY_INVALID" }, 400);
  }
  const payload = body as Record<string, unknown>;
  const values = payload.values;
  const expectedVersion = payload.expectedVersion;
  if (
    typeof values !== "object" ||
    values === null ||
    Array.isArray(values) ||
    typeof expectedVersion !== "number" ||
    !Number.isInteger(expectedVersion) ||
    expectedVersion < 0
  ) {
    return json({ code: "WORKSPACE_SETTINGS_BODY_INVALID" }, 400);
  }

  const idempotencyKey =
    typeof payload.idempotencyKey === "string" && payload.idempotencyKey.trim()
      ? payload.idempotencyKey.trim()
      : randomUUID();

  try {
    const result = await dependencies.saveSettings({
      values: values as Record<string, unknown>,
      expectedVersion,
      idempotencyKey,
      actorUserId: actor,
    });
    return json(result, 200);
  } catch (error) {
    const message = error instanceof Error ? error.message : "UNKNOWN";
    if (message.includes("VERSION_CONFLICT")) {
      return json({ code: "WORKSPACE_SETTINGS_VERSION_CONFLICT" }, 409);
    }
    if (message.includes("IDEMPOTENCY_CONFLICT")) {
      return json({ code: "WORKSPACE_SETTINGS_IDEMPOTENCY_CONFLICT" }, 409);
    }
    if (message.includes("ACTIVE_MEMBERSHIP_REQUIRED")) {
      return json({ code: "ACTIVE_MEMBERSHIP_REQUIRED" }, 403);
    }
    if (message.includes("ORGANIZATION_RENAME_FORBIDDEN")) {
      return json({ code: "ORGANIZATION_RENAME_FORBIDDEN" }, 403);
    }
    if (message.includes("INVALID")) {
      return json({ code: "WORKSPACE_SETTINGS_VALUES_INVALID" }, 400);
    }
    return json({ code: "WORKSPACE_SETTINGS_SAVE_UNAVAILABLE" }, 503);
  }
}
