import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

const landingPageUrl =
  process.env.NEXT_PUBLIC_SIGNFLOW_LANDING_PAGE_URL ?? "http://127.0.0.1:4173/";

export type ApplicationSection = "opportunities" | "projects";

export function ApplicationShell({
  active,
  organizationName,
  organizationRole,
  opportunityCount,
  breadcrumb,
  preview,
  children,
}: Readonly<{
  active: ApplicationSection;
  organizationName: string;
  organizationRole: string;
  opportunityCount?: number;
  breadcrumb: readonly string[];
  preview: boolean;
  children: ReactNode;
}>) {
  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <a
          className="brand"
          href={landingPageUrl}
          aria-label="Back to SignFlow home"
        >
          <Image
            className="brand-mark"
            src="/brand/signflow-mark.svg"
            alt=""
            width={30}
            height={30}
            priority
          />
          <span>signflow</span>
        </a>
        <button className="org-switcher" type="button">
          <span className="avatar">{initials(organizationName)}</span>
          <span>
            <strong>{organizationName}</strong>
            <small>Active workspace</small>
          </span>
          <span aria-hidden="true">⌄</span>
        </button>
        <nav>
          <a href="#">
            <HomeIcon /> Home
          </a>
          <Link
            className={active === "opportunities" ? "active" : undefined}
            href="/opportunities"
            aria-current={active === "opportunities" ? "page" : undefined}
          >
            <SignalIcon /> Opportunities
            {opportunityCount === undefined ? null : (
              <span className="nav-count">{opportunityCount}</span>
            )}
          </Link>
          <Link
            className={active === "projects" ? "active" : undefined}
            href="/projects"
            aria-current={active === "projects" ? "page" : undefined}
          >
            <FolderIcon /> Projects
          </Link>
          <a href="#">
            <ArtworkIcon /> Artwork
          </a>
          <a href="#">
            <TemplateIcon /> Templates
          </a>
        </nav>
        <div className="sidebar-bottom">
          <a href="#">
            <HelpIcon /> Help center
          </a>
          <a href="#">
            <SettingsIcon /> Settings
          </a>
          <div className="user-row">
            <span className="avatar dark">{preview ? "P" : "U"}</span>
            <span>
              <strong>{preview ? "Preview visitor" : "Signed-in member"}</strong>
              <small>{preview ? "Read-only demo" : humanize(organizationRole)}</small>
            </span>
            <button type="button" aria-label="User menu">
              •••
            </button>
          </div>
        </div>
      </aside>

      <div className="app-column">
        <header className="topbar">
          <button className="icon-button" type="button" aria-label="Open navigation">
            <MenuIcon />
          </button>
          <div className="breadcrumb">
            {breadcrumb.map((item, index) => (
              <span key={`${item}-${index}`}>
                {index > 0 ? <span aria-hidden="true"> / </span> : null}
                {index === breadcrumb.length - 1 ? <strong>{item}</strong> : item}
              </span>
            ))}
          </div>
          <div className="topbar-actions">
            <button className="icon-button" type="button" aria-label="Search">
              <SearchIcon />
            </button>
            <button className="icon-button" type="button" aria-label="Notifications">
              <BellIcon />
              <span className="notification-dot" />
            </button>
          </div>
        </header>
        {children}
      </div>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        <a href="#">
          <HomeIcon /> <span>Home</span>
        </a>
        <Link
          className={active === "opportunities" ? "active" : undefined}
          href="/opportunities"
        >
          <SignalIcon /> <span>Opportunities</span>
        </Link>
        <Link
          className={active === "projects" ? "active" : undefined}
          href="/projects"
        >
          <FolderIcon /> <span>Projects</span>
        </Link>
        <a href="#">
          <MenuIcon /> <span>More</span>
        </a>
      </nav>
      <button className="feedback-pill" type="button">
        Feedback
      </button>
    </div>
  );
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
  return <Icon><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-5-5L5 21" /></Icon>;
}
function TemplateIcon() {
  return <Icon><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M8 3v18M8 9h13" /></Icon>;
}
function HelpIcon() {
  return <Icon><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 3.2 2.4c-.7.3-.7.8-.7 1.6M12 17h.01" /></Icon>;
}
function SettingsIcon() {
  return <Icon><circle cx="12" cy="12" r="3" /><path d="M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.4 1A8 8 0 0 0 15 6l-.4-2.6h-4L10 6a8 8 0 0 0-1.5 1L6.1 6 4 9.5 6.1 11A7 7 0 0 0 6 12c0 .3 0 .7.1 1L4 14.5 6.1 18l2.4-1A8 8 0 0 0 10 18l.5 2.6h4L15 18a8 8 0 0 0 1.5-1l2.4 1 2.1-3.5-2.1-1.5c.1-.3.1-.7.1-1Z" /></Icon>;
}
function MenuIcon() {
  return <Icon><path d="M4 7h16M4 12h16M4 17h16" /></Icon>;
}
function SearchIcon() {
  return <Icon><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></Icon>;
}
function BellIcon() {
  return <Icon><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></Icon>;
}
