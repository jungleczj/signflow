/**
 * Pure handler for the "Manage or cancel subscription" action.
 *
 * Cancellation is performed server-side: the handler resolves the caller's own
 * active subscription from their organization and asks Paddle to cancel it
 * immediately through a server-only port. The API key never reaches the
 * browser, and the client cannot supply a customer or subscription id, so a
 * caller can only ever cancel their own organization's subscription.
 */

function json(body: unknown, status: number): Response {
  return Response.json(body, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

export type PortalSessionDeps = Readonly<{
  currentOrgId: () => Promise<number | null>;
  /** Cancellation is an owner-only action; clients cannot assert this themselves. */
  isOwner: () => Promise<boolean>;
  /** The caller's active subscription id, or null when none is active. */
  findSubscription: (organizationId: number) => Promise<string | null>;
  /** Immediately cancel the subscription at Paddle. Throws on failure. */
  cancelSubscription: (subscriptionId: string) => Promise<void>;
}>;

export async function handlePortalSession(
  deps: PortalSessionDeps,
): Promise<Response> {
  const organizationId = await deps.currentOrgId();
  if (organizationId === null)
    return json({ code: "NO_ACTIVE_WORKSPACE" }, 403);

  if (!(await deps.isOwner()))
    return json({ code: "OWNER_REQUIRED" }, 403);

  const subscriptionId = await deps.findSubscription(organizationId);
  if (!subscriptionId) return json({ code: "NO_ACTIVE_SUBSCRIPTION" }, 404);

  try {
    await deps.cancelSubscription(subscriptionId);
  } catch (error) {
    // Only surface structured provider codes; never leak arbitrary exception
    // text (which could contain credentials or internal detail) to the client.
    const code =
      error instanceof Error && typeof (error as Error & { code?: unknown }).code === "string"
        ? (error as Error & { code: string }).code
        : "CANCEL_FAILED";
    const status =
      code === "PADDLE_API_KEY_MISSING" ||
      code === "PADDLE_API_KEY_INVALID" ||
      code === "PADDLE_LIVE_KEY_NOT_ALLOWED" ||
      code === "PADDLE_SANDBOX_CONFIG_MISSING" ||
      code === "PADDLE_LIVE_CONFIG_MISSING" ||
      code === "CREEM_SANDBOX_CONFIG_MISSING" ||
      code === "CREEM_LIVE_CONFIG_MISSING" ||
      code.startsWith("CREEM_CANCEL_FAILED_")
        ? 503
        : 502;
    return json({ code }, status);
  }

  return json({ ok: true }, 200);
}
