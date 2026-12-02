export type DashboardMetricKey =
  | "totalProjects"
  | "mockupsGenerated"
  | "revenueGenerated"
  | "winRate";

export type DashboardMetric = Readonly<{
  value: number;
  current: number;
  previous: number;
}>;

export type DashboardActivity = Readonly<{
  id: string;
  actorName: string;
  projectName: string;
  milestone: string;
  occurredAt: string;
}>;

export type DashboardMetrics = Readonly<{
  periodDays: number;
  metrics: Readonly<Record<DashboardMetricKey, DashboardMetric>>;
  recentActivity: readonly DashboardActivity[];
}>;

const METRIC_KEYS: readonly DashboardMetricKey[] = [
  "totalProjects",
  "mockupsGenerated",
  "revenueGenerated",
  "winRate",
];

function asNonNegativeNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0)
    return null;
  return value;
}

function readMetric(value: unknown): DashboardMetric | null {
  if (typeof value !== "object" || value === null) return null;
  const candidate = value as Record<string, unknown>;
  const current = asNonNegativeNumber(candidate.current);
  const previous = asNonNegativeNumber(candidate.previous);
  const headline = asNonNegativeNumber(candidate.value);
  if (current === null || previous === null || headline === null) return null;
  return { value: headline, current, previous };
}

function readActivity(value: unknown): DashboardActivity | null {
  if (typeof value !== "object" || value === null) return null;
  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.id !== "string" ||
    typeof candidate.actorName !== "string" ||
    typeof candidate.projectName !== "string" ||
    typeof candidate.milestone !== "string" ||
    typeof candidate.occurredAt !== "string"
  )
    return null;
  return {
    id: candidate.id,
    actorName: candidate.actorName,
    projectName: candidate.projectName,
    milestone: candidate.milestone,
    occurredAt: candidate.occurredAt,
  };
}

export function activityAction(milestone: string): string {
  const actions: Record<string, string> = {
    details_complete: "created a project",
    codes_ready: "added sign codes",
    survey_complete: "completed the survey",
    concept_selected: "selected a concept",
    pricing_frozen: "frozen pricing",
    proposal_published: "published a proposal",
    agreement_executed: "executed the agreement",
    handoff_released: "released the project",
  };
  return actions[milestone] ?? "updated a project";
}

export function normalizeDashboardMetrics(input: unknown): DashboardMetrics | null {
  if (typeof input !== "object" || input === null) return null;
  const candidate = input as Record<string, unknown>;
  const periodDays = candidate.periodDays;
  if (
    typeof periodDays !== "number" ||
    !Number.isInteger(periodDays) ||
    periodDays < 1 ||
    periodDays > 90
  )
    return null;
  // The SQL RPC returns metrics at the top level, while older API fixtures
  // wrap them in a `metrics` object. Accept both shapes.
  const rawMetrics = candidate.metrics ?? candidate;
  if (typeof rawMetrics !== "object" || rawMetrics === null) return null;
  const metricInput = rawMetrics as Record<string, unknown>;
  const metrics = {} as Record<DashboardMetricKey, DashboardMetric>;
  for (const key of METRIC_KEYS) {
    const metric = readMetric(metricInput[key]);
    if (!metric) return null;
    metrics[key] = metric;
  }

  const rawActivity = candidate.recentActivity;
  const recentActivity: DashboardActivity[] = [];
  if (Array.isArray(rawActivity)) {
    for (const item of rawActivity) {
      const activity = readActivity(item);
      if (activity) recentActivity.push(activity);
    }
  }

  return { periodDays, metrics, recentActivity };
}

const WHOLE_NUMBER = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});
const USD = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export function formatMetricValue(
  key: DashboardMetricKey,
  value: number,
): string {
  if (key === "revenueGenerated") return USD.format(value / 100);
  if (key === "winRate")
    return `${Number.isInteger(value) ? value.toFixed(0) : value.toFixed(1)}%`;
  return WHOLE_NUMBER.format(value);
}

export function formatRelativeTime(iso: string, now: number = Date.now()): string {
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return "";
  const minutes = Math.max(0, Math.floor((now - timestamp) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  const months = Math.floor(days / 30);
  return `${months} month${months === 1 ? "" : "s"} ago`;
}

export type DashboardMetricTrend = Readonly<{
  label: string;
  tone: "positive" | "negative" | "neutral";
}>;

export function metricTrend(
  key: DashboardMetricKey,
  metric: DashboardMetric,
): DashboardMetricTrend {
  const delta = metric.current - metric.previous;
  if (delta === 0) return { label: "—", tone: "neutral" };

  if (key === "winRate") {
    const rounded = Number.isInteger(delta) ? delta.toFixed(0) : delta.toFixed(1);
    return {
      label: `${delta > 0 ? "+" : ""}${rounded} pts`,
      tone: delta > 0 ? "positive" : "negative",
    };
  }

  const percent =
    metric.previous === 0 ? 100 : (delta / Math.abs(metric.previous)) * 100;
  const rounded = Math.abs(percent) >= 10 ? percent.toFixed(0) : percent.toFixed(1);
  return {
    label: `${percent > 0 ? "+" : ""}${rounded}%`,
    tone: percent > 0 ? "positive" : "negative",
  };
}
