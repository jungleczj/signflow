"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useRef, useState, type MouseEvent, type ReactNode } from "react";

import type { WorkspaceAccess } from "../src/lib/auth/workspace-access";
import type { AccountIdentity } from "../src/lib/auth/account-presentation";
import { FeedbackDialog } from "./feedback-dialog";
import { NavigationPending } from "./navigation-pending";
import { ThemeControl } from "./theme-control";
import { useSiteLanguage, type TranslationKey } from "./site-language";
import { useEntitlements } from "./settings/use-entitlements";
import { UpgradeDialogProvider } from "./upgrade-dialog-context";
import { pricingUrl } from "../src/lib/billing/upgrade-link";

/**
 * Pure decision for the paid-nav soft gate. Only a signed-in member whose
 * entitlement snapshot has finished loading and shows no active subscription
 * is gated. PUBLIC visitors and loading/subscribed members are never gated.
 */
export function shouldGatePaidNav(
  hasWorkspace: boolean,
  entitlementsLoading: boolean,
  subscribed: boolean,
): boolean {
  return hasWorkspace && !entitlementsLoading && !subscribed;
}

export type ApplicationSection =
  | "dashboard"
  | "opportunities"
  | "projects"
  | "artwork"
  | "templates"
  | "settings";

type NavigationItem = Readonly<{
  section: ApplicationSection;
  labelKey: TranslationKey;
  href: string;
  icon: "home" | "signal" | "folder" | "artwork" | "templates" | "settings";
  /** Paid feature: visible to all, but clicking opens an upgrade prompt when unsubscribed. */
  paid?: boolean;
}>;

const PRIMARY_NAVIGATION: readonly NavigationItem[] = [
  { section: "dashboard", labelKey: "navHome", href: "/dashboard", icon: "home" },
  { section: "opportunities", labelKey: "navOpportunities", href: "/opportunities", icon: "signal", paid: true },
  { section: "projects", labelKey: "navProjects", href: "/projects", icon: "folder", paid: true },
  { section: "artwork", labelKey: "navArtwork", href: "/artwork", icon: "artwork", paid: true },
  { section: "templates", labelKey: "navTemplates", href: "/proposal-templates", icon: "templates", paid: true },
];

const MOBILE_NAVIGATION: readonly NavigationItem[] = [
  PRIMARY_NAVIGATION[0],
  PRIMARY_NAVIGATION[1],
  PRIMARY_NAVIGATION[2],
  { section: "settings", labelKey: "navMore", href: "/settings", icon: "settings" },
];

