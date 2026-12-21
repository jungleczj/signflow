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

export type DashboardPipelineCounts = readonly [number, number, number, number, number];

export function dashboardPipelineCounts(
  projects: readonly ProjectStatusInput[],
): DashboardPipelineCounts {
  const counts: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  for (const project of projects) {
    const status = projectFilterStatus(project);
    const group =
      status === "NEEDS_SURVEY"
        ? 0
        : status === "SURVEY_IN_PROGRESS"
          ? 1
          : status === "SURVEY_COMPLETE" || status === "IN_DESIGN"
            ? 2
            : status === "PROPOSAL_READY"
              ? 3
              : 4;
    counts[group] += 1;
  }
  return counts;
}

export const DASHBOARD_PIPELINE_STAGES = [
  { label: "Needs Survey", tone: "slate" },
  { label: "Survey in Progress", tone: "orange" },
  { label: "Survey Complete", tone: "blue" },
  { label: "Proposal Ready", tone: "purple" },
  { label: "Deal Won", tone: "green" },
] as const;
