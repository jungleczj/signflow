"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { broadcastEntitlementsRefresh } from "../../src/lib/billing/entitlement-refresh";
import { PlanUsageCard } from "./plan-usage-card";

type CheckoutIntent = Readonly<{
  provider?: "paddle" | "creem";
  clientToken?: string;
  priceId?: string;
  checkoutUrl?: string;
  checkoutRef: string;
  environment: "sandbox" | "live";
  plan: string;
}>;

type PaddleCheckout = {
  Environment: { set: (environment: string) => void };
  Initialize: (options: {
    token: string;
    eventCallback?: (event: { name?: string }) => void;
  }) => void;
  Checkout: {
    open: (options: {
      items: { priceId: string; quantity: number }[];
      customData: Record<string, unknown>;
      settings?: Record<string, unknown>;
    }) => void;
  };
};

declare global {
  interface Window {
    Paddle?: PaddleCheckout;
  }
}

const PADDLE_JS = "https://cdn.paddle.com/paddle/v2/paddle.js";

function loadPaddle(): Promise<PaddleCheckout> {
  if (typeof window === "undefined")
    return Promise.reject(new Error("CLIENT_ONLY"));
  if (window.Paddle) return Promise.resolve(window.Paddle);
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${PADDLE_JS}"]`,
    );
    const script = existing ?? document.createElement("script");
    script.src = PADDLE_JS;
    script.async = true;
    script.onload = () =>
      window.Paddle
        ? resolve(window.Paddle)
        : reject(new Error("PADDLE_LOAD_FAILED"));
    script.onerror = () => reject(new Error("PADDLE_LOAD_FAILED"));
    if (!existing) document.head.appendChild(script);
  });
}

/** Plans are display metadata only. Entitlements come from the verified webhook. */
const PLANS = [
  { key: "starter", name: "Starter", price: "$249/mo" },
  { key: "growth", name: "Growth", price: "$649/mo" },
  { key: "scale", name: "Scale", price: "$1,499/mo" },
] as const;

export function BillingPanel({
  member,
  canCancel = false,
}: {
  member: boolean;
  canCancel?: boolean;
}) {
  const [intent, setIntent] = useState<CheckoutIntent | null>(null);
  const [status, setStatus] = useState("idle");
  const intentRef = useRef<CheckoutIntent | null>(null);
  intentRef.current = intent;

  const prepare = useCallback(
    async (plan: string) => {
      if (!member) {
        setStatus("SIGN_IN_REQUIRED");
        return;
      }
      setStatus("preparing");
      try {
        const response = await fetch("/api/billing/checkout-intent", {
          method: "POST",
          headers: { "content-type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ plan }),
        });
        const body = await response.json();
        if (!response.ok)
          throw new Error(body.code ?? "CHECKOUT_INTENT_FAILED");
        setIntent(body as CheckoutIntent);
        setStatus("ready");
      } catch {
        setStatus("CHECKOUT_UNAVAILABLE");
      }
    },
    [member],
  );

  const openCheckout = useCallback(async () => {
    const current = intentRef.current;
    if (!current) {
      setStatus("CHECKOUT_UNAVAILABLE");
      return;
    }
    try {
      if (current.provider === "creem") {
        if (!current.checkoutUrl) throw new Error("CREEM_CHECKOUT_URL_MISSING");
        // CREEM is a hosted checkout; no provider script or client token is
        // needed, and no API key is exposed to the browser.
        window.location.assign(current.checkoutUrl);
        setStatus("checkout_open");
        return;
      }
      if (!current.clientToken || !current.priceId)
        throw new Error("PADDLE_INTENT_INCOMPLETE");
      const paddle = await loadPaddle();
      paddle.Environment.set(
        current.environment === "live" ? "production" : "sandbox",
      );
      paddle.Initialize({
        token: current.clientToken,
        eventCallback: (event) => {
          if (event?.name === "checkout.completed") {
            // Re-read server truth (no-store) in every gate rather than a
            // blind reload that can race the webhook and stay locked.
            broadcastEntitlementsRefresh(true);
          }
        },
      });
      paddle.Checkout.open({
        items: [{ priceId: current.priceId, quantity: 1 }],
        // Only the opaque server-created reference crosses the checkout
        // boundary. Organization and entitlement values never come from here.
        customData: { checkoutRef: current.checkoutRef },
        settings: { displayMode: "overlay" },
      });
      setStatus("checkout_open");
    } catch {
      setStatus("PADDLE_LOAD_FAILED");
    }
  }, []);

  useEffect(() => {
    if (intent?.plan) void openCheckout();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent?.checkoutRef]);

  return (
    <section className="billing-panel" aria-label="Billing">
      <h1>Billing</h1>
      <p>Choose a plan. Payment is processed by the active secure checkout provider.</p>
      <div className="billing-plans">
        {PLANS.map((plan) => (
          <button
            key={plan.key}
            type="button"
            onClick={() => void prepare(plan.key)}
            disabled={!member || status === "preparing"}
          >
            <strong>{plan.name}</strong>
            <span>{plan.price}</span>
          </button>
        ))}
      </div>
      <p role="status" aria-live="polite" data-status={status}>
        {status}
      </p>
      <div style={{ marginTop: 24 }}>
        <PlanUsageCard member={member} canCancel={canCancel} />
      </div>
    </section>
  );
}
