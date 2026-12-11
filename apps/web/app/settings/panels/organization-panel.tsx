/* eslint-disable @next/next/no-img-element -- dynamic API/SVG assets are not optimizable by next/image */
"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { pricingUrl } from "../../../src/lib/billing/upgrade-link";
import styles from "../workspace-settings.module.css";
import { useSiteLanguage, type TranslationKey } from "../../site-language";
import { useUpgradeDialog } from "../../upgrade-dialog-context";
import type { SettingsHook } from "../settings-panel-v2";
import { useEntitlements } from "../use-entitlements";
import { UNLIMITED_SENTINEL } from "../../../src/lib/billing/entitlement-display";

const ROLES = ["admin", "sales", "estimator", "designer", "surveyor", "viewer"] as const;

function initials(name: string | null, email: string): string {
  const source = name || email.split("@")[0] || "?";
  const parts = source.trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

function formatDate(iso: string, joinedLabel: string, spanish: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${joinedLabel} ${date.toLocaleDateString(spanish ? "es-ES" : "en-US", {
    month: "short", day: "numeric", year: "numeric",
  })}`;
}

export function OrganizationPanel({
  settings,
  member,
  role,
  canManageMembers = true,
  roleLabel,
  children,
}: Readonly<{
  settings: SettingsHook;
  member: boolean;
  role?: string | null;
  canManageMembers?: boolean;
  roleLabel?: string;
  children?: ReactNode;
}>) {
  const { values, members, patch, save, saveState, loading, reload } = settings;
  const { t, language } = useSiteLanguage();
  const org = values.organization;
  const [memberBusy, setMemberBusy] = useState<string | null>(null);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [memberNotice, setMemberNotice] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<string>("viewer");
  const entitlements = useEntitlements(member);
  const pathname = usePathname();
  const openUpgradeDialog = useUpgradeDialog();
  // A free workspace is limited to the owner's single seat. The soft gate is
  // the shared upgrade dialog; the server seat check is the hard gate.
  const unsubscribedLocked =
    member && !entitlements.loading && !entitlements.subscribed;

  // Server RPC is the hard seat gate; this only disables the entry point and
  // explains why.
  const seatsQuota = entitlements.raw?.quotas?.seats;
  // Take the larger of the API usage and the members actually rendered. If the
  // entitlements payload is stale/loading, the on-screen member count still
  // reflects reality, so a full plan can never be mistaken for an open one.
  const seatsUsed = Math.max(
    entitlements.raw?.usage?.seats ?? 0,
    members.length,
  );
  const seatsLimited =
    entitlements.subscribed &&
    typeof seatsQuota === "number" &&
    seatsQuota !== UNLIMITED_SENTINEL;
  const seatsFull = seatsLimited && seatsUsed >= seatsQuota;
  const seatFullText = t("seatsFull");
  // Single source of truth for the full-seat notice. Never render the same
  // message twice (e.g. a server 409 after the persistent notice is shown).
  const visibleMemberError =
    memberError && !(seatsFull && memberError === seatFullText)
      ? memberError
      : null;

  function resolveMemberError(error: unknown, fallback: TranslationKey): string {
    const code = error instanceof Error ? error.message : "";
    if (code === "SEAT_LIMIT_REACHED") return t("seatsFull");
    return t(fallback);
  }

  async function changeRole(userId: string, role: string) {
    setMemberBusy(userId);
    setMemberError(null);
    try {
      const response = await fetch("/api/workspace-members", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ targetUserId: userId, role }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { code?: string };
        throw new Error(body.code ?? "ROLE_FAILED");
      }
      await reload();
    } catch (error) {
      setMemberError(resolveMemberError(error, "roleUpdateFailed"));
    } finally {
      setMemberBusy(null);
    }
  }

  async function removeMember(userId: string) {
    setMemberBusy(userId);
    setMemberError(null);
    try {
      const response = await fetch("/api/workspace-members", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ targetUserId: userId }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { code?: string };
        throw new Error(body.code ?? "REMOVE_FAILED");
      }
      await reload();
    } catch (error) {
      setMemberError(resolveMemberError(error, "removeFailed"));
    } finally {
      setMemberBusy(null);
    }
  }

  async function invite() {
    if (unsubscribedLocked || seatsFull) {
      openUpgradeDialog();
      return;
    }
    setMemberBusy("invite");
    setMemberError(null);
    setMemberNotice(null);
    try {
      const response = await fetch("/api/workspace-members", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { code?: string };
        throw new Error(body.code ?? "INVITE_FAILED");
      }
      // The member is added even when the invitation email could not be sent.
      // Surface that case as a notice so the owner can notify the teammate.
      const result = (await response.json().catch(() => ({}))) as {
        emailDelivery?: string;
      };
      if (result.emailDelivery === "failed")
        setMemberNotice(t("inviteEmailFailed"));
      setInviteOpen(false);
      setInviteEmail("");
      setInviteRole("viewer");
      await reload();
    } catch (error) {
      setMemberError(resolveMemberError(error, "inviteFailed"));
    } finally {
      setMemberBusy(null);
    }
  }

  return (
    <>
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2>{t("workspaceTitle")}</h2>
          <p>{t("workspaceDesc")}</p>
        </div>
        <div className={styles.fieldGrid}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>{t("organization")}</span>
            <input className={styles.input} value={org.companyName} disabled={!member || !canManageMembers || loading}
              onChange={(e) => patch((c) => ({ ...c, organization: { ...c.organization, companyName: e.target.value } }))} />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>{t("yourAccess")}</span>
            <input className={styles.input} value={member ? t("admin") : t("readOnly")} disabled readOnly />
          </label>
        </div>
      </section>

      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2>{t("organizationDetails")}</h2>
          <p>{t("organizationDetailsDesc")}</p>
        </div>
        {loading ? (
          <div className={styles.loadingNote}>{t("loadingSettings")}</div>
        ) : (
          <>
            <h3 className={styles.sectionTitle}>{t("companyInformation")}</h3>
            <p className={styles.sectionHint}>{t("companyInformationHint")}</p>
            <div className={styles.fieldGrid}>
              <label className={`${styles.field} ${styles.required}`}>
                <span className={styles.fieldLabel}>{t("companyName")}</span>
                <input className={styles.input} value={org.companyName} disabled={!member || !canManageMembers}
                  onChange={(e) => patch((c) => ({ ...c, organization: { ...c.organization, companyName: e.target.value } }))} />
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>{t("organizationEmail")}</span>
                <input className={styles.input} type="email" value={org.email} disabled={!member}
                  onChange={(e) => patch((c) => ({ ...c, organization: { ...c.organization, email: e.target.value } }))} />
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>{t("companyPhone")}</span>
                <input className={styles.input} value={org.phone} disabled={!member}
                  onChange={(e) => patch((c) => ({ ...c, organization: { ...c.organization, phone: e.target.value } }))} />
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>{t("companyAddress")}</span>
                <input className={styles.input} value={org.address} disabled={!member}
                  onChange={(e) => patch((c) => ({ ...c, organization: { ...c.organization, address: e.target.value } }))} />
              </label>
              <label className={`${styles.field} ${styles.fieldFull}`}>
                <span className={styles.fieldLabel}>{t("website")}</span>
                <input className={styles.input} value={org.website} disabled={!member}
                  onChange={(e) => patch((c) => ({ ...c, organization: { ...c.organization, website: e.target.value } }))} />
              </label>
            </div>

            <div className={styles.sectionDivider} />
            <h3 className={styles.sectionTitle}>{t("branding")}</h3>
            <p className={styles.sectionHint}>{t("brandingHint")}</p>
            <div className={styles.fieldGrid}>
              <div className={styles.field}>
                <span className={styles.fieldLabel}>{t("logo")}</span>
                <div className={styles.logoRow}>
                  <div className={styles.logoPreview}>
                    {org.logoHash ? (
                      <img src={`/api/artwork-library/asset/${org.logoHash}`} alt="Organization logo" />
                    ) : (
                      <span>{org.companyName || "Logo"}</span>
                    )}
                  </div>
                  <label className={styles.smallButton}>
                    {t("uploadLogo")}
                    <input type="file" accept="image/*" hidden disabled={!member}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const form = new FormData();
                        form.set("file", file);
                        form.set("name", `Brand logo — ${file.name}`);
                        form.set("tags", "brand,logo");
                        const res = await fetch("/api/artwork-library", { method: "POST", body: form });
                        if (res.ok) {
                          const body = (await res.json()) as { contentHash: string };
                          patch((c) => ({ ...c, organization: { ...c.organization, logoHash: body.contentHash, logoName: file.name } }));
                        }
                      }} />
                  </label>
                  {org.logoHash ? (
                    <button type="button" className={styles.smallButtonDanger} disabled={!member}
                      onClick={() => patch((c) => ({ ...c, organization: { ...c.organization, logoHash: null, logoName: null } }))}>
                      {t("remove")}
                    </button>
                  ) : null}
                </div>
              </div>
              <div className={styles.field}>
                <span className={styles.fieldLabel}>{t("brandColor")}</span>
                <div className={styles.brandRow}>
                  <label className={styles.colorSwatch} style={{ background: org.brandColor }}>
                    <input type="color" value={org.brandColor} disabled={!member}
                      onChange={(e) => patch((c) => ({ ...c, organization: { ...c.organization, brandColor: e.target.value } }))} />
                  </label>
                  <input className={styles.input} value={org.brandColor} disabled={!member}
                    onChange={(e) => patch((c) => ({ ...c, organization: { ...c.organization, brandColor: e.target.value } }))} />
                </div>
              </div>
            </div>

            <div className={styles.saveBar}>
              {saveState === "saved" ? <span className={`${styles.saveStatus} ${styles.saveOk}`}>{t("saved")}</span> : null}
              <button type="button" className={styles.primaryButton} disabled={!member || saveState === "saving"}
                onClick={() => void save()}>
                {saveState === "saving" ? t("saving") : t("saveChanges")}
              </button>
            </div>
          </>
        )}
      </section>

      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2>{t("teamAccess")}</h2>
          <p>{t("teamAccessDesc")}</p>
        </div>
        {member && role ? (
          <div className={styles.toggleHint} style={{ marginBottom: 12 }}>
            {t("yourRole")}: {roleLabel ?? role}
          </div>
        ) : null}
        <h3 className={styles.sectionTitle}>{t("teamMembers")}</h3>
        <p className={styles.sectionHint}>{t("teamMembersHint")}</p>
        {seatsFull ? (
          <div className={styles.noticeNote}>
            {t("seatsFull")}{" "}
            <Link className={styles.inlineUpgradeLink} href={pricingUrl(pathname)}>
              {t("seatsFullUpgrade")}
            </Link>
          </div>
        ) : null}
        {unsubscribedLocked ? (
          <div className={styles.noticeNote}>
            {t("inviteRequiresPlan")}{" "}
            <Link className={styles.inlineUpgradeLink} href={pricingUrl(pathname)}>
              {t("seatsFullUpgrade")}
            </Link>
          </div>
        ) : null}
        {visibleMemberError ? <div className={styles.errorNote}>{visibleMemberError}</div> : null}
        {memberNotice ? <div className={styles.noticeNote}>{memberNotice}</div> : null}
        <div className={styles.memberList}>
          {members.map((m) => {
            const isOwner = m.role === "owner";
            const isBusy = memberBusy === m.userId;
            return (
              <div key={m.id} className={styles.memberRow}>
                <div className={styles.memberAvatar}>{initials(m.displayName, m.email)}</div>
                <div className={styles.memberInfo}>
                  <div className={styles.memberName}>{m.displayName || m.email.split("@")[0]}</div>
                  <div className={styles.memberMeta}>{m.email} · {formatDate(m.joinedAt, t("joined"), language === "es")}</div>
                </div>
                {isOwner || !canManageMembers ? (
                  <span className={styles.roleBadge}>{m.role.charAt(0).toUpperCase() + m.role.slice(1)}</span>
                ) : (
                  <select className={styles.memberSelect} value={m.role} disabled={!member || isBusy}
                    onChange={(e) => void changeRole(m.userId, e.target.value)}>
                    {ROLES.map((role) => <option key={role} value={role}>{role.charAt(0).toUpperCase() + role.slice(1)}</option>)}
                  </select>
                )}
                {canManageMembers ? (
                  <button type="button" className={styles.smallButtonDanger}
                    disabled={!member || isBusy || isOwner}
                    title={isOwner ? "The owner cannot be removed" : undefined}
                    onClick={() => void removeMember(m.userId)}>
                    {t("remove")}
                  </button>
                ) : null}
              </div>
            );
          })}
          {members.length === 0 ? (
            <div className={styles.emptyNote}>{t("noTeamMembers")}</div>
          ) : null}
        </div>
        {canManageMembers ? (
          <div className={styles.inviteRow}>
            <div>
              <div className={styles.sectionTitle} style={{ marginBottom: 2 }}>{t("inviteTeamMembers")}</div>
              <div className={styles.toggleHint}>{t("inviteHint")}</div>
            </div>
            <button type="button" className={styles.addItemButton} disabled={!member}
              onClick={() => {
                // Free workspaces get the same shared upgrade dialog as every
                // other paid entry point; no invite form is ever opened.
                if (unsubscribedLocked) {
                  openUpgradeDialog();
                  return;
                }
                // Intercept at the click: a full plan must give immediate,
                // explicit feedback instead of silently doing nothing.
                if (seatsFull) {
                  // The persistent seat notice already explains this; do not
                  // stack a second, identical error banner on top of it.
                  setMemberError(null);
                  setInviteOpen(false);
                  return;
                }
                setMemberError(null);
                setInviteOpen((v) => !v);
              }}>{t("invite")}</button>
          </div>
        ) : (
          <div className={styles.toggleHint} style={{ marginTop: 12 }}>
            {t("manageMembersRestricted")}
          </div>
        )}
        {inviteOpen && canManageMembers ? (
          <div className={styles.inviteForm}>
            <input className={styles.input} type="email" placeholder={t("invitePlaceholder")}
              value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} />
            <select className={styles.select} value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
              {ROLES.map((role) => <option key={role} value={role}>{role.charAt(0).toUpperCase() + role.slice(1)}</option>)}
            </select>
            <button type="button" className={styles.primaryButton} disabled={!inviteEmail || memberBusy === "invite"}
              onClick={() => void invite()}>
              {memberBusy === "invite" ? t("sending") : t("sendInvitation")}
            </button>
          </div>
        ) : null}
      </section>

      {children}
    </>
  );
}
