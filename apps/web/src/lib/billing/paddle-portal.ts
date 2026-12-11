import "server-only";

import { readPaddleSandboxConfig } from "./paddle-config";

/** Paddle sandbox REST base. Never allow a live host through this module. */
export const PADDLE_SANDBOX_API_BASE = "https://api.sandbox.paddle.com";

import type {
  PortalLinks,
  PortalSessionPort,
} from "./portal-session-http";

export type { PortalLinks, PortalSessionPort };

const CUSTOMER_ID = /^ctm_[a-z\d]{26}$/;
const SUBSCRIPTION_ID = /^sub_[a-z\d]{26}$/;

function link(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.startsWith("https://"))
    throw new Error(`PADDLE_PORTAL_LINK_INVALID:${field}`);
  return value;
}

/**
 * Server-only Paddle customer portal session client. Generates an
 * authenticated deep link that lets the signed-in customer cancel or manage
 * their subscription without building a billing UI. Sessions are temporary
 * and must never be cached or sent to a browser other than as a redirect.
 */
export function createPaddlePortalSessionPort(): PortalSessionPort {
  return {
    async create({ customerId, subscriptionId }) {
      if (!CUSTOMER_ID.test(customerId))
        throw new Error("PADDLE_CUSTOMER_ID_INVALID");
      if (!SUBSCRIPTION_ID.test(subscriptionId))
        throw new Error("PADDLE_SUBSCRIPTION_ID_INVALID");

      const { apiKey } = readPaddleSandboxConfig();
      if (!apiKey) throw new Error("PADDLE_API_KEY_MISSING");

      const response = await fetch(
        `${PADDLE_SANDBOX_API_BASE}/customers/${customerId}/portal-sessions`,
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${apiKey}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({ subscription_ids: [subscriptionId] }),
          cache: "no-store",
        },
      );
      if (!response.ok) throw new Error("PADDLE_PORTAL_SESSION_FAILED");

      const body = (await response.json()) as {
        data?: {
          urls?: {
            subscriptions?: Array<{
              id?: string;
              cancel_subscription?: string;
              view_subscription?: string;
            }>;
          };
        };
      };
      const row = body.data?.urls?.subscriptions?.find(
        (item) => item?.id === subscriptionId,
      );
      if (!row) throw new Error("PADDLE_PORTAL_SUBSCRIPTION_LINK_MISSING");
      return {
        cancelSubscription: link(row.cancel_subscription, "cancel"),
        viewSubscription: link(row.view_subscription, "view"),
      };
    },
  };
}
