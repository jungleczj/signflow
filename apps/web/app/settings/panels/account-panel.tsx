"use client";

import { useState } from "react";
import Link from "next/link";

import styles from "../workspace-settings.module.css";
import { useEntitlements } from "../use-entitlements";

export function AccountPanel({
  member,
  account,
}: Readonly<{
  member: boolean;
  account: { name: string | null; email: string } | null;
}>) {
  const [displayName, setDisplayName] = useState(account?.name ?? "");
  const [editingName, setEditingName] = useState(false);
  const [email, setEmail] = useState(account?.email ?? "");
  const [emailOpen, setEmailOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const entitlements = useEntitlements(member);

  const name = displayName || account?.email?.split("@")[0] || "Account";
  const initial = name.slice(0, 1).toUpperCase() || "?";

  async function saveProfile() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/account", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ displayName }),
      });
      if (!response.ok) throw new Error("PROFILE_FAILED");
      setEditingName(false);
      setMessage("Profile updated.");
    } catch {
      setError("Could not update your profile.");
    } finally {
      setBusy(false);
    }
  }

  async function addEmail() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/account", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!response.ok) throw new Error("EMAIL_FAILED");
      setEmailOpen(false);
      setMessage("Verification email sent. Check your inbox to confirm.");
    } catch {
      setError("Could not add the email address.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
    <section className={styles.card}>
      <div className={styles.cardHeader}>
        <h2>Profile details</h2>
        <p>Manage your identity and connected sign-in methods.</p>
      </div>
      {message ? <div className={styles.saveNote}>{message}</div> : null}
      {error ? <div className={styles.errorNote}>{error}</div> : null}

      <div className={styles.profileRow}>
        <span className={styles.profileLabel}>Profile</span>
        <div className={styles.profileValue}>
          <span className={styles.memberAvatar}>{initial}</span>
          {editingName ? (
            <input className={styles.input} value={displayName} disabled={busy}
              onChange={(e) => setDisplayName(e.target.value)} style={{ maxWidth: 280 }} />
          ) : (
            <span>{name}</span>
          )}
        </div>
        {editingName ? (
          <button type="button" className={styles.smallButton} disabled={busy || !displayName.trim()}
            onClick={() => void saveProfile()}>Save</button>
        ) : (
          <button type="button" className={styles.linkButton} disabled={!member}
            onClick={() => setEditingName(true)}>Update profile</button>
        )}
      </div>

      <div className={styles.profileRow}>
        <span className={styles.profileLabel}>Email addresses</span>
        <div className={styles.profileValue} style={{ flexDirection: "column", alignItems: "flex-start", gap: 8 }}>
          {account?.email ? (
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {account.email} <span className={styles.badgePrimary}>Primary</span>
            </span>
          ) : (
            <span style={{ color: "#9ca3af" }}>Sign in to view your email address.</span>
          )}
          {emailOpen ? (
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input className={styles.input} type="email" value={email} disabled={busy}
                onChange={(e) => setEmail(e.target.value)} style={{ maxWidth: 280 }}
                placeholder="new@email.com" />
              <button type="button" className={styles.smallButton} disabled={busy || !email.trim()}
                onClick={() => void addEmail()}>Add</button>
            </div>
          ) : (
            <button type="button" className={styles.linkButton} disabled={!member}
              onClick={() => setEmailOpen(true)}>+ Add email address</button>
          )}
        </div>
      </div>

      <div className={styles.profileRow} style={{ borderBottom: 0 }}>
        <span className={styles.profileLabel}>Connected accounts</span>
        <div className={styles.profileValue}>
          <span>Google</span>
          {account?.email ? <span style={{ color: "#6b7280" }}>· {account.email}</span> : null}
        </div>
        <button type="button" className={styles.linkButton}
          title="Connected accounts are managed by your identity provider"
          onClick={() => setMessage("Connected sign-in methods are managed by your identity provider.")}>
          Manage
        </button>
      </div>
    </section>
    <PlanUsageCard state={entitlements} member={member} />
    </>
  );
}

const FEATURES: Readonly<{ key: string; label: string }>[] = [
  { key: "opportunity_review_inbox", label: "Opportunity review" },
  { key: "client_pages", label: "Client pages" },
  { key: "e_signature", label: "E-signature" },
  { key: "priority_onboarding", label: "Priority onboarding" },
];

function PlanUsageCard({
  state,
  member,
}: Readonly<{ state: ReturnType<typeof useEntitlements>; member: boolean }>) {
  const [portalBusy, setPortalBusy] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);
  const [portalDone, setPortalDone] = useState(false);

  async function manageSubscription() {
    if (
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
      await state.reload();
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
          <Link className={styles.planCta} href="/#pricing">View plans →</Link>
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
      {portalError ? <div className={styles.errorNote}>{portalError}</div> : null}
      {portalDone ? <div className={styles.saveNote}>Your subscription has been canceled.</div> : null}
      <div style={{ marginTop: 14, display: "flex", gap: 18, alignItems: "center", flexWrap: "wrap" }}>
        <Link className={styles.planCta} href="/#pricing">Compare plans &amp; upgrade →</Link>
        <button type="button" className={styles.linkButton} disabled={portalBusy}
          onClick={() => void manageSubscription()}>
          {portalBusy ? "Canceling…" : "Cancel subscription →"}
        </button>
      </div>
    </section>
  );
}
