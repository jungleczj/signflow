"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { ApplicationShell } from "../application-shell";
import { previewProjects } from "./project-preview-data";

type ProjectListItem = Readonly<{
  id: string;
  clientName: string;
  name: string;
  currentMilestone: string;
  address: string;
  signCount: number;
  mapCount: number;
  updatedAt: string;
}>;

export function ProjectList({ initialPreview }: Readonly<{ initialPreview: boolean }>) {
  const [items, setItems] = useState<readonly ProjectListItem[]>(
    initialPreview ? previewProjects : [],
  );
  const [state, setState] = useState<"LOADING" | "READY" | "EMPTY" | "PREVIEW" | "ERROR">(
    initialPreview ? "PREVIEW" : "LOADING",
  );
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState("ALL");
  const [traceId, setTraceId] = useState<string | null>(null);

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

  const results = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("en-US");
    return items.filter((item) => {
      const matchesQuery =
        !needle ||
        `${item.name} ${item.clientName} ${item.address}`
          .toLocaleLowerCase("en-US")
          .includes(needle);
      return matchesQuery && (stage === "ALL" || item.currentMilestone === stage);
    });
  }, [items, query, stage]);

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
                value={query}
                placeholder="Search client, project, address…"
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <label className="select-control">
              <span className="sr-only">Filter by stage</span>
              <select value={stage} onChange={(event) => setStage(event.target.value)}>
                <option value="ALL">All stages</option>
                <option value="details_complete">Details</option>
                <option value="survey_complete">Survey</option>
                <option value="concept_selected">Mockups</option>
                <option value="agreement_executed">Proposal</option>
                <option value="handoff_released">Handoff</option>
              </select>
            </label>
          </div>
          {state === "LOADING" ? (
            <div className="project-list-loading" aria-busy="true" aria-label="Loading projects">
              <span /><span /><span />
            </div>
          ) : results.length ? (
            <div className="project-table" role="list">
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
              <Link className="button secondary" href="/projects/new">New Project</Link>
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
