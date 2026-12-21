import type { WorkspaceAccess } from "../../src/lib/auth/workspace-access";
import { projectFilterStatus, type ProjectStatusInput } from "../projects/project-list-model";

export type DashboardAccess = "PENDING" | "MEMBER" | "PUBLIC" | "NO_WORKSPACE" | "ERROR";

export function initialDashboardAccess(access: WorkspaceAccess): DashboardAccess {
  if (access === "SESSION_PENDING") return "PENDING";
  if (access === "SIGNED_IN_NO_WORKSPACE") return "NO_WORKSPACE";
  return access;
}

export function dashboardAccessFromProjectResponse(status: number, body: unknown): DashboardAccess {
  if (status === 401) return "PUBLIC";
  if (status === 403) return "NO_WORKSPACE";
  if (status !== 200 || typeof body !== "object" || body === null) return "ERROR";
  return Array.isArray((body as { projects?: unknown }).projects) ? "MEMBER" : "ERROR";
}

export const DASHBOARD_PIPELINE_STAGES = [
  { status: "NEEDS_SURVEY", label: "Needs Survey", tone: "slate" },
  { status: "SURVEY_IN_PROGRESS", label: "Survey in Progress", tone: "orange" },
  { status: "SURVEY_COMPLETE", label: "Survey Complete", tone: "blue" },
  { status: "IN_DESIGN", label: "In Design", tone: "design" },
  { status: "PROPOSAL_READY", label: "Proposal Ready", tone: "purple" },
  { status: "DEAL_WON", label: "Deal Won", tone: "green" },
  { status: "DEAL_LOST", label: "Deal Lost", tone: "lost" },
] as const;

export function dashboardPipelineCounts(
  projects: readonly ProjectStatusInput[],
): readonly number[] {
  const counts = new Map<string, number>();
  for (const project of projects) {
    const status = projectFilterStatus(project);
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  return DASHBOARD_PIPELINE_STAGES.map(({ status }) => counts.get(status) ?? 0);
}
