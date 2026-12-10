export type WorkspaceMembersDependencies = Readonly<{
  verifiedActorUserId(): Promise<string | null>;
  /** Server-authoritative paid-plan check for the actor's active workspace. */
  hasPaidSubscription(): Promise<boolean>;
  changeRole(targetUserId: string, role: string): Promise<unknown>;
  removeMember(targetUserId: string): Promise<unknown>;
  inviteMember(input: { email: string; role: string }): Promise<unknown>;
}>;

function json(body: unknown, status: number): Response {
  return Response.json(body, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

const ROLES = new Set([
  "owner", "admin", "sales", "estimator", "designer", "surveyor", "viewer",
]);

async function requirePaidPlan(
  dependencies: WorkspaceMembersDependencies,
): Promise<Response | null> {
  return (await dependencies.hasPaidSubscription())
    ? null
    : json({ code: "PAID_PLAN_REQUIRED" }, 403);
}

/**
 * Supabase Auth rejects an invite when the email is already a registered user.
 * There is no typed error code exposed in all SDK versions, so recognize the
 * known shapes: code/error_code `email_exists`, the canonical message, or the
 * invite endpoint's 422 status.
 */
export function isEmailAlreadyRegistered(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as {
    code?: unknown;
    error_code?: unknown;
    status?: unknown;
    message?: unknown;
  };
  if (e.code === "email_exists" || e.error_code === "email_exists") return true;
  if (typeof e.message === "string" && /already been registered/i.test(e.message))
    return true;
  return e.status === 422;
}

function errorCode(error: unknown): string {
  const message = error instanceof Error ? error.message : "UNKNOWN";
  if (message.includes("ADMIN_ACCESS_REQUIRED")) return "ADMIN_ACCESS_REQUIRED";
  if (message.includes("MEMBER_NOT_FOUND")) return "MEMBER_NOT_FOUND";
  if (message.includes("FORBIDDEN") || message.includes("LOCKED")) return "MEMBER_ACTION_FORBIDDEN";
  if (message.includes("INVALID")) return "MEMBER_REQUEST_INVALID";
  return "MEMBER_ACTION_FAILED";
}

export async function handleChangeRole(
  request: Request,
  dependencies: WorkspaceMembersDependencies,
): Promise<Response> {
  if (!(await dependencies.verifiedActorUserId())) {
    return json({ code: "AUTHENTICATION_REQUIRED" }, 401);
  }
  const paidPlanError = await requirePaidPlan(dependencies);
  if (paidPlanError) return paidPlanError;
  let body: unknown;
  try { body = await request.json(); } catch { return json({ code: "MEMBER_REQUEST_INVALID" }, 400); }
  const payload = body as Record<string, unknown>;
  const targetUserId = typeof payload.targetUserId === "string" ? payload.targetUserId : "";
  const role = typeof payload.role === "string" ? payload.role : "";
  if (!/^[0-9a-f-]{36}$/i.test(targetUserId) || !ROLES.has(role)) {
    return json({ code: "MEMBER_REQUEST_INVALID" }, 400);
  }
  try {
    return json(await dependencies.changeRole(targetUserId, role), 200);
  } catch (error) {
    const code = errorCode(error);
    return json({ code }, code === "MEMBER_ACTION_FAILED" ? 503 : 400);
  }
}

export async function handleRemoveMember(
  request: Request,
  dependencies: WorkspaceMembersDependencies,
): Promise<Response> {
  if (!(await dependencies.verifiedActorUserId())) {
    return json({ code: "AUTHENTICATION_REQUIRED" }, 401);
  }
  const paidPlanError = await requirePaidPlan(dependencies);
  if (paidPlanError) return paidPlanError;
  let targetUserId = "";
  try {
    const body = (await request.json()) as Record<string, unknown>;
    targetUserId = typeof body.targetUserId === "string" ? body.targetUserId : "";
  } catch { return json({ code: "MEMBER_REQUEST_INVALID" }, 400); }
  if (!/^[0-9a-f-]{36}$/i.test(targetUserId)) {
    return json({ code: "MEMBER_REQUEST_INVALID" }, 400);
  }
  try {
    return json(await dependencies.removeMember(targetUserId), 200);
  } catch (error) {
    const code = errorCode(error);
    return json({ code }, code === "MEMBER_ACTION_FAILED" ? 503 : 400);
  }
}

export async function handleInviteMember(
  request: Request,
  dependencies: WorkspaceMembersDependencies,
): Promise<Response> {
  if (!(await dependencies.verifiedActorUserId())) {
    return json({ code: "AUTHENTICATION_REQUIRED" }, 401);
  }
  const paidPlanError = await requirePaidPlan(dependencies);
  if (paidPlanError) return paidPlanError;
  let body: unknown;
  try { body = await request.json(); } catch { return json({ code: "MEMBER_REQUEST_INVALID" }, 400); }
  const payload = body as Record<string, unknown>;
  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const role = typeof payload.role === "string" ? payload.role : "viewer";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !ROLES.has(role)) {
    return json({ code: "MEMBER_REQUEST_INVALID" }, 400);
  }
  if (role === "owner") return json({ code: "MEMBER_REQUEST_INVALID" }, 400);
  try {
    const result = await dependencies.inviteMember({ email, role });
    return json(result, 200);
  } catch (error) {
    const code = errorCode(error);
    return json({ code }, code === "MEMBER_ACTION_FAILED" ? 503 : 400);
  }
}
