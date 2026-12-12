"use client";

import Link from "next/link";
import React from "react";
import { useEffect, useState, type MouseEvent } from "react";

import { ApplicationShell } from "../application-shell";
import { useUpgradeDialog } from "../upgrade-dialog-context";
import { useEntitlements } from "../settings/use-entitlements";
import { projectDisplayName } from "../projects/project-ui-model";
import { subscribeProjectArtifactChanges } from "../../src/lib/projects/project-artifacts-events";
import type { ProjectStatusInput } from "../projects/project-list-model";
import type { ServerWorkspaceSession } from "../../src/lib/auth/server-workspace-access";
import { displayRole } from "../../src/lib/auth/role-capabilities";
import {
  DASHBOARD_PIPELINE_STAGES,
  dashboardAccessFromProjectResponse,
  dashboardPipelineCounts,
  initialDashboardAccess,
  type DashboardAccess,
} from "./dashboard-state";
import {
  activityAction,
  formatMetricValue,
  formatRelativeTime,
  metricTrend,
  normalizeDashboardMetrics,
  type DashboardActivity,
  type DashboardMetricKey,
  type DashboardMetrics,
} from "../../src/lib/dashboard/dashboard-metrics";

type DashboardProject = ProjectStatusInput & Readonly<{
  id: string;
  name: string;
  address: string;
}>;
type ProjectPage = Readonly<{ projects: readonly Record<string, unknown>[]; nextCursor?: unknown }>;

const METRIC_CARDS = [
  {
    key: "totalProjects",
    label: "Total Projects",
    detail: "Projects in your workspace",
    glyph: "□",
  },
  {
    key: "mockupsGenerated",
    label: "Mockups Generated",
    detail: "Reviewed render versions",
    glyph: "✦",
  },
  {
    key: "revenueGenerated",
    label: "Revenue Generated",
    detail: "Executed agreements",
    glyph: "$",
  },
  {
    key: "winRate",
    label: "Win Rate",
    detail: "Executed / proposed projects",
    glyph: "↗",
  },
] as const satisfies readonly Readonly<{
  key: DashboardMetricKey;
  label: string;
  detail: string;
  glyph: string;
}>[];

function projectRowAddress(row: Record<string, unknown>): string {
  const text = (key: string) =>
    typeof row[key] === "string" && row[key].trim() ? String(row[key]).trim() : "";
  const city = text("city");
  const region = text("region");
  const locality = [city, region].filter(Boolean).join(", ");
  return [text("address_line_1"), locality, text("postal_code"), "USA"]
    .filter(Boolean)
    .join(", ");
}

