import type { OfficialSourceCheck } from "./official-source-check";

export type ArchiveRefreshDependencies = Readonly<{
  readDiscovery(projectId: string, key: string): Promise<unknown>;
  checkSources(key: string): Promise<OfficialSourceCheck>;
  recordCheck(
    projectId: string,
    key: string,
    check: OfficialSourceCheck,
  ): Promise<void>;
}>;

type ReadResult = Readonly<{
  availability?: string;
  discoveryKey?: string;
  [key: string]: unknown;
}>;

const activeChecks = new Map<string, Promise<OfficialSourceCheck>>();

function checkOnce(
  projectId: string,
  key: string,
  dependencies: ArchiveRefreshDependencies,
): Promise<OfficialSourceCheck> {
  const taskKey = `${projectId}:${key}`;
  const current = activeChecks.get(taskKey);
  if (current) return current;
  const task = (async () => {
    // Publish the in-flight promise before a dependency can fail synchronously.
    await Promise.resolve();
    try {
      const check = await dependencies.checkSources(key);
      await dependencies.recordCheck(projectId, key, check);
      return check;
    } finally {
      activeChecks.delete(taskKey);
    }
  })();
  activeChecks.set(taskKey, task);
  return task;
}

function discovery(
  value: unknown,
): { nextCheckAt: string; checkedAt: string | null } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const nextCheckAt = (value as Record<string, unknown>).nextCheckAt;
  const checkedAt = (value as Record<string, unknown>).checkedAt;
  return typeof nextCheckAt === "string" &&
    Number.isFinite(Date.parse(nextCheckAt))
    ? {
        nextCheckAt,
        checkedAt:
          typeof checkedAt === "string" &&
          Number.isFinite(Date.parse(checkedAt))
            ? checkedAt
            : null,
      }
    : null;
}

/**
 * Runs only after the archive read has authorized the project and selected a
 * structured jurisdiction. Never turns downloaded bytes into a legal rule.
 */
export async function checkArchiveOnlineIfNeeded(
  request: Request,
  archiveResponse: Response,
  projectId: string,
  dependencies: ArchiveRefreshDependencies,
): Promise<Response> {
  if (archiveResponse.status !== 200) return archiveResponse;
  const result = (await archiveResponse.clone().json()) as ReadResult;
  const key = result.discoveryKey;
  if (
    !key ||
    !/^US:[A-Z]{2}:(?:CITY:[A-Z][A-Z_]{1,79}:GENERAL|FONTANA:(?:GENERAL|COMMERCIAL_WALL))$/.test(
      key,
    )
  )
    return archiveResponse;
  const manual = new URL(request.url).searchParams.get("refresh") === "1";
  if (!manual && result.availability === "PUBLISHED") return archiveResponse;
  try {
    const prior = discovery(await dependencies.readDiscovery(projectId, key));
    if (
      manual &&
      prior?.checkedAt &&
      Date.now() - Date.parse(prior.checkedAt) < 60_000
    )
      return Response.json(
        { ...result, onlineCheck: "RECENTLY_CHECKED" },
        { status: 200, headers: archiveResponse.headers },
      );
    if (!manual && prior && Date.parse(prior.nextCheckAt) > Date.now())
      return Response.json(
        { ...result, onlineCheck: "RECENTLY_CHECKED" },
        { status: 200, headers: archiveResponse.headers },
      );
    const check = await checkOnce(projectId, key, dependencies);
    return Response.json(
      { ...result, onlineCheck: check.outcome, checkedAt: check.checkedAt },
      { status: 200, headers: archiveResponse.headers },
    );
  } catch {
    return Response.json(
      { ...result, onlineCheck: "CHECK_UNAVAILABLE" },
      { status: 200, headers: archiveResponse.headers },
    );
  }
}
