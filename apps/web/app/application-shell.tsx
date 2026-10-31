import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import type { WorkspaceAccess } from "../src/lib/auth/workspace-access";
import type { AccountIdentity } from "../src/lib/auth/account-presentation";
import { FeedbackDialog } from "./feedback-dialog";
import { ThemeControl } from "./theme-control";

export type ApplicationSection =
  | "dashboard"
  | "opportunities"
  | "projects"
  | "artwork"
  | "templates"
  | "settings";

type NavigationItem = Readonly<{
  section: ApplicationSection;
  label: string;
  href: string;
  icon: "home" | "signal" | "folder" | "artwork" | "templates" | "settings";
}>;

const PRIMARY_NAVIGATION: readonly NavigationItem[] = [
  { section: "dashboard", label: "Home", href: "/dashboard", icon: "home" },
  { section: "opportunities", label: "Opportunities", href: "/opportunities", icon: "signal" },
  { section: "projects", label: "Projects", href: "/projects", icon: "folder" },
  { section: "artwork", label: "Artwork", href: "/artwork", icon: "artwork" },
  { section: "templates", label: "Templates", href: "/proposal-templates", icon: "templates" },
];

const MOBILE_NAVIGATION: readonly NavigationItem[] = [
  PRIMARY_NAVIGATION[0],
  PRIMARY_NAVIGATION[1],
  PRIMARY_NAVIGATION[2],
  { section: "settings", label: "More", href: "/settings", icon: "settings" },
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
  forceLight = false,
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
  forceLight?: boolean;
  topbarContent?: ReactNode;
  children: ReactNode;
}>) {
  const account = applicationAccountPresentation(
    access,
    signInNext,
    accountIdentity,
    organizationRole,
  );
  const hasWorkspace = access === "MEMBER";
  return (
    <div className={`app-shell${variant === "project-reference" ? " project-reference-shell" : ""}${forceLight ? " force-light-theme" : ""}`}>
      <aside className="sidebar" aria-label="Primary navigation">
        {variant === "project-reference" ? (
          <div className="reference-sidebar-scroll">
            <div className="reference-sidebar-header">
              <Link className="brand" href="/" aria-label="Back to SignFlow home">
                <Image className="brand-mark" src="/brand/signflow-mark.svg" alt="" width={30} height={30} priority />
                <span>signflow</span>
              </Link>
              <ThemeControl />
            </div>
            <button className="reference-workspace" type="button" aria-label="Current workspace">
              <span className="reference-workspace-name"><strong aria-hidden="true">\</strong><span>{hasWorkspace ? organizationName : "SignFlow"}</span></span>
              <ReferenceSidebarIcon name="chevron" />
            </button>
            <nav className="reference-navigation">
              <Link href="/dashboard"><ReferenceSidebarIcon name="home" /><span>Home</span></Link>
              <div className="reference-project-navigation">
                <Link className="active" href="/projects" aria-current={active === "projects" ? "page" : undefined}><ReferenceSidebarIcon name="folder" /><span>Projects</span></Link>
                <div className="reference-project-subnav">
                  <Link href="/artwork">Work Library</Link>
                  <Link href="/proposal-templates">Proposal Templates</Link>
                </div>
              </div>
            </nav>
            <section className="reference-recent-projects" aria-labelledby="recent-projects-label">
              <h2 id="recent-projects-label">Recent Projects</h2>
              <Link className="active" href={signInNext}>{breadcrumb.length > 2 ? breadcrumb.at(-2) : breadcrumb.at(-1) ?? "Current Project"}</Link>
            </section>
            <div className="reference-sidebar-utilities">
              <Link href="/settings?tab=preferences#shortcuts"><ReferenceSidebarIcon name="keyboard" /><span>Shortcuts</span></Link>
              <Link href="/dashboard#tutorials"><ReferenceSidebarIcon name="tutorials" /><span>Tutorials</span></Link>
              <Link href="/dashboard#videos"><ReferenceSidebarIcon name="videos" /><span>Videos</span></Link>
              <form action="/auth/sign-out" method="post">
                <button className="reference-sign-out" type="submit"><ReferenceSidebarIcon name="signout" /><span>Sign out</span></button>
              </form>
            </div>
          </div>
        ) : (
          <>
            <Link className="brand" href="/" aria-label="Back to SignFlow home">
              <Image className="brand-mark" src="/brand/signflow-mark.svg" alt="" width={30} height={30} priority />
              <span>signflow</span>
            </Link>
            <div className="org-switcher" aria-label="Current workspace">
              <span className="avatar">{hasWorkspace ? initials(organizationName) : "SF"}</span>
              <span><strong>{hasWorkspace ? organizationName : "SignFlow"}</strong><small>{hasWorkspace ? "Active workspace" : access === "SESSION_PENDING" ? "Checking workspace" : access === "SIGNED_IN_NO_WORKSPACE" ? "No workspace yet" : "Public workspace"}</small></span>
            </div>
            <nav>
              {PRIMARY_NAVIGATION.map((item) => <NavigationLink key={item.section} item={item} active={active} count={item.section === "opportunities" ? opportunityCount : undefined} />)}
            </nav>
          </>
        )}
        {variant === "project-reference" ? null : (
          <div className="sidebar-bottom">
            <Link
              className={active === "settings" ? "active" : undefined}
              href="/settings"
              aria-current={active === "settings" ? "page" : undefined}
            >
              <NavigationIcon name="settings" /> Settings
            </Link>
            <a href="mailto:support@signflow.app">
              <HelpIcon /> Help & support
            </a>
            <div className="user-row">
              <span className="avatar dark">{account.avatar}</span>
              <span>
                <strong>{account.label}</strong>
                {account.email && account.email !== account.label ? (
                  <small className="account-email">{account.email}</small>
                ) : null}
                <small>{account.detail}</small>
              </span>
              {account.action ? (
                <Link className="user-action" href={account.action.href}>
                  {account.action.label}
                </Link>
              ) : null}
            </div>
          </div>
        )}
      </aside>

      <div className="app-column">
        <header className={`topbar${topbarContent ? " topbar-custom" : ""}`}>
          {topbarContent ?? (
            <>
              <div className="breadcrumb">
                {breadcrumb.map((item, index) => (
                  <span key={`${item}-${index}`}>
                    {index > 0 ? <span aria-hidden="true"> / </span> : null}
                    {index === breadcrumb.length - 1 ? <strong>{item}</strong> : item}
                  </span>
                ))}
              </div>
              <div className="topbar-actions">
                {variant === "project-reference" ? null : <ThemeControl />}
              </div>
            </>
          )}
        </header>
        {children}
      </div>

      <FeedbackDialog />

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {MOBILE_NAVIGATION.map((item) => (
          <Link
            key={item.section}
            className={active === item.section ? "active" : undefined}
            href={item.href}
            aria-current={active === item.section ? "page" : undefined}
          >
            <NavigationIcon name={item.icon} /> <span>{item.label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}

function NavigationLink({
  item,
  active,
  count,
}: Readonly<{
  item: NavigationItem;
  active: ApplicationSection;
  count?: number;
}>) {
  return (
    <Link
      className={active === item.section ? "active" : undefined}
      href={item.href}
      aria-current={active === item.section ? "page" : undefined}
    >
      <NavigationIcon name={item.icon} /> {item.label}
      {count === undefined ? null : <span className="nav-count">{count}</span>}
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

type ReferenceSidebarIconName = "home" | "folder" | "keyboard" | "tutorials" | "videos" | "signout" | "chevron";

function ReferenceSidebarIcon({ name }: Readonly<{ name: ReferenceSidebarIconName }>) {
  const path = name === "home" ? <><path d="M3.5 10.7 12 3.8l8.5 6.9" /><path d="M5.7 9.8v10h12.6v-10M9.4 19.8v-6.2h5.2v6.2" /></>
    : name === "folder" ? <path d="M3.5 6.2h6.2l2 2h8.8v10.5h-17V6.2Z" />
      : name === "keyboard" ? <><rect x="3" y="5.5" width="18" height="13" rx="2" /><path d="M6.5 9h.01M10 9h.01M13.5 9h.01M17 9h.01M6.5 12.5h.01M10 12.5h.01M13.5 12.5h.01M17 12.5h.01M8 16h8" /></>
        : name === "tutorials" ? <><path d="m2.5 9 9.5-5 9.5 5-9.5 5-9.5-5Z" /><path d="M6.5 11.2v4.4c3.3 2.1 7.7 2.1 11 0v-4.4M21.5 9v6" /></>
          : name === "videos" ? <><circle cx="12" cy="12" r="9" /><path d="m10.3 8.7 5.2 3.3-5.2 3.3V8.7Z" /></>
            : name === "signout" ? <><path d="M10 4H5v16h5M14 8l4 4-4 4M8 12h10" /></>
              : <path d="m8 10 4 4 4-4" />;
  return <svg className="reference-sidebar-icon" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={name === "tutorials" ? 1.7 : 1.75}>{path}</svg>;
}
