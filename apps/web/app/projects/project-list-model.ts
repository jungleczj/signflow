export type ProjectMockupThumbnail = Readonly<{
  hash: string;
  url: string;
}>;

export type ProjectListItem = Readonly<{
  id: string;
  clientName: string;
  name: string;
  currentMilestone: string;
  surveyStatus?: "NEEDS_SURVEY" | "SURVEY_IN_PROGRESS" | "SURVEY_COMPLETE";
  hasCurrentMockup?: boolean;
  recentMockups?: readonly ProjectMockupThumbnail[];
  recentMockupCount?: number;
  address: string;
  signCount: number;
  mapCount: number;
  createdAt?: string;
  updatedAt: string;
  dealOutcome?: "WON" | "LOST" | null;
}>;

export type ProjectListControls = Readonly<{
  view: "grid" | "list";
  stage: string;
  sort:
    | "newest"
    | "oldest"
    | "recently-updated"
    | "most-stale"
    | "name-asc"
    | "name-desc";
  query: string;
}>;

export type ProjectStatusPresentation = Readonly<{
  label: string;
  tone:
    | "survey"
    | "complete"
    | "design"
    | "proposal"
    | "accepted"
    | "handoff"
    | "lost";
}>;

export type ProjectRecency = Readonly<{
  label: string;
  tone: "recent" | "stale" | "unknown";
}>;

const STAGES = new Set([
  "ALL",
  "NEEDS_SURVEY",
  "SURVEY_IN_PROGRESS",
  "SURVEY_COMPLETE",
  "IN_DESIGN",
  "PROPOSAL_READY",
  "COMPLETED",
  "DEAL_WON",
  "DEAL_LOST",
  // Preserve old shared URLs while the UI moves to user-facing statuses.
  "details_complete",
  "codes_ready",
  "survey_complete",
  "concept_selected",
  "pricing_frozen",
  "proposal_published",
  "agreement_executed",
  "handoff_released",
]);

const SORTS = new Set<ProjectListControls["sort"]>([
  "newest",
  "oldest",
  "recently-updated",
  "most-stale",
  "name-asc",
  "name-desc",
]);

export function normalizeProjectListControls(
  value: Readonly<{
    view?: string | null;
    stage?: string | null;
    sort?: string | null;
    query?: string | null;
  }>,
): ProjectListControls {
  return {
    view: value.view === "grid" ? "grid" : "list",
    stage: value.stage && STAGES.has(value.stage) ? value.stage : "ALL",
    sort:
      value.sort && SORTS.has(value.sort as ProjectListControls["sort"])
        ? (value.sort as ProjectListControls["sort"])
        : "newest",
    query: value.query?.trim() ?? "",
  };
}

export function filterAndSortProjects(
  projects: readonly ProjectListItem[],
  controls: ProjectListControls,
): readonly ProjectListItem[] {
  const needle = controls.query.toLocaleLowerCase("en-US");
  return [...projects]
    .filter((item) => {
      const matchesQuery =
        !needle ||
        `${item.name} ${item.clientName} ${item.address}`
          .toLocaleLowerCase("en-US")
          .includes(needle);
      return matchesQuery && matchesProjectStatus(item, controls.stage);
    })
    .sort((left, right) => {
      if (controls.sort === "name-asc" || controls.sort === "name-desc") {
        const names = left.name.localeCompare(right.name, "en-US", {
          sensitivity: "base",
        });
        return (
          (controls.sort === "name-desc" ? -names : names) ||
          left.id.localeCompare(right.id)
        );
      }
      const useCreatedAt =
        controls.sort === "newest" || controls.sort === "oldest";
      const leftTime = safeTimestamp(
        useCreatedAt ? (left.createdAt ?? left.updatedAt) : left.updatedAt,
      );
      const rightTime = safeTimestamp(
        useCreatedAt ? (right.createdAt ?? right.updatedAt) : right.updatedAt,
      );
      const ascending =
        controls.sort === "oldest" || controls.sort === "most-stale";
      const timestamp = leftTime - rightTime;
      return (
        (ascending ? timestamp : -timestamp) || left.id.localeCompare(right.id)
      );
    });
}

