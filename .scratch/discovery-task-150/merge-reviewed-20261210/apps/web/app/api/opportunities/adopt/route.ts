import { createServerSupabaseClient } from "../../../../src/lib/supabase/server";

export const dynamic = "force-dynamic";

type ApiResult = Readonly<{ data: unknown; error: { message: string } | null }>;

export async function POST(request: Request): Promise<Response> {
  const traceId = crypto.randomUUID();
  const headers = {
    "cache-control": "private, no-store",
    "x-trace-id": traceId,
  };
  const json = (code: string, status: number) =>
    Response.json({ code, traceId }, { status, headers });

  try {
    const supabase = await createServerSupabaseClient();
    const claims = await supabase.auth.getClaims();
    const actor = claims.data?.claims?.sub;
    if (claims.error || typeof actor !== "string") {
      return json("AUTHENTICATION_REQUIRED", 401);
    }
    const membership = await supabase
      .from("active_memberships")
      .select("*")
      .eq("user_id", actor)
      .eq("status", "active")
      .order("organization_id", { ascending: true })
      .limit(1)
      .maybeSingle();
    const row = membership.data as {
      organization_id: string | number;
      user_id: string;
      status: string;
    } | null;
    if (
      membership.error ||
      !row ||
      row.user_id !== actor ||
      row.status !== "active"
    ) {
      return json("NO_ACTIVE_WORKSPACE", 403);
    }
    const organizationId = String(row.organization_id);

    const body = (await request.json()) as {
      leadKey?: unknown;
      expectedVersion?: unknown;
    };
    const leadKey =
      typeof body.leadKey === "string" && body.leadKey.trim().length > 0
        ? body.leadKey.trim()
        : null;
    if (
      !leadKey ||
      leadKey.length > 200 ||
      !/^[A-Z0-9][A-Z0-9:_-]{1,199}$/.test(leadKey)
    ) {
      return json("LEAD_KEY_INVALID", 400);
    }
    if (
      !Number.isSafeInteger(body.expectedVersion) ||
      Number(body.expectedVersion) < 1
    ) {
      return json("EXPECTED_VERSION_INVALID", 400);
    }

    const commandHash = await hashCommand(
      JSON.stringify({ organizationId, leadKey }),
    );
    const idempotencyKey = [
      "discovery-adoption",
      "v2",
      encodeURIComponent(organizationId),
      encodeURIComponent(actor),
      commandHash,
    ].join(":");
    const result = (await supabase.rpc("adopt_discovery_lead", {
      p_organization_id: Number(organizationId),
      p_lead_key: leadKey,
      p_idempotency_key: idempotencyKey,
      p_command_hash: commandHash,
      p_trace_id: traceId,
    })) as ApiResult;
    if (result.error) {
      const code = commandFailureCode(result.error.message);
      return json(
        code,
        [
          "ACTOR_MISMATCH",
          "ACTIVE_MEMBERSHIP_REQUIRED",
          "WORKSPACE_MISMATCH",
          "DISCOVERY_SOURCE_NOT_APPROVED",
          "ORGANIZATION_SUPPRESSION_ACTIVE",
        ].includes(code)
          ? 403
          : code === "DISCOVERY_LEAD_NOT_FOUND"
            ? 404
            : 409,
      );
    }
    const item = Array.isArray(result.data) ? result.data[0] : result.data;
    if (
      !item ||
      (typeof (item as { opportunity_id?: unknown }).opportunity_id !==
        "number" &&
        typeof (item as { opportunity_id?: unknown }).opportunity_id !==
          "string")
    ) {
      return json("DISCOVERY_ADOPTION_FAILED", 502);
    }
    const adopted = item as {
      opportunity_id: number | string;
      business_name: string;
      resulting_version: number | string;
      replayed: boolean;
    };
    // Adoption can replay a REVIEW/CONFIRMED/terminal tenant opportunity. Never
    // invent NEW on the client or restart a completed review state machine.
    const detail = await supabase
      .from("opportunities")
      .select("id,organization_id,business_name,stage,version")
      .eq("organization_id", organizationId)
      .eq("id", adopted.opportunity_id)
      .maybeSingle();
    if (
      detail.error ||
      !detail.data ||
      String(detail.data.organization_id) !== organizationId ||
      String(detail.data.id) !== String(adopted.opportunity_id) ||
      ![
        "NEW",
        "REVIEW",
        "CONFIRMED",
        "REJECTED",
        "MERGED",
        "SUPPRESSED",
      ].includes(detail.data.stage) ||
      !Number.isSafeInteger(Number(detail.data.version)) ||
      Number(detail.data.version) < 1
    )
      return json("ADOPTED_OPPORTUNITY_READBACK_FAILED", 502);
    return Response.json(
      {
        result: {
          opportunityId: String(adopted.opportunity_id),
          businessName: detail.data.business_name,
          version: Number(detail.data.version),
          stage: detail.data.stage,
          replayed: adopted.replayed,
          projectIntentKey: [
            "project-opportunity",
            "v3",
            organizationId,
            actor,
            String(adopted.opportunity_id),
          ]
            .map(encodeURIComponent)
            .join(":"),
        },
        traceId,
      },
      { headers },
    );
  } catch {
    return json("DISCOVERY_ADOPTION_FAILED", 502);
  }
}

async function hashCommand(canonical: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonical),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function commandFailureCode(message: string): string {
  for (const code of [
    "ACTOR_MISMATCH",
    "ADOPTION_COMMAND_INVALID",
    "ACTIVE_MEMBERSHIP_REQUIRED",
    "WORKSPACE_MISMATCH",
    "DISCOVERY_SOURCE_NOT_APPROVED",
    "DISCOVERY_LEAD_NOT_FOUND",
    "ORGANIZATION_SUPPRESSION_ACTIVE",
    "IDEMPOTENCY_CONFLICT",
    "ADOPTION_ACTOR_MISMATCH",
  ]) {
    if (message.includes(code)) return code;
  }
  return "DISCOVERY_ADOPTION_FAILED";
}
