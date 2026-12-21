import {
  handleDashboardMetrics,
} from "../../../../src/lib/dashboard/dashboard-metrics-http";
import {
  createDashboardMetricsServerDependencies,
} from "../../../../src/lib/dashboard/server-dashboard-dependencies";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  return handleDashboardMetrics(
    request,
    await createDashboardMetricsServerDependencies(),
  );
}
