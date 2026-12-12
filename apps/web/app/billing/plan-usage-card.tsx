"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { broadcastEntitlementsRefresh } from "../../src/lib/billing/entitlement-refresh";
import { pricingUrl } from "../../src/lib/billing/upgrade-link";
import styles from "../settings/workspace-settings.module.css";
import { useEntitlements } from "../settings/use-entitlements";

const FEATURES: Readonly<{ key: string; label: string }>[] = [
  { key: "opportunity_review_inbox", label: "Opportunity review" },
  { key: "client_pages", label: "Client pages" },
  { key: "e_signature", label: "E-signature" },
  { key: "priority_onboarding", label: "Priority onboarding" },
];

/** Plan & usage card, shown on the Billing page below the plan picker. */
export function PlanUsageCard({
  member,
  canCancel = false,
}: {
  member: boolean;
  canCancel?: boolean;
}) {
  const state = useEntitlements(member);
  const pathname = usePathname();
  const plansHref = pricingUrl(pathname);
  const [portalBusy, setPortalBusy] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);
  const [portalDone, setPortalDone] = useState(false);

  async function manageSubscription() {
    if (
      !canCancel ||
      portalBusy ||
      !window.confirm(
        "Cancel your subscription immediately? This cannot be undone.",
      )
    )
      return;
    setPortalBusy(true);
    setPortalError(null);
    setPortalDone(false);
    try {
      const response = await fetch("/api/billing/portal-session", {
        method: "POST",
        credentials: "same-origin",
      });
      const body = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        code?: string;
      };
      if (!response.ok || !body.ok) {
        throw new Error(body.code ?? "CANCEL_FAILED");
      }
      setPortalDone(true);
      // Re-read in this panel and broadcast so every paid gate across the app
      // re-fetches server state — no component keeps a stale entitlement.
      await state.reload();
      broadcastEntitlementsRefresh();
    } catch (error) {
      const code = error instanceof Error ? error.message : "CANCEL_FAILED";
      setPortalError(
        code === "NO_ACTIVE_SUBSCRIPTION"
          ? "There is no active subscription to cancel."
          : code.startsWith("PADDLE_")
            ? "Subscription cancellation is not configured. Please contact support."
            : "Could not cancel the subscription. Please try again.",
      );
    } finally {
      setPortalBusy(false);
    }
  }

  if (!member) return null;

  if (state.loading) {
    return (
      <section className={styles.card}>
        <div className={styles.loadingNote}>Loading plan &amp; usage…</div>
      </section>
    );
  }

  if (!state.subscribed || !state.display) {
    return (
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2>Plan &amp; usage</h2>
          <p>Subscribe to unlock your workspace quotas and features.</p>
        </div>
        <div className={styles.planTop}>
          <div>
            <div className={styles.planTopTitle}>No active plan</div>
            <div className={styles.planTopHint}>
              You are browsing with a workspace but no subscription yet.
            </div>
          </div>
          <Link className={styles.planCta} href={plansHref}>View plans</Link>
        </div>
      </section>
    );
  }

  const { planLabel, rows, features } = state.display;
  const isStarter = state.raw?.plan === "starter";
  const discoveryQuotas = state.raw?.quotas;
  const rawSignals = discoveryQuotas?.raw_signals_per_month;
  const placesEnrichments = discoveryQuotas?.places_enrichments_per_month;
  const showDiscovery =
    typeof rawSignals === "number" || typeof placesEnrichments === "number";

  return (
    <section className={styles.card}>
      <div className={styles.cardHeader}>
        <h2>Plan &amp; usage</h2>
        <p>Your current plan and live usage. Limits reset each billing cycle.</p>
      </div>
      <div className={styles.planTop}>
        <div>
          <div className={styles.planTopTitle}>Current plan</div>
          <div className={styles.planTopHint}>Quotas apply to your whole workspace.</div>
        </div>
        <span className={styles.planBadge}>{planLabel}</span>
      </div>
      <div className={styles.usageList}>
        {rows.map((row) => (
          <div className={styles.usageRow} key={row.metric}>
            <div className={styles.usageRowHead}>
              <span className={styles.usageLabel}>
                {row.label}
                {row.metric === "shop_locations" ? (
                  <span className={styles.usageLabelNote}> (customer addresses, current count)</span>
                ) : null}
              </span>
              <span className={styles.usageValue}>
                {row.unlimited ? `${row.used} / Unlimited` : `${row.used} / ${row.limit}`}
              </span>
            </div>
            {row.unlimited ? null : (
              <div className={styles.usageTrack}>
                <div
                  className={`${styles.usageFill}${row.ratio >= 0.9 ? ` ${styles.usageFillWarn}` : ""}`}
                  style={{ width: `${Math.round(row.ratio * 100)}%` }}
                />
              </div>
            )}
          </div>
        ))}
      </div>
      <div className={styles.featureList}>
        {FEATURES.map((feature) => {
          const enabled = features.has(feature.key);
          return (
            <span
              className={`${styles.featureChip} ${enabled ? styles.featureChipOn : styles.featureChipOff}`}
              key={feature.key}
            >
              {feature.label}
            </span>
          );
        })}
      </div>
      {showDiscovery ? (
        <div className={styles.discoveryQuotas}>
          <div className={styles.discoveryTitle}>Discovery allowances (included with your plan)</div>
          <div className={styles.discoveryRow}>
            <span>Raw signals / month</span>
            <span>{typeof rawSignals === "number" ? rawSignals.toLocaleString() : "—"}</span>
          </div>
          <div className={styles.discoveryRow}>
            <span>Places enrichments / month</span>
            <span>{typeof placesEnrichments === "number" ? placesEnrichments.toLocaleString() : "—"}</span>
          </div>
        </div>
      ) : null}
      {isStarter ? (
        <p className={styles.upgradeNote}>
          Growth adds client pages, online signature ceremony, priority onboarding
          and higher quotas. You can keep using signature and client pages for free
          for now, or export a PDF and sign offline. Upgrade when you need the
          higher limits.
        </p>
      ) : null}
      {canCancel && portalError ? <div className={styles.errorNote}>{portalError}</div> : null}
      {canCancel && portalDone ? <div className={styles.saveNote}>Your subscription has been canceled.</div> : null}
      <div style={{ marginTop: 14, display: "flex", gap: 18, alignItems: "center", flexWrap: "wrap" }}>
        <Link className={styles.planCta} href={plansHref}>Compare plans &amp; upgrade</Link>
        {canCancel ? (
          <button type="button" className={styles.linkButton} disabled={portalBusy}
            onClick={() => void manageSubscription()}>
            {portalBusy ? "Canceling…" : "Cancel subscription"}
          </button>
        ) : null}
      </div>
    </section>
  );
}
