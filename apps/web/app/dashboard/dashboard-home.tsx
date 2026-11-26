"use client";

import Link from "next/link";
import React from "react";
import { useEffect, useState } from "react";

import { ApplicationShell } from "../application-shell";
import { projectDisplayName } from "../projects/project-ui-model";
import type { ServerWorkspaceSession } from "../../src/lib/auth/server-workspace-access";
import { dashboardAccessFromProjectResponse, initialDashboardAccess, type DashboardAccess } from "./dashboard-state";

type DashboardProject = Readonly<{ id: string; name: string; milestone: string }>;
type ProjectPage = Readonly<{ projects: readonly Record<string, unknown>[]; nextCursor?: unknown }>;

export function DashboardHome({ session }: Readonly<{ session: ServerWorkspaceSession }>) {
  const [access, setAccess] = useState<DashboardAccess>(() => initialDashboardAccess(session.access));
  const [projects, setProjects] = useState<readonly DashboardProject[]>([]);
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => {
    if (session.access === "PUBLIC" || session.access === "SIGNED_IN_NO_WORKSPACE") return;
    const controller = new AbortController();
    async function loadWorkspace() {
      try {
        const response = await fetch("/api/projects?limit=100", {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        const body: unknown = await response.json();
        if (controller.signal.aborted) return;
        const nextAccess = dashboardAccessFromProjectResponse(response.status, body);
        if (nextAccess === "MEMBER") {
          const page = body as ProjectPage;
          setProjects(page.projects.map((row) => ({
            id: String(row.id),
            name: projectDisplayName({
              clientName: typeof row.clientName === "string" ? row.clientName : typeof row.client_name === "string" ? row.client_name : null,
              name: typeof row.name === "string" ? row.name : "Untitled project",
            }),
            milestone: String(row.current_milestone ?? row.currentMilestone ?? "details_complete"),
          })));
          setHasMore(Boolean(page.nextCursor));
        }
        setAccess(nextAccess);
      } catch {
        if (!controller.signal.aborted) setAccess("ERROR");
      }
    }
    void loadWorkspace();
    return () => controller.abort();
  }, [session.access]);

  const member = access === "MEMBER";
  const shellAccess = access === "MEMBER" ? "MEMBER" : access === "NO_WORKSPACE" ? "SIGNED_IN_NO_WORKSPACE" : access === "PUBLIC" ? "PUBLIC" : "SESSION_PENDING";
  const createHref = member ? "/projects/new" : access === "NO_WORKSPACE" ? "/onboarding" : "/login?next=%2Fprojects%2Fnew";
  const createLabel = member ? "New Project" : access === "PUBLIC" ? "Sign in to create" : access === "NO_WORKSPACE" ? "Create workspace" : "Checking workspace…";
  const pipeline = member && !hasMore ? [
    projects.filter((project) => project.milestone === "details_complete" || project.milestone === "codes_ready").length,
    projects.filter((project) => project.milestone === "survey_complete" || project.milestone === "concept_selected" || project.milestone === "pricing_frozen").length,
    projects.filter((project) => project.milestone === "proposal_published").length,
    projects.filter((project) => project.milestone === "agreement_executed" || project.milestone === "handoff_released").length,
  ] : null;

  return (
    <ApplicationShell active="dashboard" organizationName="SignFlow" organizationRole={member ? "member" : "read only"} breadcrumb={["Home"]} access={shellAccess} accountIdentity={session.account} signInNext="/dashboard">
      <main className="product-page dashboard-page">
        <header className="product-heading">
          <div><span className="product-kicker">Workspace overview</span><h1>Welcome back{session.account?.name ? `, ${session.account.name.split(" ")[0]}` : ""}</h1><p>Keep projects moving from opportunity to production handoff.</p></div>
          {access !== "ERROR" ? <Link className="button primary" href={createHref} aria-disabled={access === "PENDING"} onClick={access === "PENDING" ? (event) => event.preventDefault() : undefined}>{createLabel}</Link> : null}
        </header>

        {access !== "MEMBER" ? <section className="review-banner" aria-label="Workspace access" role={access === "ERROR" ? "alert" : "status"}><span className="review-banner-icon">↗</span><div><strong>{access === "PUBLIC" ? "Connect your workspace to see live operating metrics." : access === "NO_WORKSPACE" ? "No workspace yet." : access === "ERROR" ? "Workspace could not be loaded." : "Checking workspace access…"}</strong><p>{access === "PUBLIC" ? "Sign in to load your workspace." : access === "NO_WORKSPACE" ? "Create a workspace to save projects." : access === "ERROR" ? "Reload the page to retry." : "Your projects will appear after access is confirmed."}</p></div>{access === "PUBLIC" || access === "NO_WORKSPACE" ? <Link className="button secondary" href={access === "PUBLIC" ? "/login?next=%2Fdashboard" : "/onboarding"}>{access === "PUBLIC" ? "Sign in" : "Create workspace"}</Link> : null}</section> : null}

        <section className="metric-grid" aria-label="Key performance indicators">
          {([['Total Projects',member ? `${projects.length}${hasMore ? '+' : ''}` : '—','Projects in your workspace'],['Mockups Generated','—','Accepted render versions'],['Revenue Generated','—','Executed agreements'],['Win Rate','—','Won projects / decided']] as const).map(([label,value,detail], index) => <article className="metric-card" key={label}><span className={`metric-icon metric-icon-${index + 1}`} aria-hidden="true">{['□','✦','$','↗'][index]}</span><div><small>{label}</small><strong>{value}</strong><p>{detail}</p></div></article>)}
        </section>

        <section className="quick-actions" aria-labelledby="quick-actions-title"><div className="section-heading"><div><h2 id="quick-actions-title">Quick actions</h2><p>Start from the work you need to complete.</p></div></div><div className="quick-action-grid"><Link href={member ? "/projects/new" : createHref}><span className="action-glyph">＋</span><span><strong>New Project</strong><small>Create manually or link an Opportunity later</small></span><b>→</b></Link><Link href="/projects"><span className="action-glyph">⌁</span><span><strong>Start Survey</strong><small>Open a project and capture site evidence</small></span><b>→</b></Link><Link href="/projects"><span className="action-glyph">✦</span><span><strong>Generate Mockup</strong><small>Continue from a measured storefront photo</small></span><b>→</b></Link></div></section>

        <div className="dashboard-columns"><section className="product-panel recent-projects"><div className="section-heading"><div><h2>Recent Projects</h2><p>Your latest active work.</p></div><Link href="/projects">View all</Link></div>{member && projects.length ? <ul>{projects.slice(0, 3).map((project) => <li key={project.id}><Link href={`/projects/${encodeURIComponent(project.id)}`}>{project.name}</Link></li>)}</ul> : <EmptyPanel title={access === "PENDING" ? "Checking workspace" : access === "ERROR" ? "Projects unavailable" : "No live projects available"} detail={member ? "Create your first Project to begin the delivery workflow." : access === "PUBLIC" ? "Sign in to load Projects from your workspace." : "Projects appear after workspace access is confirmed."} actionHref={member ? "/projects/new" : access === "PUBLIC" ? "/login?next=%2Fdashboard" : access === "NO_WORKSPACE" ? "/onboarding" : undefined} actionLabel={member ? "Create Project" : access === "PUBLIC" ? "Sign in" : access === "NO_WORKSPACE" ? "Create workspace" : undefined} />}</section><section className="product-panel pipeline-panel"><div className="section-heading"><div><h2>Pipeline</h2><p>Projects by current milestone.</p></div></div><div className="pipeline-bar" aria-label="Project pipeline"><span /><span /><span /><span /></div>{['Needs survey','In progress','Proposal','Executed'].map((label, index) => <div className="pipeline-row" key={label}><span className="pipeline-dot" /><span>{label}</span><strong>{pipeline ? pipeline[index] : '—'}</strong></div>)}</section><section className="product-panel activity-panel"><div className="section-heading"><div><h2>Recent Activity</h2><p>Versioned project events.</p></div></div><EmptyPanel title="No recent activity" detail="Project events will appear here as your team works." /></section></div>
      </main>
    </ApplicationShell>
  );
}

function EmptyPanel({ title, detail, actionHref, actionLabel }: Readonly<{ title: string; detail: string; actionHref?: string; actionLabel?: string }>) {
  return <div className="inline-empty" role="status"><span aria-hidden="true">◇</span><strong>{title}</strong><p>{detail}</p>{actionHref && actionLabel ? <Link href={actionHref}>{actionLabel} →</Link> : null}</div>;
}