export function ApplicationShell({
  active,
  organizationName,
  organizationRole,
  opportunityCount,
  breadcrumb,
  access,
  accountIdentity,
  signInNext,
  variant = "default",
  topbarContent,
  children,
}: Readonly<{
  active: ApplicationSection;
  organizationName: string;
  organizationRole: string;
  opportunityCount?: number;
  breadcrumb: readonly string[];
  access: WorkspaceAccess;
  accountIdentity: AccountIdentity | null;
  signInNext: string;
  variant?: "default" | "project-reference";
  topbarContent?: ReactNode;
  children: ReactNode;
}>) {
  const account = applicationAccountPresentation(
    access,
    signInNext,
    accountIdentity,
    organizationRole,
  );
  const { t } = useSiteLanguage();
  // Carry the page that triggered the gate so checkout returns here after
  // payment while still landing on the #pricing section.
  const pathname = usePathname();
  const hasWorkspace = access === "MEMBER";
  // Soft gate: paid nav entries stay visible for everyone, but a signed-in
  // member without an active subscription gets an upgrade prompt on click.
  // PUBLIC visitors are unaffected (useEntitlements does not load for them).
  // SESSION_PENDING is a signed-in candidate whose workspace is being
  // re-resolved client-side; every consumer treats it as a member-in-waiting.
  // Entitlements are loaded for both so the gate has real data; PUBLIC and
  // SIGNED_IN_NO_WORKSPACE visitors are never gated.
  const mayHaveWorkspace = hasWorkspace || access === "SESSION_PENDING";
  const entitlements = useEntitlements(mayHaveWorkspace);
  const paidLocked = shouldGatePaidNav(
    mayHaveWorkspace,
    entitlements.loading,
    entitlements.subscribed,
  );
  const upgradeDialogRef = useRef<HTMLDialogElement>(null);
  const openUpgradeDialog = useCallback(() => {
    upgradeDialogRef.current?.showModal();
  }, []);

  function handleNavClick(
    item: NavigationItem,
    event: MouseEvent<HTMLAnchorElement>,
  ) {
    if (item.paid && paidLocked) {
      event.preventDefault();
      openUpgradeDialog();
    }
  }

  function closeUpgradeDialog() {
    upgradeDialogRef.current?.close();
  }

  return (
    <UpgradeDialogProvider open={openUpgradeDialog}>
    <div className={`app-shell${variant === "project-reference" ? " project-reference-shell" : ""}`}>
      <aside className="sidebar" aria-label="Primary navigation">
        <Link className="brand" href="/" aria-label="Back to SignFlow home">
          <Image className="brand-mark" src="/brand/signflow-mark.svg" alt="" width={30} height={30} priority />
          <span>signflow</span>
        </Link>
        <div className="org-switcher" aria-label="Current workspace">
          <span className="avatar">{hasWorkspace ? initials(organizationName) : "SF"}</span>
          <span><strong>{hasWorkspace ? organizationName : "SignFlow"}</strong><small>{hasWorkspace ? t("workspaceActive") : access === "SESSION_PENDING" ? t("workspaceChecking") : access === "SIGNED_IN_NO_WORKSPACE" ? t("workspaceNone") : t("workspacePublic")}</small></span>
        </div>
        <nav>
          {PRIMARY_NAVIGATION.map((item) => <NavigationLink key={item.section} item={item} label={t(item.labelKey)} active={active} count={item.section === "opportunities" ? opportunityCount : undefined} onClick={(event) => handleNavClick(item, event)} />)}
        </nav>
        <div className="sidebar-bottom">
          <Link
            className={active === "settings" ? "active" : undefined}
            href="/settings"
            aria-current={active === "settings" ? "page" : undefined}
          >
            <NavigationIcon name="settings" /> {t("navSettings")} <NavigationPending />
          </Link>
          <a href="mailto:support@signflow.app">
            <HelpIcon /> {t("navHelp")}
          </a>
          <div className="user-row">
            <span className="avatar dark">{account.avatar}</span>
            <span>
              <strong>{account.label === "Public visitor" ? t("publicVisitor") : account.label}</strong>
              {account.email && account.email !== account.label ? (
                <small className="account-email">{account.email}</small>
              ) : null}
              <small>
                {account.detail === "Public visitor"
                  ? t("publicVisitor")
                  : account.detail === "Live public data"
                    ? t("livePublicData")
                    : account.detail === "No workspace yet"
                      ? t("noWorkspaceYet")
                      : account.detail === "Checking workspace"
                        ? t("workspaceChecking")
                        : account.detail}
              </small>
            </span>
            <div className="user-actions">
              {account.action ? (
                <Link className="user-action" href={account.action.href}>
                  {account.action.label === "Sign in"
                    ? t("signIn")
                    : account.action.label === "Create workspace"
                      ? t("createWorkspace")
                      : account.action.label}
                </Link>
              ) : null}
              {access !== "PUBLIC" ? (
                <form action="/auth/sign-out" method="post">
                  <button type="submit" aria-label="Sign out" title="Sign out"><Icon><path d="M10 4H5v16h5M14 8l4 4-4 4M8 12h10" /></Icon></button>
                </form>
              ) : null}
            </div>
          </div>
        </div>
      </aside>

      <div className="app-column">
        <header className={`topbar${topbarContent ? " topbar-custom" : ""}`}>
          {topbarContent ?? (
            <div className="breadcrumb">
              {breadcrumb.map((item, index) => (
                <span key={`${item}-${index}`}>
                  {index > 0 ? <span aria-hidden="true"> / </span> : null}
                  {index === breadcrumb.length - 1
                    ? <strong>{item === "Settings" ? t("navSettings") : item}</strong>
                    : item === "Settings" ? t("navSettings") : item}
                </span>
              ))}
            </div>
          )}
          <div className="topbar-actions"><ThemeControl /></div>
        </header>
        {children}
      </div>

      <FeedbackDialog />

      <dialog
        ref={upgradeDialogRef}
        className="upgrade-dialog"
        aria-labelledby="upgrade-title"
        onCancel={(event) => {
          event.preventDefault();
          closeUpgradeDialog();
        }}
      >
        <div className="upgrade-dialog-content">
          <button
            className="upgrade-dialog-close"
            type="button"
            aria-label="Close"
            onClick={closeUpgradeDialog}
          >
            ×
          </button>
          <h2 id="upgrade-title">{t("upgradeRequiredTitle")}</h2>
          <p>{t("upgradeRequiredBody")}</p>
          <div className="upgrade-dialog-actions">
            {/* Plain anchor: a same-origin absolute URL in next/link is
                intercepted as a client-side push to /#pricing, which never
                loads the served landing HTML or scrolls to the fragment. */}
            <a className="upgrade-dialog-cta" href={pricingUrl(pathname)} onClick={closeUpgradeDialog}>
              {t("upgradeCta")}
            </a>
            <button className="upgrade-dialog-later" type="button" onClick={closeUpgradeDialog}>
              {t("upgradeLater")}
            </button>
          </div>
        </div>
      </dialog>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {MOBILE_NAVIGATION.map((item) => (
          <Link
            key={item.section}
            className={active === item.section ? "active" : undefined}
            href={item.href}
            aria-current={active === item.section ? "page" : undefined}
            onClick={(event) => handleNavClick(item, event)}
          >
            <NavigationIcon name={item.icon} /> <span>{t(item.labelKey)}</span>
          </Link>
        ))}
      </nav>
    </div>
    </UpgradeDialogProvider>
  );
}

