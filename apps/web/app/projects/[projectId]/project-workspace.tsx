"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { ApplicationShell } from "../../application-shell";
import { previewWorkspace } from "../project-preview-data";
import {
  deriveProjectBlocker,
  projectMapPlacements,
  projectVisibleStages,
  type ProjectStageKey,
  type ProjectWorkspaceView,
} from "../project-ui-model";
import {
  linkProjectOpportunity,
  projectOpportunityLinkKey,
  unlinkProjectOpportunity,
} from "../../../src/lib/projects/project-link-http";

type WorkspaceScreenData = ProjectWorkspaceView &
  Readonly<{
    clientName: string;
    address: string;
    notes: string;
    maps: readonly Readonly<{ id: string; label: string; type: string }>[];
    contacts: readonly Readonly<{ name: string; role: string; email: string }>[];
    opportunityLinks: readonly Readonly<{
      id: string;
      opportunityId: string;
      businessName: string;
      role: "ORIGIN" | "RELATED";
    }>[];
  }>;

export function ProjectWorkspaceScreen({
  projectId,
  preview,
}: Readonly<{ projectId: string; preview: boolean }>) {
  const [workspace, setWorkspace] = useState<WorkspaceScreenData | null>(
    preview ? previewWorkspace : null,
  );
  const [state, setState] = useState<"LOADING" | "READY" | "PREVIEW" | "ERROR">(
    preview ? "PREVIEW" : "LOADING",
  );
  const [activeStage, setActiveStage] = useState<ProjectStageKey>("details");
  const [activeMapId, setActiveMapId] = useState("satellite");
  const [traceId, setTraceId] = useState<string | null>(null);
  const [linkState, setLinkState] = useState<
    "IDLE" | "SAVING" | "ERROR"
  >("IDLE");
  const [linkError, setLinkError] = useState<string | null>(null);

  useEffect(() => {
    if (preview) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        const body = (await response.json()) as { workspace?: unknown; traceId?: string };
        setTraceId(response.headers.get("x-trace-id") ?? body.traceId ?? null);
        if (!response.ok || !body.workspace) throw new Error();
        const normalized = workspaceFromApi(body.workspace);
        setWorkspace(normalized);
        setActiveMapId(normalized.maps[0]?.id ?? "satellite");
        setState("READY");
      } catch {
        if (!controller.signal.aborted) setState("ERROR");
      }
    }
    void load();
    return () => controller.abort();
  }, [preview, projectId]);

  const stages = useMemo(
    () => (workspace ? projectVisibleStages(workspace) : []),
    [workspace],
  );

  async function changeOpportunityLink(
    action: "LINK" | "UNLINK",
    opportunityId: string,
  ) {
    if (!workspace || preview || linkState === "SAVING") return;
    setLinkState("SAVING");
    setLinkError(null);
    try {
      const expectedVersion = workspace.project.version;
      const key = projectOpportunityLinkKey(
        action,
        workspace.project.id,
        opportunityId,
        expectedVersion,
      );
      const result =
        action === "LINK"
          ? await linkProjectOpportunity(
              workspace.project.id,
              opportunityId,
              expectedVersion,
              key,
            )
          : await unlinkProjectOpportunity(
              workspace.project.id,
              opportunityId,
              expectedVersion,
              key,
            );
      setWorkspace((current) => {
        if (!current) return current;
        const opportunityLinks =
          action === "LINK"
            ? [
                ...current.opportunityLinks,
                {
                  id: `related-${opportunityId}`,
                  opportunityId,
                  businessName: `Opportunity ${opportunityId}`,
                  role: "RELATED" as const,
                },
              ]
            : current.opportunityLinks.filter(
                (link) => link.opportunityId !== opportunityId,
              );
        return {
          ...current,
          project: { ...current.project, version: result.resultingVersion },
          opportunityLinks,
        };
      });
      setLinkState("IDLE");
    } catch (error) {
      const code = error instanceof Error ? error.message : "PROJECT_LINK_UNEXPECTED";
      setLinkError(`${code}. Refresh the Project and try again.`);
      setLinkState("ERROR");
    }
  }

  return (
    <ApplicationShell
      active="projects"
      organizationName={preview ? "Northstar Signs" : "SignFlow"}
      organizationRole={preview ? "read only" : "member"}
      breadcrumb={["Projects", workspace?.project.name ?? "Project"]}
      preview={preview}
    >
      <main className="project-page project-workspace-page">
        {state === "LOADING" ? <div className="workspace-skeleton" aria-busy="true" aria-label="Loading Project workspace"><div className="skeleton-block skeleton-title" /><div className="skeleton-block skeleton-content" /></div> : null}
        {state === "ERROR" ? <div className="operational-state error" role="alert"><strong>Project could not be loaded.</strong><span>Retry the page. Trace {traceId ?? "unavailable"}.</span></div> : null}
        {workspace ? (
          <>
            <header className="workspace-project-header">
              <div><Link className="back-link" href="/projects">← Projects</Link><h1>{workspace.project.name}</h1><p>{workspace.clientName} · {workspace.address}</p></div>
              <span className="workspace-status">Active project</span>
            </header>
            {state === "PREVIEW" ? <div className="operational-state preview" role="status"><strong>Preview workspace.</strong><span>Stage actions are visible but do not write data.</span></div> : null}

            <nav className="project-stage-nav" aria-label="Project stages">
              {stages.map((stage, index) => (
                <button
                  key={stage.key}
                  type="button"
                  className={activeStage === stage.key ? "active" : ""}
                  aria-current={activeStage === stage.key ? "step" : undefined}
                  onClick={() => setActiveStage(stage.key)}
                >
                  <span>{index + 1}</span><strong>{stage.label}</strong><small>{stage.status === "COMPLETE" ? "Complete" : stage.status === "CURRENT" ? "Current" : "Available"}</small>
                </button>
              ))}
            </nav>
            <details className="project-stage-mobile">
              <summary>
                <span>Current view</span>
                <strong>{stages.find((stage) => stage.key === activeStage)?.label}</strong>
              </summary>
              <div role="navigation" aria-label="Project stages">
                {stages.map((stage) => (
                  <button
                    key={stage.key}
                    type="button"
                    aria-current={activeStage === stage.key ? "step" : undefined}
                    onClick={() => setActiveStage(stage.key)}
                  >
                    <span><strong>{stage.label}</strong><small>{stage.status.toLocaleLowerCase("en-US")}</small></span>
                    <span aria-hidden="true">→</span>
                  </button>
                ))}
              </div>
            </details>

            <StageContent
              stage={activeStage}
              workspace={workspace}
              activeMapId={activeMapId}
              onMapChange={setActiveMapId}
              canChangeOpportunityLinks={!preview}
              linkState={linkState}
              linkError={linkError}
              onOpportunityLinkChange={changeOpportunityLink}
            />

            <section className="recent-changes" aria-labelledby="recent-changes-title">
              <div><h2 id="recent-changes-title">Recent changes</h2><p>Project activity stays inline with the work.</p></div>
              <ol><li><span className="activity-dot" /><div><strong>Project details created</strong><small>Site, contacts, maps and Sign locations are ready for Survey.</small></div><time>Today</time></li></ol>
            </section>
          </>
        ) : null}
      </main>
    </ApplicationShell>
  );
}

