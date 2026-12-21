export class ProjectProjectionInvalidError extends Error {
  readonly code = "PROJECT_PROJECTION_INVALID";

  constructor(readonly path: string) {
    super(`Project projection is invalid at ${path}.`);
    this.name = "ProjectProjectionInvalidError";
  }
}

export type ProjectPage = Readonly<{
  projects: readonly Readonly<Record<string, unknown>>[];
  nextCursor: Readonly<{ updatedAt: string; id: string }> | null;
}>;

export type ProjectWorkspace = Readonly<{
  project: Readonly<Record<string, unknown>> & {
    id: string;
    organizationId: string;
  };
  sites: readonly Readonly<Record<string, unknown>>[];
  contacts: readonly Readonly<Record<string, unknown>>[];
  surveyors: readonly Readonly<Record<string, unknown>>[];
  maps: readonly Readonly<Record<string, unknown>>[];
  signs: readonly (Readonly<Record<string, unknown>> & {
    placements: readonly Readonly<Record<string, unknown>>[];
  })[];
  opportunityLinks: readonly Readonly<Record<string, unknown>>[];
  stageEvents: readonly Readonly<Record<string, unknown>>[];
}>;

export function normalizeProjectPage(
  organizationId: string,
  value: unknown,
): ProjectPage {
  const projection = asRecord(value, "page");
  if (!Array.isArray(projection.projects)) fail("page.projects");
  const projects = projection.projects.map((candidate, index) => {
    const row = tenantRow(candidate, organizationId, `projects[${index}]`);
    return Object.freeze({
      ...row,
      id: requiredId(row.id, `projects[${index}].id`),
      organizationId,
      clientId: requiredId(row.client_id, `projects[${index}].client_id`),
      clientName: requiredString(
        row.client_name,
        `projects[${index}].client_name`,
      ),
    });
  });
  return Object.freeze({
    projects: Object.freeze(projects),
    nextCursor: normalizeCursor(projection.next_cursor),
  });
}

export function normalizeProjectWorkspace(
  organizationId: string,
  value: unknown,
): ProjectWorkspace {
  const projection = asRecord(value, "workspace");
  const projectRow = tenantRow(projection.project, organizationId, "project");
  const project = Object.freeze({
    ...projectRow,
    id: requiredId(projectRow.id, "project.id"),
    organizationId,
  });

  const sites = tenantRows(projection.sites, organizationId, "sites");
  const contacts = tenantRows(projection.contacts, organizationId, "contacts");
  const surveyors = tenantRows(projection.surveyors, organizationId, "surveyors");
  const maps = tenantRows(projection.maps, organizationId, "maps");
  const opportunityLinks = tenantRows(
    projection.opportunity_links,
    organizationId,
    "opportunity_links",
  );
  const stageEvents = tenantRows(
    projection.stage_events,
    organizationId,
    "stage_events",
  );
  if (!Array.isArray(projection.signs)) fail("signs");
  const signs = projection.signs.map((candidate, signIndex) => {
    const sign = tenantRow(candidate, organizationId, `signs[${signIndex}]`);
    const placements = tenantRows(
      sign.placements,
      organizationId,
      `signs[${signIndex}].placements`,
    );
    return Object.freeze({ ...sign, placements });
  });

  return Object.freeze({
    project,
    sites,
    contacts,
    surveyors,
    maps,
    signs: Object.freeze(signs),
    opportunityLinks,
    stageEvents,
  });
}

function tenantRows(
  value: unknown,
  organizationId: string,
  path: string,
): readonly Readonly<Record<string, unknown>>[] {
  if (!Array.isArray(value)) fail(path);
  return Object.freeze(
    value.map((candidate, index) =>
      Object.freeze(tenantRow(candidate, organizationId, `${path}[${index}]`)),
    ),
  );
}

function tenantRow(
  value: unknown,
  organizationId: string,
  path: string,
): Record<string, unknown> {
  const row = asRecord(value, path);
  if (String(row.organization_id) !== organizationId) fail(`${path}.organization_id`);
  return row;
}

function normalizeCursor(
  value: unknown,
): Readonly<{ updatedAt: string; id: string }> | null {
  if (value === null) return null;
  const cursor = asRecord(value, "next_cursor");
  const updatedAt = requiredString(cursor.updatedAt, "next_cursor.updatedAt");
  if (Number.isNaN(Date.parse(updatedAt))) fail("next_cursor.updatedAt");
  return Object.freeze({
    updatedAt: new Date(updatedAt).toISOString(),
    id: requiredId(cursor.id, "next_cursor.id"),
  });
}

function asRecord(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) fail(path);
  return value as Record<string, unknown>;
}

function requiredString(value: unknown, path: string): string {
  if (typeof value !== "string" || !value.trim()) fail(path);
  return value.trim();
}

function requiredId(value: unknown, path: string): string {
  if ((typeof value !== "string" && typeof value !== "number") || !String(value)) {
    fail(path);
  }
  return String(value);
}

function fail(path: string): never {
  throw new ProjectProjectionInvalidError(path);
}
