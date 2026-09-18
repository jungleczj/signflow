"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { ApplicationShell } from "../application-shell";
import {
  filterAndSortProjects,
  normalizeProjectListControls,
  type ProjectListItem,
} from "./project-list-model";
import { previewProjects } from "./project-preview-data";

export function ProjectList({ initialPreview }: Readonly<{ initialPreview: boolean }>) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [items, setItems] = useState<readonly ProjectListItem[]>(
    initialPreview ? previewProjects : [],
  );
  const [state, setState] = useState<"LOADING" | "READY" | "EMPTY" | "PREVIEW" | "ERROR">(
    initialPreview ? "PREVIEW" : "LOADING",
  );
  const [traceId, setTraceId] = useState<string | null>(null);
  const controls = normalizeProjectListControls({
    view: searchParams.get("view"),
    stage: searchParams.get("stage"),
    sort: searchParams.get("sort"),
    query: searchParams.get("query"),
  });

  useEffect(() => {
    if (initialPreview) return;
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
        };
        setTraceId(response.headers.get("x-trace-id") ?? body.traceId ?? null);
        if (!response.ok || !Array.isArray(body.projects)) throw new Error();
        const projects = body.projects.map(projectListItem);
        setItems(projects);
        setState(projects.length ? "READY" : "EMPTY");
      } catch {
        if (!controller.signal.aborted) setState("ERROR");
      }
    }
    void load();
    return () => controller.abort();
  }, [initialPreview]);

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
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  function clearFilters() {
    const next = new URLSearchParams(searchParams.toString());
    next.delete("query");
    next.delete("stage");
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  return (
    <ApplicationShell
      active="projects"
      organizationName={initialPreview ? "Northstar Signs" : "SignFlow"}
      organizationRole={initialPreview ? "read only" : "member"}
      breadcrumb={["Projects"]}
      preview={initialPreview}
    >
      <main className="project-page" data-testid="project-list">
        <header className="page-header">
          <div>
            <div className="eyebrow-row"><span className="eyebrow-dot" /> Project workspace</div>
            <h1>Projects</h1>
            <p>Move confirmed work from site context to production handoff.</p>
          </div>
          <Link className="button primary" href="/projects/new">New Project</Link>
        </header>

        {state === "PREVIEW" ? (
          <div className="operational-state preview" role="status">
            <strong>Preview workspace.</strong>
            <span>Browse the accepted Project flow; changes are not saved.</span>
          </div>
        ) : null}
        {state === "ERROR" ? (
          <div className="operational-state error" role="alert">
            <strong>Projects could not be loaded.</strong>
            <span>Retry the page. Trace {traceId ?? "unavailable"}.</span>
          </div>
        ) : null}

        <section className="project-list-panel" aria-label="Projects">
          <div className="toolbar project-toolbar">
            <label className="search-control">
              <span className="sr-only">Search projects</span>
              <input
                type="search"
                value={controls.query}
                placeholder="Search client, project, address…"
                onChange={(event) => updateControls("query", event.target.value)}
              />
            </label>
            <label className="select-control">
              <span className="sr-only">Filter by stage</span>
              <select value={controls.stage} onChange={(event) => updateControls("stage", event.target.value)}>
                <option value="ALL">All stages</option>
                <option value="details_complete">Details</option>
                <option value="survey_complete">Survey</option>
                <option value="concept_selected">Mockups</option>
                <option value="agreement_executed">Proposal</option>
                <option value="handoff_released">Handoff</option>
              </select>
            </label>
            <label className="select-control">
              <span className="sr-only">Sort projects</span>
              <select value={controls.sort} onChange={(event) => updateControls("sort", event.target.value)}>
                <option value="newest">Newest updated</option>
                <option value="oldest">Oldest updated</option>
              </select>
            </label>
            <div className="project-view-switcher" role="group" aria-label="Project view">
              <button type="button" aria-pressed={controls.view === "grid"} onClick={() => updateControls("view", "grid")}>Grid</button>
              <button type="button" aria-pressed={controls.view === "list"} onClick={() => updateControls("view", "list")}>List</button>
            </div>
          </div>
          {state === "LOADING" ? (
            <div className="project-list-loading" aria-busy="true" aria-label="Loading projects">
              <span /><span /><span />
            </div>
          ) : results.length ? (
            <div className={`project-table ${controls.view === "grid" ? "project-grid" : ""}`} role="list">
              {results.map((project) => (
                <Link key={project.id} href={`/projects/${project.id}`} role="listitem" className="project-row">
                  <span className="project-row-primary"><strong>{project.name}</strong><small>{project.clientName}</small></span>
                  <span>{project.address}</span>
                  <span className="stage-chip">{milestoneLabel(project.currentMilestone)}</span>
                  <span>{project.signCount} signs · {project.mapCount} maps</span>
                  <span aria-hidden="true">→</span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="empty-state project-empty" role="status">
              <h2>{items.length ? "No projects match these filters" : "No projects yet"}</h2>
              <p>{items.length ? "Clear a filter or search another client." : "Create a Project manually or convert a confirmed Opportunity."}</p>
              <div className="empty-state-actions">
                {items.length ? <button className="button secondary" type="button" onClick={clearFilters}>Clear filters</button> : null}
                <Link className="button secondary" href="/projects/new">New Project</Link>
              </div>
            </div>
          )}
        </section>
      </main>
    </ApplicationShell>
  );
}

function projectListItem(value: Record<string, unknown>): ProjectListItem {
  return {
    id: String(value.id),
    clientName: String(value.clientName ?? value.client_name ?? "Client"),
    name: String(value.name ?? "Untitled project"),
    currentMilestone: String(value.current_milestone ?? value.currentMilestone ?? "details_complete"),
    address: [value.address_line_1, value.city, value.region, value.postal_code].filter(Boolean).join(", "),
    signCount: Number(value.sign_count ?? value.signCount ?? 0),
    mapCount: Number(value.map_count ?? value.mapCount ?? 0),
    updatedAt: String(value.updated_at ?? value.updatedAt ?? ""),
  };
}

function milestoneLabel(value: string): string {
  if (value === "handoff_released") return "Handoff";
  if (value === "agreement_executed" || value === "proposal_published" || value === "pricing_frozen") return "Proposal";
  if (value === "concept_selected") return "Mockups";
  if (value === "survey_complete") return "Survey";
  return "Details";
}