export function DashboardHome({ session }: Readonly<{ session: ServerWorkspaceSession }>) {
  const [access, setAccess] = useState<DashboardAccess>(() => initialDashboardAccess(session.access));
  const [projects, setProjects] = useState<readonly DashboardProject[]>([]);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [refreshRevision, setRefreshRevision] = useState(0);
  const member = access === "MEMBER";
  const entitlements = useEntitlements(member);
  const paidLocked = member && !entitlements.loading && !entitlements.subscribed;

  useEffect(() => {
    if (session.access === "PUBLIC" || session.access === "SIGNED_IN_NO_WORKSPACE") return;
    return subscribeProjectArtifactChanges(null, () => setRefreshRevision((value) => value + 1));
  }, [session.access]);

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
            address: projectRowAddress(row),
            currentMilestone: String(row.current_milestone ?? row.currentMilestone ?? "details_complete"),
            surveyStatus:
              row.survey_status === "NEEDS_SURVEY" ||
              row.survey_status === "SURVEY_IN_PROGRESS" ||
              row.survey_status === "SURVEY_COMPLETE"
                ? row.survey_status
                : undefined,
            hasCurrentMockup: row.has_current_mockup === true,
            dealOutcome: row.deal_outcome === "WON" || row.deal_outcome === "LOST" ? row.deal_outcome : null,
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
  }, [session.access, refreshRevision]);

  useEffect(() => {
    if (!member) return;
    const controller = new AbortController();
    async function loadMetrics() {
      try {
        const response = await fetch("/api/dashboard/metrics?periodDays=7", {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        const body: unknown = await response.json();
        if (controller.signal.aborted || !response.ok) return;
        const candidate = (body as { metrics?: unknown }).metrics;
        setMetrics(normalizeDashboardMetrics(candidate));
      } catch {
        // KPI cards keep their neutral placeholder when metrics are unavailable.
      }
    }
    void loadMetrics();
    return () => controller.abort();
  }, [member, refreshRevision]);

  const shellAccess = access === "MEMBER" ? "MEMBER" : access === "NO_WORKSPACE" ? "SIGNED_IN_NO_WORKSPACE" : access === "PUBLIC" ? "PUBLIC" : "SESSION_PENDING";
  const createHref = member ? "/projects/new" : access === "NO_WORKSPACE" ? "/onboarding" : "/login?next=%2Fprojects%2Fnew";
  const pipeline = member && !hasMore ? dashboardPipelineCounts(projects) : null;
  const comparisonLabel = `vs previous ${metrics?.periodDays ?? 7} days`;
  const activity: readonly DashboardActivity[] = member ? metrics?.recentActivity ?? [] : [];
  const demoProjectName = projects[0]?.name ?? "Demo";

  return (
    <ApplicationShell active="dashboard" organizationName="SignFlow" organizationRole={member ? displayRole(session.role) : "read only"} breadcrumb={["Home"]} access={shellAccess} accountIdentity={session.account} signInNext="/dashboard">
      <main className="product-page dashboard-page">
        <header className="product-heading">
          <div><span className="product-kicker">Workspace overview</span><h1>Welcome back{session.account?.name ? `, ${session.account.name.split(" ")[0]}` : ""}</h1><p>Keep projects moving from opportunity to production handoff.</p></div>
        </header>

        {access !== "MEMBER" ? <section className="review-banner" aria-label="Workspace access" role={access === "ERROR" ? "alert" : "status"}><span className="review-banner-icon">↗</span><div><strong>{access === "PUBLIC" ? "Connect your workspace to see live operating metrics." : access === "NO_WORKSPACE" ? "No workspace yet." : access === "ERROR" ? "Workspace could not be loaded." : "Checking workspace access…"}</strong><p>{access === "PUBLIC" ? "Sign in to load your workspace." : access === "NO_WORKSPACE" ? "Create a workspace to save projects." : access === "ERROR" ? "Reload the page to retry." : "Your projects will appear after access is confirmed."}</p></div>{access === "PUBLIC" || access === "NO_WORKSPACE" ? <Link className="button secondary" href={access === "PUBLIC" ? "/login?next=%2Fdashboard" : "/onboarding"}>{access === "PUBLIC" ? "Sign in" : "Create workspace"}</Link> : null}</section> : null}

        <section className="metric-grid" aria-label="Key performance indicators">
          {METRIC_CARDS.map((card, index) => {
            const metric = metrics?.metrics[card.key];
            const trend = metric ? metricTrend(card.key, metric) : null;
            return (
              <article className="metric-card" key={card.key}>
                <span className={`metric-icon metric-icon-${index + 1}`} aria-hidden="true">{card.glyph}</span>
                <div className="metric-card-main">
                  <small>{card.label}</small>
                  <strong>{member && metric ? formatMetricValue(card.key, metric.value) : "—"}</strong>
                  <p>{card.detail}</p>
                </div>
                <span className={`metric-trend metric-trend-${trend?.tone ?? "neutral"}`} title={`Change ${comparisonLabel}`}>
                  {member && trend ? trend.label : "—"}
                  <small>{comparisonLabel}</small>
                </span>
              </article>
            );
          })}
        </section>

        <QuickActions createHref={createHref} demoProjectName={demoProjectName} paidLocked={paidLocked} />

        <div className="dashboard-columns">
          <section className="product-panel recent-projects">
            <div className="dashboard-panel-heading"><h2>Recent Projects</h2></div>
            {member && projects.length ? (
              <ul className="recent-project-list">
                {projects.slice(0, 3).map((project) => (
                  <li key={project.id}>
                    <Link href={`/projects/${encodeURIComponent(project.id)}`}>
                      <span className="recent-project-copy">
                        <strong>{project.name}</strong>
                        <small>{project.address}</small>
                      </span>
                      <span className="recent-project-arrow" aria-hidden="true">→</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyPanel title={access === "PENDING" ? "Checking workspace" : access === "ERROR" ? "Projects unavailable" : "No live projects available"} detail={member ? "Create your first Project to begin the delivery workflow." : access === "PUBLIC" ? "Sign in to load Projects from your workspace." : "Projects appear after workspace access is confirmed."} actionHref={member ? "/projects/new" : access === "PUBLIC" ? "/login?next=%2Fdashboard" : access === "NO_WORKSPACE" ? "/onboarding" : undefined} actionLabel={member ? "Create Project" : access === "PUBLIC" ? "Sign in" : access === "NO_WORKSPACE" ? "Create workspace" : undefined} />
            )}
          </section>

          <section className="product-panel pipeline-panel">
            <div className="dashboard-panel-heading">
              <h2>Pipeline</h2>
              <span>{member && !hasMore && pipeline ? `${projects.length} projects` : "— projects"}</span>
            </div>
            <div className="pipeline-segments" aria-label="Project pipeline">
              {DASHBOARD_PIPELINE_STAGES.map((stage, index) => (
                <span
                  key={stage.label}
                  className={`pipeline-segment pipeline-segment-${stage.tone}`}
                  style={{ flexGrow: pipeline ? Math.max(pipeline[index], 0.4) : 1 }}
                />
              ))}
            </div>
            <ul className="pipeline-legend">
              {DASHBOARD_PIPELINE_STAGES.map((stage, index) => (
                <li key={stage.label}>
                  <span className={`pipeline-dot pipeline-segment-${stage.tone}`} />
                  <span>{stage.label}</span>
                  <strong>{pipeline ? pipeline[index] : "—"}</strong>
                </li>
              ))}
            </ul>
          </section>

          <section className="product-panel activity-panel">
            <div className="dashboard-panel-heading"><h2>Recent Activity</h2></div>
            {activity.length ? (
              <ul className="activity-list">
                {activity.map((item) => (
                  <li key={item.id}>
                    <span className="activity-avatar" aria-hidden="true">{item.actorName.charAt(0).toUpperCase()}</span>
                    <div className="activity-copy">
                      <p><strong>{item.actorName}</strong> {activityAction(item.milestone)}</p>
                      <strong>{item.projectName}</strong>
                      <small>{formatRelativeTime(item.occurredAt)}</small>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyPanel title="No recent activity" detail="Project events will appear here as your team works." />
            )}
          </section>
        </div>
      </main>
    </ApplicationShell>
  );
}

/**
 * Rendered inside ApplicationShell's children so the shared upgrade dialog
 * context is available. Calling useUpgradeDialog() from DashboardHome itself
 * would read above the provider and silently return a no-op.
 */
function QuickActions({
  createHref,
  demoProjectName,
  paidLocked,
}: Readonly<{ createHref: string; demoProjectName: string; paidLocked: boolean }>) {
  const openUpgradeDialog = useUpgradeDialog();

  function handlePaidAction(event: MouseEvent<HTMLAnchorElement>) {
    if (!paidLocked) return;
    event.preventDefault();
    openUpgradeDialog();
  }

  return (
    <section className="quick-actions" aria-labelledby="quick-actions-title">
      <div className="section-heading"><div><h2 id="quick-actions-title">Quick actions</h2><p>Start from the work you need to complete.</p></div></div>
      <div className="quick-action-grid">
        <Link className="quick-action-primary" href={createHref} onClick={handlePaidAction}>
          <span className="action-glyph">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.2l1.8 2h8A2.5 2.5 0 0 1 21 9.5v7A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5z" /></svg>
          </span>
          <span><strong>New Project</strong></span>
        </Link>
        <Link href="/projects" onClick={handlePaidAction}>
          <span className="action-glyph">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l1.5-2h7L17 8h3v10H4z" /><circle cx="12" cy="13" r="3" /></svg>
          </span>
          <span><strong>Start Survey</strong><small>{demoProjectName}</small></span>
        </Link>
        <Link href="/projects" onClick={handlePaidAction}>
          <span className="action-glyph">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 16 9-9 3 3-9 9-4 1z" /><path d="m14 7 2-2 3 3-2 2" /></svg>
          </span>
          <span><strong>Generate Mockup</strong><small>{demoProjectName}</small></span>
        </Link>
      </div>
    </section>
  );
}

function EmptyPanel({ title, detail, actionHref, actionLabel }: Readonly<{ title: string; detail: string; actionHref?: string; actionLabel?: string }>) {
  return <div className="inline-empty" role="status"><span aria-hidden="true">◇</span><strong>{title}</strong><p>{detail}</p>{actionHref && actionLabel ? <Link href={actionHref}>{actionLabel} →</Link> : null}</div>;
}