function StageContent({
  stage,
  workspace,
  activeMapId,
  onMapChange,
  canChangeOpportunityLinks,
  linkState,
  linkError,
  onOpportunityLinkChange,
}: Readonly<{
  stage: ProjectStageKey;
  workspace: WorkspaceScreenData;
  activeMapId: string;
  onMapChange: (mapId: string) => void;
  canChangeOpportunityLinks: boolean;
  linkState: "IDLE" | "SAVING" | "ERROR";
  linkError: string | null;
  onOpportunityLinkChange: (
    action: "LINK" | "UNLINK",
    opportunityId: string,
  ) => void;
}>) {
  if (stage === "details") {
    const placements = projectMapPlacements(workspace, activeMapId);
    return (
      <section className="workspace-detail-grid">
        <div className="workspace-detail-column">
          <article className="project-card"><div className="project-card-heading"><div><h2>Project details</h2><p>Shared context for every stage.</p></div><Link className="text-button" href={`/projects/new?copy=${workspace.project.id}`}>Edit</Link></div><dl className="detail-definition-list"><div><dt>Client</dt><dd>{workspace.clientName}</dd></div><div><dt>Project</dt><dd>{workspace.project.name}</dd></div><div><dt>Address</dt><dd>{workspace.address}</dd></div><div><dt>Notes</dt><dd>{workspace.notes || "No notes"}</dd></div></dl></article>
          <OpportunityAttribution
            workspace={workspace}
            canChange={canChangeOpportunityLinks}
            state={linkState}
            error={linkError}
            onChange={onOpportunityLinkChange}
          />
          <article className="project-card"><div className="project-card-heading"><div><h2>Contacts</h2><p>Primary and additional contacts.</p></div></div>{workspace.contacts.map((contact) => <div key={`${contact.name}-${contact.email}`} className="contact-summary"><span className="avatar">{contact.name.charAt(0)}</span><span><strong>{contact.name}</strong><small>{contact.role} · {contact.email}</small></span></div>)}</article>
        </div>
        <article className="project-card workspace-map-card">
          <div className="project-card-heading"><div><h2>Maps & Sign locations</h2><p>The same Sign can have a position on each map.</p></div></div>
          <div className="map-tabs" role="tablist">{workspace.maps.map((map) => <button key={map.id} role="tab" aria-selected={map.id === activeMapId} type="button" onClick={() => onMapChange(map.id)}>{map.label}</button>)}</div>
          <div className="workspace-map satellite-map" aria-label="Project map">{placements.map((placement, index) => <span key={placement.signId} className="map-pin with-border" style={{ left: `${placement.x * 100}%`, top: `${placement.y * 100}%`, background: index ? "#2563EB" : "#E8752B" }}>{String.fromCharCode(65 + index)}</span>)}</div>
          <ul className="map-sign-legend">{placements.map((placement) => <li key={placement.signId}><span />{placement.signName}</li>)}</ul>
        </article>
      </section>
    );
  }

  if (stage === "handoff") {
    return <section className="stage-result-panel"><div><span className="eyebrow-row"><span className="eyebrow-dot" /> Immutable release</span><h2>Production handoff</h2><p>The executed agreement, selected concept, frozen pricing and production files are packaged together.</p></div><div className="artifact-list"><span>Executed agreement</span><span>Selected concept</span><span>Frozen pricing</span><span>Production files</span></div></section>;
  }

  const blocker = deriveProjectBlocker(stage, workspace);
  const copy = {
    survey: ["Survey", "Capture site measurements, conditions and reference photos.", "Survey packet"],
    mockups: ["Mockups", "Create concepts from the approved survey context.", "Selected concept"],
    proposal: ["Proposal", "Freeze pricing, publish the proposal and collect both signatures.", "Executed agreement"],
  }[stage];
  return (
    <section className="stage-result-panel">
      <div><span className="eyebrow-row"><span className="eyebrow-dot" /> Artifact-driven workflow</span><h2>{copy[0]}</h2><p>{copy[1]}</p></div>
      {blocker ? <div className="stage-blocker" role="status"><strong>{blocker.reason}</strong><span>{blocker.action}</span><button className="button secondary" type="button">Open required result</button></div> : <div className="stage-ready"><strong>{copy[2]} is ready to begin</strong><span>Work here uses the same Project, Site, Signs and maps from Details.</span><button className="button primary" type="button">Open {copy[0].toLowerCase()} work</button></div>}
    </section>
  );
}