function matchesProjectStatus(item: ProjectListItem, status: string): boolean {
  if (status === "ALL") return true;
  // Shared links can still carry a milestone. Match the visible badge, even
  // after a new mockup or an invalidated measurement changed its meaning.
  const current = projectFilterStatus(item);
  if (status === "details_complete") return current === "NEEDS_SURVEY";
  if (status === "codes_ready") return current === "SURVEY_IN_PROGRESS";
  if (status === "survey_complete") return current === "SURVEY_COMPLETE";
  if (status === "concept_selected") return current === "IN_DESIGN";
  if (status === "proposal_published" || status === "pricing_frozen")
    return current === "PROPOSAL_READY";
  if (status === "agreement_executed" || status === "handoff_released")
    return current === "DEAL_WON";
  return current === status;
}

export type ProjectStatusInput = Pick<
  ProjectListItem,
  "currentMilestone" | "surveyStatus" | "hasCurrentMockup" | "dealOutcome"
>;

export function projectStatusInputFromRow(
  row: Record<string, unknown>,
): ProjectStatusInput {
  const surveyStatus = row.survey_status ?? row.surveyStatus;
  const dealOutcome = row.deal_outcome ?? row.dealOutcome;
  return {
    currentMilestone: String(
      row.current_milestone ?? row.currentMilestone ?? "details_complete",
    ),
    surveyStatus:
      surveyStatus === "NEEDS_SURVEY" ||
      surveyStatus === "SURVEY_IN_PROGRESS" ||
      surveyStatus === "SURVEY_COMPLETE"
        ? surveyStatus
        : undefined,
    hasCurrentMockup: (row.has_current_mockup ?? row.hasCurrentMockup) === true,
    dealOutcome:
      dealOutcome === "WON" || dealOutcome === "LOST" ? dealOutcome : null,
  };
}

export function projectFilterStatus(item: ProjectStatusInput): string {
  const label = projectStatusPresentation(
    item.currentMilestone,
    item.dealOutcome,
    item.surveyStatus,
    item.hasCurrentMockup,
  ).label;
  const codes: Record<string, string> = {
    "Needs Survey": "NEEDS_SURVEY",
    "Survey in Progress": "SURVEY_IN_PROGRESS",
    "Survey Complete": "SURVEY_COMPLETE",
    "In Design": "IN_DESIGN",
    "Proposal Ready": "PROPOSAL_READY",
    "Deal Won": "DEAL_WON",
    "Deal Lost": "DEAL_LOST",
  };
  return codes[label] ?? "NEEDS_SURVEY";
}

function safeTimestamp(value: string): number {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : 0;
}

export function projectStatusPresentation(
  milestone: string,
  dealOutcome?: ProjectListItem["dealOutcome"],
  surveyStatus?: ProjectListItem["surveyStatus"],
  hasCurrentMockup?: boolean,
): ProjectStatusPresentation {
  if (dealOutcome === "LOST") {
    return { label: "Deal Lost", tone: "lost" };
  }
  // Agreement execution is the terminal milestone. Legacy projects that were
  // released to handoff before this stage was removed still map to Deal Won.
  if (
    dealOutcome === "WON" ||
    milestone === "agreement_executed" ||
    milestone === "handoff_released"
  ) {
    return { label: "Deal Won", tone: "accepted" };
  }
  if (
    surveyStatus &&
    surveyStatus !== "SURVEY_COMPLETE" &&
    isUnpublishedDownstreamMilestone(milestone)
  ) {
    return surveyStatus === "NEEDS_SURVEY"
      ? { label: "Needs Survey", tone: "survey" }
      : { label: "Survey in Progress", tone: "survey" };
  }
  if (
    surveyStatus === "SURVEY_COMPLETE" &&
    isUnpublishedDownstreamMilestone(milestone) &&
    hasCurrentMockup === false
  ) {
    return { label: "Survey Complete", tone: "complete" };
  }
  if (milestone === "proposal_published" || milestone === "pricing_frozen") {
    return { label: "Proposal Ready", tone: "proposal" };
  }
  if (milestone === "concept_selected") {
    return { label: "In Design", tone: "design" };
  }
  if (hasCurrentMockup && surveyStatus === "SURVEY_COMPLETE") {
    return { label: "In Design", tone: "design" };
  }
  if (surveyStatus === "SURVEY_COMPLETE") {
    return { label: "Survey Complete", tone: "complete" };
  }
  if (surveyStatus === "SURVEY_IN_PROGRESS") {
    return { label: "Survey in Progress", tone: "survey" };
  }
  if (surveyStatus === "NEEDS_SURVEY") {
    return { label: "Needs Survey", tone: "survey" };
  }
  if (milestone === "survey_complete") {
    return { label: "Survey Complete", tone: "complete" };
  }
  if (milestone === "codes_ready") {
    return { label: "Survey in Progress", tone: "survey" };
  }
  return { label: "Needs Survey", tone: "survey" };
}