function NavigationLink({
  item,
  label,
  active,
  count,
  onClick,
}: Readonly<{
  item: NavigationItem;
  label: string;
  active: ApplicationSection;
  count?: number;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
}>) {
  return (
    <Link
      className={active === item.section ? "active" : undefined}
      href={item.href}
      aria-current={active === item.section ? "page" : undefined}
      onClick={onClick}
    >
      <NavigationIcon name={item.icon} /> {label}
      {count === undefined ? null : <span className="nav-count">{count}</span>}
      <NavigationPending />
    </Link>
  );
}

export function applicationAccountPresentation(
  access: WorkspaceAccess,
  signInNext: string,
  identity: AccountIdentity | null,
  organizationRole = "member",
): Readonly<{
  avatar: string;
  label: string;
  email: string | null;
  detail: string;
  action: Readonly<{ href: string; label: string }> | null;
}> {
  if (access === "PUBLIC") {
    return {
      avatar: "P",
      label: "Public visitor",
      email: null,
      detail: "Live public data",
      action: { href: loginHref(signInNext), label: "Sign in" },
    };
  }
  if (access === "SIGNED_IN_NO_WORKSPACE") {
    return {
      avatar: accountInitials(identity),
      label: identity?.name ?? identity?.email ?? "Signed in",
      email: identity?.email ?? null,
      detail: "No workspace yet",
      action: { href: "/onboarding", label: "Create workspace" },
    };
  }
  if (access === "SESSION_PENDING") {
    return {
      avatar: accountInitials(identity),
      label: identity?.name ?? identity?.email ?? "Signed in",
      email: identity?.email ?? null,
      detail: "Checking workspace",
      action: null,
    };
  }
  return {
    avatar: accountInitials(identity),
    label: identity?.name ?? identity?.email ?? "Signed in",
    email: identity?.email ?? null,
    detail: humanize(organizationRole),
    action: null,
  };
}

function accountInitials(identity: AccountIdentity | null): string {
  const source = identity?.name ?? identity?.email.split("@")[0] ?? "User";
  return initials(source).slice(0, 2) || "U";
}

function loginHref(next: string): string {
  return `/login?next=${encodeURIComponent(next)}`;
}

function initials(value: string): string {
  return (
    value
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "SF"
  );
}

function humanize(value: string): string {
  return value
    .split("_")
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(" ");
}

function Icon({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}
function HomeIcon() {
  return <Icon><path d="m3 11 9-8 9 8" /><path d="M5 10v10h14V10M9 20v-6h6v6" /></Icon>;
}
function SignalIcon() {
  return <Icon><path d="M12 18h.01M8.5 14.5a5 5 0 0 1 7 0M5 11a10 10 0 0 1 14 0" /></Icon>;
}
function FolderIcon() {
  return <Icon><path d="M3 6h7l2 2h9v11H3Z" /></Icon>;
}
function ArtworkIcon() {
  return <Icon><path d="M4 4h16v16H4Z" /><path d="m4 16 5-5 3 3 2-2 6 6" /><circle cx="15.5" cy="8.5" r="1.5" /></Icon>;
}
function TemplateIcon() {
  return <Icon><path d="M5 3h11l3 3v15H5Z" /><path d="M8 10h8M8 14h8M8 18h5" /></Icon>;
}
function SettingsIcon() {
  return <Icon><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3V2.8h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z" /></Icon>;
}
function HelpIcon() {
  return <Icon><circle cx="12" cy="12" r="9" /><path d="M9.8 9a2.3 2.3 0 1 1 3.6 1.9c-.8.5-1.4 1-1.4 2.1M12 17h.01" /></Icon>;
}
function NavigationIcon({ name }: Readonly<{ name: NavigationItem["icon"] }>) {
  if (name === "home") return <HomeIcon />;
  if (name === "signal") return <SignalIcon />;
  if (name === "folder") return <FolderIcon />;
  if (name === "artwork") return <ArtworkIcon />;
  if (name === "templates") return <TemplateIcon />;
  return <SettingsIcon />;
}
