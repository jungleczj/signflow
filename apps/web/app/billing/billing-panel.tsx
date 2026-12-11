"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useEntitlements } from "../settings/use-entitlements";

type CheckoutIntent = Readonly<{
  clientToken: string;
  priceId: string;
  checkoutRef: string;
  environment: "sandbox";
  plan: string;
}>;

type PaddleCheckout = {
  Environment: { set: (environment: string) => void };
  Initialize: (options: { token: string }) => void;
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

export function BillingPanel({ member }: { member: boolean }) {
  const [intent, setIntent] = useState<CheckoutIntent | null>(null);
  const [status, setStatus] = useState("idle");
  const [portalBusy, setPortalBusy] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);
  const intentRef = useRef<CheckoutIntent | null>(null);
  intentRef.current = intent;
  const entitlements = useEntitlements(member);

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
      const paddle = await loadPaddle();
      paddle.Environment.set(current.environment);
      paddle.Initialize({ token: current.clientToken });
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

  const openPortal = useCallback(async () => {
    setPortalBusy(true);
    setPortalError(null);
    try {
      const response = await fetch("/api/billing/portal-session", {
        method: "POST",
        credentials: "same-origin",
      });
      const body = (await response.json().catch(() => ({}))) as {
        url?: string;
        code?: string;
      };
      if (!response.ok || !body.url) {
        throw new Error(body.code ?? "PORTAL_SESSION_FAILED");
      }
      // Paddle-hosted, authenticated deep link. Never cached or stored.
      window.location.assign(body.url);
    } catch (error) {
      const code =
        error instanceof Error ? error.message : "PORTAL_SESSION_FAILED";
      setPortalError(
        code === "CANCEL_LINK_UNAVAILABLE"
          ? "Your subscription's cancel link isn't available yet. Please contact support or try again after your next billing update."
          : code === "NO_ACTIVE_SUBSCRIPTION"
            ? "There is no active subscription to manage."
            : "Could not open subscription management. Please try again.",
      );
    } finally {
      setPortalBusy(false);
    }
  }, []);

  useEffect(() => {
    if (intent?.plan) void openCheckout();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent?.checkoutRef]);

  return (
    <section className="billing-panel" aria-label="Billing">
      <h1>Billing</h1>
      <p>Choose a plan. Payment is processed by Paddle in sandbox mode.</p>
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
      {entitlements.subscribed ? (
        <div style={{ marginTop: 24, borderTop: "1px solid #e5e7eb", paddingTop: 18 }}>
          <h2 style={{ fontSize: 15, marginBottom: 6 }}>Manage your subscription</h2>
          <p style={{ fontSize: 13, color: "#6b7280", marginBottom: 12 }}>
            Update payment details or cancel your subscription. Cancellation takes effect at the end of the current billing period.
          </p>
          <button type="button" onClick={() => void openPortal()} disabled={portalBusy}
            style={{ padding: "9px 15px", fontSize: 13, fontWeight: 600, cursor: portalBusy ? "not-allowed" : "pointer", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff" }}>
            {portalBusy ? "Opening…" : "Manage or cancel subscription →"}
          </button>
          {portalError ? (
            <p role="alert" style={{ marginTop: 10, fontSize: 12, color: "#dc2626" }}>{portalError}</p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
