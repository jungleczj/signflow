"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { ApplicationShell } from "../application-shell";
import type { WorkspaceAccess } from "../../src/lib/auth/workspace-access";
import type { AccountIdentity } from "../../src/lib/auth/account-presentation";
import { projectDisplayName } from "./project-ui-model";
import { ProjectFieldIcon } from "./project-field-icon";
import { projectAssetVariantUrl } from "../../src/lib/projects/project-asset-url";
import { subscribeProjectArtifactChanges } from "../../src/lib/projects/project-artifacts-events";
import {
  filterAndSortProjects,
  formatProjectCreatedAt,
  formatProjectRecency,
  normalizeProjectListControls,
  projectFilterStatus,
  projectStatusPresentation,
  projectStatusInputFromRow,
  type ProjectListItem,
} from "./project-list-model";

export function ProjectList({
  access,
  accountIdentity,
  roleLabel,
}: Readonly<{
  access: WorkspaceAccess;
  accountIdentity: AccountIdentity | null;
  roleLabel?: string;
}>) {
  const [resolvedAccess, setResolvedAccess] = useState(access);
  const canLoadTenantData =
    resolvedAccess === "SESSION_PENDING" || resolvedAccess === "MEMBER";
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [items, setItems] = useState<readonly ProjectListItem[]>([]);
  const [state, setState] = useState<
    "LOADING" | "READY" | "EMPTY" | "AUTH_REQUIRED" | "ERROR"
  >(canLoadTenantData ? "LOADING" : "AUTH_REQUIRED");
  const [traceId, setTraceId] = useState<string | null>(null);
  const [refreshRevision, setRefreshRevision] = useState(0);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [surveyMenuOpen, setSurveyMenuOpen] = useState(false);
  const controls = normalizeProjectListControls({
    view: searchParams.get("view"),
    stage: searchParams.get("stage"),
    sort: searchParams.get("sort"),
    query: searchParams.get("query"),
  });

  useEffect(() => {
    const refreshOnFocus = () => setRefreshRevision((revision) => revision + 1);
    return subscribeProjectArtifactChanges(null, refreshOnFocus);
  }, []);

  useEffect(() => {
    if (!canLoadTenantData) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/projects?limit=100", {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        const body = (await response.json()) as {
          projects?: readonly Record<string, unknown>[];
          traceId?: string;
          code?: string;
        };
        if (controller.signal.aborted) return;
        setTraceId(response.headers.get("x-trace-id") ?? body.traceId ?? null);
        if (response.status === 401) {
          setResolvedAccess("PUBLIC");
          setState("AUTH_REQUIRED");
          return;
        }
        if (response.status === 403) {
          setResolvedAccess("SIGNED_IN_NO_WORKSPACE");
          setState("AUTH_REQUIRED");
          return;
        }
        if (!response.ok || !Array.isArray(body.projects)) throw new Error();
        const projects = body.projects.map(projectListItem);
        setResolvedAccess("MEMBER");
        setItems(projects);
        setState(projects.length ? "READY" : "EMPTY");
      } catch {
        if (!controller.signal.aborted) setState("ERROR");
      }
    }
    void load();
    return () => controller.abort();
  }, [canLoadTenantData, refreshRevision]);

  const results = filterAndSortProjects(items, controls);

  function updateControls(
    key: "view" | "stage" | "sort" | "query",
    value: string,
  ) {
    const next = new URLSearchParams(searchParams.toString());
    const defaults = { view: "list", stage: "ALL", sort: "newest", query: "" };
    if (value === defaults[key]) next.delete(key);
    else next.set(key, value);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }

  function clearFilters() {
    const next = new URLSearchParams(searchParams.toString());
    next.delete("query");
    next.delete("stage");
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }

  return (
    <ApplicationShell
      active="projects"
      organizationName="SignFlow"
      organizationRole={
        resolvedAccess === "MEMBER" ? (roleLabel ?? "member") : "read only"
      }
      breadcrumb={["Projects"]}
      access={resolvedAccess}
      accountIdentity={accountIdentity}
      signInNext="/projects"
    >
      <main className="project-page" data-testid="project-list">
        <header className="page-header project-list-header">
          <div>
            <h1>Projects</h1>
            <p>Manage your sign projects and mockups.</p>
          </div>
          <Link className="button primary" href="/projects/new">
            <ProjectFieldIcon name="plus" />
            New Project
          </Link>
        </header>

        {state === "AUTH_REQUIRED" ? (
          <div className="operational-state preview" role="status">
            <strong>
              {resolvedAccess === "SIGNED_IN_NO_WORKSPACE"
                ? "Create a workspace when you are ready to save Projects."
                : "Sign in to view real Projects."}
            </strong>
            <span>
              No sample Projects are shown when tenant data is unavailable.
            </span>
            {resolvedAccess === "SIGNED_IN_NO_WORKSPACE" ? (
              <Link className="button secondary" href="/onboarding">
                Create workspace
              </Link>
            ) : null}
          </div>
        ) : null}
        {state === "ERROR" ? (
          <div className="operational-state error" role="alert">
            <strong>Projects could not be loaded.</strong>
            <span>Retry the page. Trace {traceId ?? "unavailable"}.</span>
          </div>
        ) : null}

        <section
          className={`project-list-panel replicated-project-list is-${controls.view}`}
          aria-label="Projects"
        >
          <div className="toolbar project-toolbar">
            <label className="search-control">
              <span className="sr-only">Search projects</span>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="10.5" cy="10.5" r="7.5" />
                <path d="m16 16 5 5" />
              </svg>
              <input
                type="search"
                value={controls.query}
                placeholder="Search projects…"
                onChange={(event) =>
                  updateControls("query", event.target.value)
                }
              />
            </label>
            <label className="select-control">
              <span className="sr-only">Filter projects by status</span>
              <select
                value={controls.stage}
                onChange={(event) =>
                  updateControls("stage", event.target.value)
                }
              >
                <option value="ALL">All Status</option>
                <option value="NEEDS_SURVEY">Needs Survey</option>
                <option value="SURVEY_IN_PROGRESS">Survey in Progress</option>
                <option value="SURVEY_COMPLETE">Survey Complete</option>
                <option value="IN_DESIGN">In Design</option>
                <option value="PROPOSAL_READY">Proposal Ready</option>
                <option value="DEAL_WON">Deal Won</option>
                <option value="DEAL_LOST">Deal Lost</option>
              </select>
            </label>
            <label className="select-control">
              <span className="sr-only">Sort projects</span>
              <select
                value={controls.sort}
                onChange={(event) => updateControls("sort", event.target.value)}
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="recently-updated">Recently Updated</option>
                <option value="most-stale">Most Stale</option>
                <option value="name-asc">Name A-Z</option>
                <option value="name-desc">Name Z-A</option>
              </select>
            </label>
            <div
              className="project-view-switcher"
              role="group"
              aria-label="Project view"
            >
              <button
                type="button"
                aria-label="Grid view"
                title="Grid view"
                aria-pressed={controls.view === "grid"}
                onClick={() => {
                  setOpenMenuId(null);
                  setSurveyMenuOpen(false);
                  updateControls("view", "grid");
                }}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" />
                </svg>
              </button>
              <button
                type="button"
                aria-label="List view"
                title="List view"
                aria-pressed={controls.view === "list"}
                onClick={() => {
                  setOpenMenuId(null);
                  setSurveyMenuOpen(false);
                  updateControls("view", "list");
                }}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13" />
                </svg>
              </button>
            </div>
          </div>
          {state === "READY" && controls.view === "grid" ? (
            <div className="survey-quick-actions">
              <div>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3 6h4l2-3h6l2 3h4v14H3z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
                <strong>Survey Workflow Quick Actions:</strong>
                <span>Open survey tools for the current active project</span>
              </div>
              <div className="survey-quick-menu-wrap">
                <button
                  className="survey-quick-button"
                  type="button"
                  aria-expanded={surveyMenuOpen}
                  onClick={() => setSurveyMenuOpen((value) => !value)}
                >
                  Site Survey Actions <span aria-hidden="true">⌄</span>
                </button>
                {surveyMenuOpen && results[0] ? (
                  <div className="survey-quick-menu" role="menu">
                    <Link
                      role="menuitem"
                      href={`/projects/${results[0].id}?stage=survey`}
                    >
                      View Survey Results
                    </Link>
                    <Link
                      role="menuitem"
                      href={`/projects/${results[0].id}?stage=survey`}
                    >
                      Edit Survey
                    </Link>
                    <Link
                      role="menuitem"
                      href={`/projects/${results[0].id}?stage=survey`}
                    >
                      Edit Survey Checklist
                    </Link>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
          {state === "LOADING" ? (
            <div
              className="project-list-loading"
              aria-busy="true"
              aria-label="Loading project list"
            >
              <span />
              <span />
              <span />
            </div>
          ) : results.length ? (
            controls.view === "grid" ? (
              <div className="project-card-grid" role="list">
                {results.map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    menuOpen={openMenuId === project.id}
                    onMenuToggle={() =>
                      setOpenMenuId((value) =>
                        value === project.id ? null : project.id,
                      )
                    }
                    onStatusFilter={() =>
                      updateControls("stage", projectFilterStatus(project))
                    }
                  />
                ))}
              </div>
            ) : (
              <div className="project-compact-list" role="list">
                {results.map((project) => (
                  <ProjectListRow
                    key={project.id}
                    project={project}
                    menuOpen={openMenuId === project.id}
                    onMenuToggle={() =>
                      setOpenMenuId((value) =>
                        value === project.id ? null : project.id,
                      )
                    }
                    onStatusFilter={() =>
                      updateControls("stage", projectFilterStatus(project))
                    }
                  />
                ))}
              </div>
            )
          ) : (
            <div className="empty-state project-empty" role="status">
              <h2>
                {items.length
                  ? "No projects match these filters"
                  : "No projects yet"}
              </h2>
              <p>
                {items.length
                  ? "Clear a filter or search another client."
                  : "Create a Project manually or convert a confirmed Opportunity."}
              </p>
              <div className="empty-state-actions">
                {items.length ? (
                  <button
                    className="button secondary"
                    type="button"
                    onClick={clearFilters}
                  >
                    Clear filters
                  </button>
                ) : null}
                {state !== "AUTH_REQUIRED" ? (
                  <Link className="button secondary" href="/projects/new">
                    New Project
                  </Link>
                ) : null}
              </div>
            </div>
          )}
        </section>
      </main>
    </ApplicationShell>
  );
}

function ProjectCard({
  project,
  menuOpen,
  onMenuToggle,
  onStatusFilter,
}: Readonly<{
  project: ProjectListItem;
  menuOpen: boolean;
  onMenuToggle: () => void;
  onStatusFilter: () => void;
}>) {
  const status = projectStatusPresentation(
    project.currentMilestone,
    project.dealOutcome,
    project.surveyStatus,
    project.hasCurrentMockup,
  );
  const recency = formatProjectRecency(project.updatedAt);
  const createdAt = formatProjectCreatedAt(project.createdAt);
  return (
    <article className="replicated-project-card" role="listitem">
      {project.recentMockups?.length ? (
        <div className="project-card-mockups">
          <span className="sr-only">Recent Mockups</span>
          <div className="project-card-mockup-row">
            {project.recentMockups.slice(0, 3).map((thumbnail, index) => (
              <Link
                key={thumbnail.hash}
                href={`/projects/${project.id}?stage=mockups`}
                aria-label={`Open recent mockup ${index + 1} for ${project.name}`}
                title="Open recent mockup"
              >
                <Image
                  src={
                    index === 0
                      ? projectAssetVariantUrl(thumbnail.url, "display")
                      : thumbnail.url
                  }
                  alt=""
                  width={index === 0 ? 640 : 128}
                  height={index === 0 ? 360 : 96}
                  unoptimized
                />
              </Link>
            ))}
            {(project.recentMockupCount ?? project.recentMockups.length) > 3 ? (
              <Link
                className="project-card-mockup-more"
                href={`/projects/${project.id}?stage=mockups`}
              >
                +more
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
      <div className="project-card-topline">
        <h2>{project.name}</h2>
        <ProjectActionMenu
          project={project}
          open={menuOpen}
          onToggle={onMenuToggle}
        />
      </div>
      <div className="project-card-location">
        <span className="sr-only">Location</span>
        <ProjectFieldIcon name="pin" />
        <p>{project.address || "Location not added"}</p>
      </div>
      <div className="project-card-controls">
        <button
          className={`project-status-badge is-${status.tone}`}
          type="button"
          title={`Filter by ${status.label}`}
          onClick={onStatusFilter}
        >
          {status.label} <span aria-hidden="true">⌄</span>
        </button>
        <span className={`project-recency is-${recency.tone}`}>
          <span aria-hidden="true">◷</span> Updated {recency.label}
        </span>
      </div>
      <div className="project-card-footer">
        <span className="project-created-at">{createdAt}</span>
        <Link className="project-open-button" href={`/projects/${project.id}`}>
          View Project <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}

function ProjectListRow({
  project,
  menuOpen,
  onMenuToggle,
  onStatusFilter,
}: Readonly<{
  project: ProjectListItem;
  menuOpen: boolean;
  onMenuToggle: () => void;
  onStatusFilter: () => void;
}>) {
  const status = projectStatusPresentation(
    project.currentMilestone,
    project.dealOutcome,
    project.surveyStatus,
    project.hasCurrentMockup,
  );
  const recency = formatProjectRecency(project.updatedAt);
  const createdAt = formatProjectCreatedAt(project.createdAt);
  return (
    <article className="replicated-project-row" role="listitem">
      {project.recentMockups?.[0] ? (
        <Image
          className="project-row-thumbnail"
          src={project.recentMockups[0].url}
          alt=""
          width={88}
          height={66}
          unoptimized
        />
      ) : null}
      <div className="project-row-content">
        <div className="project-row-titleline">
          <h2>
            <Link href={`/projects/${project.id}`}>{project.name}</Link>
          </h2>
          <button
            className={`project-status-badge is-${status.tone}`}
            type="button"
            title={`Filter by ${status.label}`}
            onClick={onStatusFilter}
          >
            {status.label} <span aria-hidden="true">⌄</span>
          </button>
        </div>
        <div className="project-row-details">
          <span>{project.address || "Location not added"}</span>
          <span className="project-created-at">{createdAt}</span>
          <span className={`project-recency is-${recency.tone}`}>
            <span aria-hidden="true">◷</span> {recency.label}
          </span>
        </div>
      </div>
      <ProjectActionMenu
        project={project}
        open={menuOpen}
        onToggle={onMenuToggle}
      />
    </article>
  );
}

function ProjectActionMenu({
  project,
  open,
  onToggle,
}: Readonly<{
  project: ProjectListItem;
  open: boolean;
  onToggle: () => void;
}>) {
  return (
    <div className="project-action-wrap">
      <button
        className="project-kebab"
        type="button"
        aria-label={`Actions for ${project.name}`}
        aria-expanded={open}
        onClick={onToggle}
      >
        <span aria-hidden="true">⋮</span>
      </button>
      {open ? (
        <div className="project-action-menu" role="menu">
          <Link role="menuitem" href={`/projects/${project.id}`}>
            Open Project
          </Link>
          <Link role="menuitem" href={`/projects/${project.id}?stage=details`}>
            Edit Project
          </Link>
          <button
            role="menuitem"
            type="button"
            disabled
            title="Deletion is unavailable until a reviewed delete command exists."
          >
            Delete Project
          </button>
        </div>
      ) : null}
    </div>
  );
}

function projectListItem(value: Record<string, unknown>): ProjectListItem {
  const updatedAt = String(value.updated_at ?? value.updatedAt ?? "");
  const clientName = String(value.clientName ?? value.client_name ?? "");
  const name = String(value.name ?? "Untitled project");
  return {
    id: String(value.id),
    clientName,
    name: projectDisplayName({ clientName, name }),
    ...projectStatusInputFromRow(value),
    recentMockups: parseRecentMockups(value, String(value.id)),
    recentMockupCount: Number(
      value.recent_mockup_count ?? value.recentMockupCount ?? 0,
    ),
    address: [value.address_line_1, value.city, value.region, value.postal_code]
      .filter(Boolean)
      .join(", "),
    signCount: Number(value.sign_count ?? value.signCount ?? 0),
    mapCount: Number(value.map_count ?? value.mapCount ?? 0),
    createdAt: String(value.created_at ?? value.createdAt ?? updatedAt),
    updatedAt,
  };
}

function parseRecentMockups(
  value: Record<string, unknown>,
  projectId: string,
): readonly { hash: string; url: string }[] {
  const raw = value.recent_mockups ?? value.recentMockups;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((candidate) => {
    if (typeof candidate !== "object" || candidate === null) return [];
    const hash = String(
      (candidate as Record<string, unknown>).hash ??
        (candidate as Record<string, unknown>).contentHash ??
        "",
    );
    if (!/^[0-9a-f]{64}$/.test(hash)) return [];
    return [{
      hash,
      url: `/api/projects/${encodeURIComponent(projectId)}/assets/${hash}?variant=thumbnail`,
    }];
  }).slice(0, 3);
}