function OpportunityAttribution({
  workspace,
  canChange,
  state,
  error,
  onChange,
}: Readonly<{
  workspace: WorkspaceScreenData;
  canChange: boolean;
  state: "IDLE" | "SAVING" | "ERROR";
  error: string | null;
  onChange: (action: "LINK" | "UNLINK", opportunityId: string) => void;
}>) {
  const [opportunityId, setOpportunityId] = useState("");
  const origin = workspace.opportunityLinks.find((link) => link.role === "ORIGIN");
  const related = workspace.opportunityLinks.filter((link) => link.role === "RELATED");
  return (
    <article className="project-card opportunity-attribution">
      <div className="project-card-heading"><div><h2>Opportunity attribution</h2><p>Attribution only; it never changes Project capabilities.</p></div></div>
      <dl className="detail-definition-list">
        <div><dt>Created from</dt><dd>{origin ? `${origin.businessName} · ${origin.opportunityId}` : workspace.project.origin.replaceAll("_", " ").toLocaleLowerCase("en-US")}</dd></div>
        {related.map((link) => <div key={link.id}><dt>Related</dt><dd className="opportunity-link-row"><span>{link.businessName} · {link.opportunityId}</span>{canChange ? <button className="text-button" type="button" disabled={state === "SAVING"} onClick={() => onChange("UNLINK", link.opportunityId)}>Unlink</button> : null}</dd></div>)}
      </dl>
      {canChange ? <form className="opportunity-link-form" onSubmit={(event) => { event.preventDefault(); const nextId = opportunityId.trim(); if (!nextId) return; onChange("LINK", nextId); setOpportunityId(""); }}><label><span>Confirmed Opportunity ID</span><input value={opportunityId} onChange={(event) => setOpportunityId(event.target.value)} placeholder="Enter Opportunity ID" /></label><button className="button secondary" type="submit" disabled={state === "SAVING" || !opportunityId.trim()}>{state === "SAVING" ? "Saving…" : "Link"}</button></form> : <p className="read-only-note">Preview is read only.</p>}
      {error ? <p className="inline-error" role="alert">{error}</p> : null}
    </article>
  );
}

