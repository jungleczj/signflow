export type ProjectListItem = Readonly<{
  id: string;
  clientName: string;
  name: string;
  currentMilestone: string;
  address: string;
  signCount: number;
  mapCount: number;
  updatedAt: string;
}>;

export type ProjectListControls = Readonly<{
  view: "grid" | "list";
  stage: string;
  sort: "newest" | "oldest";
  query: string;
}>;

const STAGES = new Set([
  "ALL",
  "details_complete",
  "survey_complete",
  "concept_selected",
  "agreement_executed",
  "handoff_released",
]);

export function normalizeProjectListControls(value: Readonly<{
  view?: string | null;
  stage?: string | null;
  sort?: string | null;
  query?: string | null;
}>): ProjectListControls {
  return {
    view: value.view === "grid" ? "grid" : "list",
    stage: value.stage && STAGES.has(value.stage) ? value.stage : "ALL",
    sort: value.sort === "oldest" ? "oldest" : "newest",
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
      return (
        matchesQuery &&
        (controls.stage === "ALL" || item.currentMilestone === controls.stage)
      );
    })
    .sort((left, right) => {
      const timestamp =
        Date.parse(left.updatedAt) - Date.parse(right.updatedAt);
      const direction = controls.sort === "oldest" ? timestamp : -timestamp;
      return direction || left.id.localeCompare(right.id);
    });
}
