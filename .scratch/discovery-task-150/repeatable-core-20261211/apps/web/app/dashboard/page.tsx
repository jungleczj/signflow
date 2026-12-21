import { readServerWorkspaceSession } from "../../src/lib/auth/server-workspace-access";
import { DashboardHome } from "./dashboard-home";

export default async function DashboardPage() {
  return <DashboardHome session={await readServerWorkspaceSession()} />;
}