function workspaceFromApi(value: unknown): WorkspaceScreenData {
  const workspace = value as Record<string, unknown>;
  const project = workspace.project as Record<string, unknown>;
  const sites = (workspace.sites as readonly Record<string, unknown>[]) ?? [];
  const location = sites[0] ?? {};
  const maps = ((workspace.maps as readonly Record<string, unknown>[]) ?? []).map((map) => ({ id: String(map.id), label: String(map.label), type: String(map.map_type ?? map.type) }));
  const signs = ((workspace.signs as readonly Record<string, unknown>[]) ?? []).map((sign) => ({
    id: String(sign.id),
    name: String(sign.name),
    placements: ((sign.placements as readonly Record<string, unknown>[]) ?? []).map((placement) => ({ mapId: String(placement.map_id), x: Number(placement.x), y: Number(placement.y) })),
  }));
  return {
    project: {
      id: String(project.id),
      name: String(project.name),
      currentMilestone: project.current_milestone as ProjectWorkspaceView["project"]["currentMilestone"],
      version: Number(project.version),
      origin: project.origin as ProjectWorkspaceView["project"]["origin"],
    },
    clientName: String(project.client_name),
    address: [location.address_line_1, location.city, location.region, location.postal_code].filter(Boolean).join(", "),
    notes: String(project.notes ?? ""),
    maps,
    signs,
    contacts: ((workspace.contacts as readonly Record<string, unknown>[]) ?? []).map((contact) => ({ name: String(contact.name), role: String(contact.role), email: String(contact.email ?? "") })),
    opportunityLinks: ((workspace.opportunityLinks as readonly Record<string, unknown>[]) ?? []).map((link) => ({
      id: String(link.id),
      opportunityId: String(link.opportunity_id),
      businessName: String(link.business_name),
      role: link.link_role as "ORIGIN" | "RELATED",
    })),
  };
}
