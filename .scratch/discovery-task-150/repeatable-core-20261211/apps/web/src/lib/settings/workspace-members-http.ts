export type SeatCapacity = Readonly<{
  allowed: boolean;
  used: number;
  quota: number;
}>;

export type WorkspaceMembersDependencies = Readonly<{
  verifiedActorUserId(): Promise<string | null>;
  changeRole(targetUserId: string, role: string): Promise<unknown>;
  removeMember(targetUserId: string): Promise<unknown>;
  inviteMember(input: { email: string; role: string }): Promise<unknown>;
  /**
   * Optional server-side seat pre-check. When supplied, it runs BEFORE any
   * email/account side effect so an "Invite" click on a full plan fails fast
   * with a clear SEAT_LIMIT_REACHED response. The DB RPC remains the final
   * authoritative gate. Absent on a failure => fail open to the RPC.
   */
  checkSeatCapacity?: () => Promise<SeatCapacity>;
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
  if (message.includes("SEAT_LIMIT_REACHED")) return "SEAT_LIMIT_REACHED";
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
  let body: unknown;
  try { body = await request.json(); } catch { return json({ code: "MEMBER_REQUEST_INVALID" }, 400); }
  const payload = body as Record<string, unknown>;
  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const role = typeof payload.role === "string" ? payload.role : "viewer";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !ROLES.has(role)) {
    return json({ code: "MEMBER_REQUEST_INVALID" }, 400);
  }
  if (role === "owner") return json({ code: "MEMBER_REQUEST_INVALID" }, 400);

  // Fail fast on a full plan BEFORE creating an auth account or sending mail.
  // The RPC is still the authoritative gate; this only improves the UX of the
  // "Invite" click and avoids orphaned accounts / stray emails.
  if (dependencies.checkSeatCapacity) {
    try {
      const seat = await dependencies.checkSeatCapacity();
      if (!seat.allowed) {
        return json(
          { code: "SEAT_LIMIT_REACHED", used: seat.used, quota: seat.quota },
          409,
        );
      }
    } catch {
      // Pre-check is best-effort: a billing outage must not block inviting.
      // Fall through to the RPC, which enforces the same rule authoritatively.
    }
  }

  try {
    const result = await dependencies.inviteMember({ email, role });
    return json(result, 200);
  } catch (error) {
    const code = errorCode(error);
    return json({ code }, code === "MEMBER_ACTION_FAILED" ? 503 : 400);
  }
}
