import {
  normalizeUsState,
  resolveLocalSignCodes,
  type LocalSignCodesResult,
} from "./index";
import { normalizeProjectWorkspace } from "../projects/project-read-model";
import type { ActiveProjectMembership } from "../projects/project-http";
import { isFontanaWallSignCandidate } from "./fontana";

type Snapshot = Readonly<{
  payload: LocalSignCodesResult;
  sourceSha256: string | null;
  payloadSha256: string;
  reviewedAt: string;
  nextReviewAt: string;
  publishedAt: string;
  snapshotId: string;
}>;

/** The reviewed archive RPC has not been installed in this environment yet. */
export const ARCHIVE_SCHEMA_UNAVAILABLE = Symbol("ARCHIVE_SCHEMA_UNAVAILABLE");

export type ArchiveReadDependencies = Readonly<{
  verifiedActorUserId(): Promise<string | null>;
  findActiveMembership(
    actorUserId: string,
  ): Promise<ActiveProjectMembership | null>;
  loadProject(actorUserId: string, projectId: string): Promise<unknown>;
  readPublished(projectId: string, jurisdictionKey: string): Promise<unknown>;
}>;

const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const nonempty = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const cityArchiveKey = (state: string, city: string): string | null => {
  const normalized = city
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return /^[A-Z][A-Z_]{1,79}$/.test(normalized)
    ? `US:${state}:CITY:${normalized}:GENERAL`
    : null;
};

function snapshot(value: unknown): Snapshot | null {
  const envelope = record(value);
  const payload = record(envelope?.payload);
  const summary = record(payload?.summary);
  if (
    !envelope ||
    !payload ||
    !summary ||
    !nonempty(payload.jurisdictionText) ||
    !nonempty(record(summary.maxArea)?.value) ||
    !nonempty(record(summary.permit)?.value) ||
    !nonempty(record(summary.height)?.value) ||
    !Array.isArray(payload.sources) ||
    !Array.isArray(payload.guidance) ||
    !Array.isArray(payload.limitations)
  )
    return null;
  for (const field of [
    "payloadSha256",
    "reviewedAt",
    "nextReviewAt",
    "publishedAt",
    "snapshotId",
  ] as const) {
    if (!nonempty(envelope[field])) return null;
  }
  if (envelope.sourceSha256 !== null && !nonempty(envelope.sourceSha256))
    return null;
  return value as Snapshot;
}

function error(code: string, status: number, traceId: string): Response {
  return Response.json(
    { code, traceId },
    {
      status,
      headers: { "cache-control": "no-store", "x-trace-id": traceId },
    },
  );
}

