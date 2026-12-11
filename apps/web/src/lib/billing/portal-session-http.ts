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

/** Sandbox-only, token-free cancel link derived from the subscription id. */
function derivedCancelLink(subscriptionId: string): string | null {
  return /^sub_[a-z\d]{26}$/.test(subscriptionId)
    ? `https://sandbox-buyer-portal.paddle.com/subscriptions/${subscriptionId}/cancel`
    : null;
}

export type PortalSessionDeps = Readonly<{
  currentOrgId: () => Promise<number | null>;
  /** The caller's active subscription: id plus any stored management_urls. */
  findSubscription: (organizationId: number) => Promise<{
    subscriptionId: string;
    managementUrls: Readonly<Record<string, unknown>> | null;
  } | null>;
}>;

export async function handlePortalSession(
  deps: PortalSessionDeps,
): Promise<Response> {
  const organizationId = await deps.currentOrgId();
  if (organizationId === null)
    return json({ code: "NO_ACTIVE_WORKSPACE" }, 403);

  const subscription = await deps.findSubscription(organizationId);
  if (!subscription)
    return json({ code: "NO_ACTIVE_SUBSCRIPTION" }, 404);

  const urls = subscription.managementUrls;
  const storedCancel = httpsLink(urls?.cancel);
  // Prefer the link Paddle returned verbatim; fall back to the deterministic
  // sandbox buyer-portal URL, which redirects to the customer portal. This
  // keeps legacy subscriptions (no stored URLs) cancellable without an API key.
  const cancel =
    storedCancel ?? derivedCancelLink(subscription.subscriptionId);
  if (!cancel)
    return json({ code: "CANCEL_LINK_UNAVAILABLE" }, 404);

  const view =
    httpsLink(urls?.view_subscription) ??
    httpsLink(urls?.viewSubscription) ??
    cancel;
  return json({ url: cancel, manageUrl: view }, 200);
}
