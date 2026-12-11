export type PortalLinks = Readonly<{
  cancelSubscription: string;
  viewSubscription: string;
}>;

export type PortalSessionPort = Readonly<{
  create: (input: {
    customerId: string;
    subscriptionId: string;
  }) => Promise<PortalLinks>;
}>;

function json(body: unknown, status: number): Response {
  return Response.json(body, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

export type PortalSessionDeps = Readonly<{
  currentOrgId: () => Promise<number | null>;
  findSubscription: (organizationId: number) => Promise<{
    customerId: string;
    subscriptionId: string;
  } | null>;
  portal: PortalSessionPort;
}>;

/**
 * Pure handler: resolves the caller's own active subscription server-side and
 * returns a Paddle-hosted link. The browser never supplies a customer or
 * subscription id, so it cannot generate a portal link for another org.
 */
export async function handlePortalSession(
  deps: PortalSessionDeps,
): Promise<Response> {
  const organizationId = await deps.currentOrgId();
  if (organizationId === null)
    return json({ code: "NO_ACTIVE_WORKSPACE" }, 403);

  const subscription = await deps.findSubscription(organizationId);
  if (!subscription)
    return json({ code: "NO_ACTIVE_SUBSCRIPTION" }, 404);

  try {
    const links = await deps.portal.create({
      customerId: subscription.customerId,
      subscriptionId: subscription.subscriptionId,
    });
    // The link is temporary and single-customer; never cache it.
    return json(
      { url: links.cancelSubscription, manageUrl: links.viewSubscription },
      200,
    );
  } catch (error) {
    const code =
      error instanceof Error ? error.message : "PORTAL_SESSION_FAILED";
    const status = code === "PADDLE_API_KEY_MISSING" ? 503 : 502;
    return json({ code }, status);
  }
}
