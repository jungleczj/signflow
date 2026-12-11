/**
 * Pure handler for the "Manage or cancel subscription" action.
 *
 * The cancel link is captured by the verified webhook from Paddle's
 * subscription.management_urls and stored on the subscription row. This
 * handler reads that stored link for the caller's own active subscription and
 * redirects to it — no Paddle API call and no API key required. The browser
 * never supplies a customer or subscription id, so it cannot reach another
 * org's link.
 */

function json(body: unknown, status: number): Response {
  return Response.json(body, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

function httpsLink(value: unknown): string | null {
  return typeof value === "string" && value.startsWith("https://")
    ? value
    : null;
}

export type PortalSessionDeps = Readonly<{
  currentOrgId: () => Promise<number | null>;
  /** Stored management_urls for the caller's active subscription, if any. */
  findManagementUrls: (
    organizationId: number,
  ) => Promise<Readonly<Record<string, unknown>> | null>;
}>;

export async function handlePortalSession(
  deps: PortalSessionDeps,
): Promise<Response> {
  const organizationId = await deps.currentOrgId();
  if (organizationId === null)
    return json({ code: "NO_ACTIVE_WORKSPACE" }, 403);

  const urls = await deps.findManagementUrls(organizationId);
  const cancel = httpsLink(urls?.cancel);
  if (!cancel)
    return json({ code: "CANCEL_LINK_UNAVAILABLE" }, 404);

  const view =
    httpsLink(urls?.view_subscription) ??
    httpsLink(urls?.viewSubscription) ??
    cancel;
  return json({ url: cancel, manageUrl: view }, 200);
}