/** DB snapshot is the only source of displayed legal values. No source URL is fetched here. */
export async function readArchivedLocalSignCodes(
  request: Request,
  projectId: string,
  dependencies: ArchiveReadDependencies,
): Promise<Response> {
  const traceId = crypto.randomUUID();
  const headers = { "cache-control": "no-store", "x-trace-id": traceId };
  if (!/^[1-9]\d*$/.test(projectId))
    return error("PROJECT_ID_INVALID", 400, traceId);
  const search = new URL(request.url).searchParams;
  const signId = search.get("signId");
  if (signId !== null && !/^[1-9]\d*$/.test(signId))
    return error("SIGN_ID_INVALID", 400, traceId);
  const signType = search.get("signType");
  if (signType && signType.length > 100)
    return error("SIGN_TYPE_INVALID", 400, traceId);
  const referenceType = search.get("referenceType");
  if (
    referenceType !== null &&
    (referenceType !== "COMMERCIAL_WALL" || signId !== null)
  )
    return error("REFERENCE_TYPE_INVALID", 400, traceId);

  try {
    const actor = await dependencies.verifiedActorUserId();
    if (!actor) return error("AUTHENTICATION_REQUIRED", 401, traceId);
    const membership = await dependencies.findActiveMembership(actor);
    if (!membership || membership.actorUserId !== actor)
      return error("PROJECT_ACCESS_DENIED", 403, traceId);
    const workspace = normalizeProjectWorkspace(
      membership.organizationId,
      await dependencies.loadProject(actor, projectId),
    );
    if (workspace.project.id !== projectId)
      return error("PROJECT_NOT_FOUND", 404, traceId);
    if (
      signId !== null &&
      !workspace.signs.some((sign) => String(sign.id) === signId)
    )
      return error("SIGN_NOT_FOUND", 404, traceId);
    if (workspace.sites.length !== 1) {
      return Response.json(
        { codes: null, availability: "SIGN_LOCATION_REQUIRED", traceId },
        { headers },
      );
    }
    const site = workspace.sites[0]!;
    const country = nonempty(site.country_code)?.toUpperCase();
    if (country && !["US", "USA"].includes(country)) {
      return Response.json(
        { codes: null, availability: "UNSUPPORTED_LOCATION", traceId },
        { headers },
      );
    }
    const state = normalizeUsState(nonempty(site.region));
    if (!state) {
      return Response.json(
        { codes: null, availability: "SIGN_LOCATION_REQUIRED", traceId },
        { headers },
      );
    }
    const city = nonempty(site.city);
    const fontana = state === "CA" && city?.toUpperCase() === "FONTANA";
    const cityKey = city ? cityArchiveKey(state, city) : null;
    // The project card requests a conditional wall-sign reference. It does not
    // determine the classification or zoning of every sign in the project.
    const wallReference =
      fontana &&
      (signId !== null
        ? isFontanaWallSignCandidate(signType)
        : referenceType === "COMMERCIAL_WALL" && workspace.signs.length > 0);
    const referenceSignType = wallReference
      ? "Wall Sign"
      : signId
        ? signType
        : null;
    const key = fontana
      ? `US:CA:FONTANA:${wallReference ? "COMMERCIAL_WALL" : "GENERAL"}`
      : (cityKey ?? `US:${state}:STATE`);
    const firstRead = await dependencies.readPublished(projectId, key);
    if (firstRead === ARCHIVE_SCHEMA_UNAVAILABLE)
      return Response.json(
        {
          codes: resolveLocalSignCodes({
            state,
            city,
            country,
            signType: referenceSignType,
          }),
          availability: "CURATED_REFERENCE_FALLBACK",
          jurisdictionKey: key,
          traceId,
        },
        { headers },
      );
    let found = snapshot(firstRead);
    let publishedKey = key;
    if (!found && cityKey && !fontana) {
      publishedKey = `US:${state}:STATE`;
      const stateRead = await dependencies.readPublished(
        projectId,
        publishedKey,
      );
      if (stateRead === ARCHIVE_SCHEMA_UNAVAILABLE)
        return Response.json(
          {
            codes: resolveLocalSignCodes({
              state,
              city,
              country,
              signType: referenceSignType,
            }),
            availability: "CURATED_REFERENCE_FALLBACK",
            jurisdictionKey: key,
            traceId,
          },
          { headers },
        );
      found = snapshot(stateRead);
    }
    if (!found) {
      return Response.json(
        {
          codes: resolveLocalSignCodes({
            state,
            city,
            country,
            signType: referenceSignType,
          }),
          availability: "CURATED_REFERENCE_FALLBACK",
          jurisdictionKey: key,
          discoveryKey: key,
          traceId,
        },
        { headers },
      );
    }
    const locationLabel = city
      ? `${city}, ${state}`
      : (found.payload.stateName ?? state);
    return Response.json(
      {
        codes: { ...found.payload, jurisdictionText: locationLabel },
        availability:
          publishedKey === key ? "PUBLISHED" : "STATE_REFERENCE_FALLBACK",
        jurisdictionKey: publishedKey,
        discoveryKey: key,
        archive: {
          snapshotId: found.snapshotId,
          sourceSha256: found.sourceSha256,
          payloadSha256: found.payloadSha256,
          reviewedAt: found.reviewedAt,
          nextReviewAt: found.nextReviewAt,
          publishedAt: found.publishedAt,
        },
        traceId,
      },
      { headers },
    );
  } catch {
    return error("SIGN_CODES_ARCHIVE_UNAVAILABLE", 503, traceId);
  }
}
