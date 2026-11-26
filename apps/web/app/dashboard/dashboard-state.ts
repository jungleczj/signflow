import type { WorkspaceAccess } from "../../src/lib/auth/workspace-access";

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
