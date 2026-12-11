"use client";

import { useState } from "react";

import styles from "../workspace-settings.module.css";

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
    </>
  );
}