// The workspace computes its live Survey projection from the same facts that
// projects_page uses for survey_status. Keep the header and list on one label
// map even when the persisted lifecycle milestone lags current evidence.
type ProjectSurveyEvidence = Readonly<{
  signCount: number;
  readySignCount: number;
  activePhotoCount: number;
  checkedCount: number;
  checklistCount: number;
}>;

export function projectSurveyStatusFromEvidence(
  input: ProjectSurveyEvidence,
): NonNullable<ProjectListItem["surveyStatus"]> {
  return input.signCount > 0 &&
    input.checklistCount > 0 &&
    input.readySignCount === input.signCount &&
    input.checkedCount === input.checklistCount
      ? "SURVEY_COMPLETE"
      : input.activePhotoCount > 0 || input.checkedCount > 0
        ? "SURVEY_IN_PROGRESS"
        : "NEEDS_SURVEY";
}

export function projectStatusFromEvidence(input: ProjectSurveyEvidence & Readonly<{
  milestone: string;
  hasCurrentMockup: boolean;
  dealOutcome?: ProjectListItem["dealOutcome"];
}>): ProjectStatusPresentation {
  return projectStatusPresentation(
    input.milestone,
    input.dealOutcome,
    projectSurveyStatusFromEvidence(input),
    input.hasCurrentMockup,
  );
}

function isUnpublishedDownstreamMilestone(milestone: string): boolean {
  return milestone === "concept_selected" || milestone === "pricing_frozen";
}

/**
 * Absolute creation date for the list row and card. Created time does not
 * change, so an absolute UTC date is clearer than another relative "ago"
 * label that could be confused with the existing update recency.
 */
export function formatProjectCreatedAt(createdAt: string | undefined): string {
  const created = createdAt ? Date.parse(createdAt) : NaN;
  if (!Number.isFinite(created)) return "Creation date unavailable";
  return `Created ${new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(created))}`;
}

export function formatProjectRecency(
  updatedAt: string,
  now = new Date(),
): ProjectRecency {
  const updated = Date.parse(updatedAt);
  if (!Number.isFinite(updated)) {
    return { label: "Update time unavailable", tone: "unknown" };
  }
  const elapsedMs = Math.max(0, now.getTime() - updated);
  const minutes = Math.floor(elapsedMs / 60_000);
  const hours = Math.floor(elapsedMs / 3_600_000);
  const days = Math.floor(elapsedMs / 86_400_000);
  const tone = elapsedMs < 4 * 86_400_000 ? "recent" : "stale";

  if (minutes < 1) return { label: "Just now", tone };
  if (minutes < 60) {
    return { label: `${minutes} minute${minutes === 1 ? "" : "s"} ago`, tone };
  }
  if (hours < 24) {
    return { label: `${hours} hour${hours === 1 ? "" : "s"} ago`, tone };
  }
  if (days < 30) {
    return { label: `${days} day${days === 1 ? "" : "s"} ago`, tone };
  }
  return {
    label: new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year:
        now.getUTCFullYear() === new Date(updated).getUTCFullYear()
          ? undefined
          : "numeric",
      timeZone: "UTC",
    }).format(new Date(updated)),
    tone: "stale",
  };
}
