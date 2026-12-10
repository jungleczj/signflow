/**
 * Surveyor assignment candidates are real organization members (not the
 * retired organization_surveyors roster). We reuse the workspace-settings
 * read endpoint, which already returns the member projection, and filter to
 * active members so existing owner/admin surveyor assignments stay editable.
 */

export type SurveyorCandidate = Readonly<{
  userId: string;
  email: string;
  displayName: string;
}>;

type FetchLike = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export class SurveyorCandidatesClientError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
    this.name = "SurveyorCandidatesClientError";
  }
}

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(value)
  );
}

export async function loadSurveyorCandidates(
  fetcher: FetchLike = fetch,
): Promise<readonly SurveyorCandidate[]> {
  const response = await fetcher("/api/workspace-settings", {
    credentials: "same-origin",
    cache: "no-store",
  });
  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = await response.json();
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    // handled below
  }
  if (!response.ok || !Array.isArray(body.members)) {
    throw new SurveyorCandidatesClientError(
      "SURVEYOR_CANDIDATES_LOAD_FAILED",
      response.status,
    );
  }
  const candidates: SurveyorCandidate[] = [];
  for (const raw of body.members as unknown[]) {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) continue;
    const row = raw as Record<string, unknown>;
    if (typeof row.userId !== "string" || typeof row.email !== "string") continue;
    if (row.status !== undefined && row.status !== "active") continue;
    if (!isUuid(row.userId) || !row.email.trim()) continue;
    candidates.push({
      userId: row.userId,
      email: row.email.trim().toLowerCase(),
      displayName:
        typeof row.displayName === "string" && row.displayName.trim()
          ? row.displayName.trim()
          : row.email.split("@")[0] ?? "",
    });
  }
  return candidates;
}
