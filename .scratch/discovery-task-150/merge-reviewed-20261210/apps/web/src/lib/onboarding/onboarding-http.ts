import { createHash } from "node:crypto";

export type OrganizationBootstrapCommand = Readonly<{
  actorUserId: string;
  name: string;
  slug: string;
  timezone: string;
  idempotencyKey: string;
  commandHash: string;
  traceId: string;
}>;

export type OrganizationBootstrapDependencies = Readonly<{
  verifiedActorUserId: () => Promise<string | null>;
  bootstrap: (command: OrganizationBootstrapCommand) => Promise<
    Readonly<{
      organizationId: string;
      organizationName: string;
      replayed: boolean;
    }>
  >;
  traceId?: () => string;
}>;

export async function handleOrganizationBootstrap(
  request: Request,
  dependencies: OrganizationBootstrapDependencies,
): Promise<Response> {
  const traceId = (dependencies.traceId ?? crypto.randomUUID)();
  const headers = {
    "cache-control": "private, no-store",
    "x-trace-id": traceId,
  };
  const actorUserId = await dependencies.verifiedActorUserId();
  if (!actorUserId) {
    return Response.json(
      { code: "AUTHENTICATION_REQUIRED", traceId },
      { status: 401, headers },
    );
  }

  const input = await readInput(request);
  if (!input) {
    return Response.json(
      { code: "ORGANIZATION_BOOTSTRAP_INVALID", traceId },
      { status: 400, headers },
    );
  }
  const command = buildOrganizationBootstrapCommand(
    input,
    actorUserId,
    traceId,
  );

  try {
    const result = await dependencies.bootstrap(command);
    return Response.json(
      { ...result, traceId },
      { status: result.replayed ? 200 : 201, headers },
    );
  } catch {
    return Response.json(
      { code: "ORGANIZATION_BOOTSTRAP_FAILED", traceId },
      { status: 502, headers },
    );
  }
}

/** Shared by onboarding and checkout so the slug, key and hash match exactly. */
export function buildOrganizationBootstrapCommand(
  input: Readonly<{ name: string; timezone: string }>,
  actorUserId: string,
  traceId: string,
): OrganizationBootstrapCommand {
  const slug = createOrganizationSlug(input.name, actorUserId);
  const idempotencyKey = `organization-bootstrap:${actorUserId}`;
  const commandHash = `sha256:${createHash("sha256")
    .update(JSON.stringify([actorUserId, input.name, slug, input.timezone]))
    .digest("hex")}`;
  return {
    actorUserId,
    name: input.name,
    slug,
    timezone: input.timezone,
    idempotencyKey,
    commandHash,
    traceId,
  };
}

async function readInput(
  request: Request,
): Promise<Readonly<{ name: string; timezone: string }> | null> {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const timezone =
      typeof body.timezone === "string" ? body.timezone.trim() : "";
    if (name.length < 2 || name.length > 80 || !isTimezone(timezone)) {
      return null;
    }
    return { name, timezone };
  } catch {
    return null;
  }
}

function createOrganizationSlug(name: string, actorUserId: string): string {
  const base =
    name
      .normalize("NFKD")
      .toLocaleLowerCase("en-US")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "signflow-shop";
  const suffix = actorUserId.replaceAll("-", "").slice(0, 8).toLowerCase();
  return `${base}-${suffix || "workspace"}`;
}

function isTimezone(value: string): boolean {
  if (!value || value.length > 64 || /\s/.test(value)) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
}
