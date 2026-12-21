import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { readSupabasePublicConfig } from "../supabase/config";
import { readCloudVerificationAuth } from "./cloud-verification-auth";
import { verifyG1CloudProjection } from "./g1-cloud-projection";
import { createSourceSyncServerRuntime } from "./server-runtime";

const runCloud = process.env.RUN_G1_REAL === "1";

describe.runIf(runCloud)("G1 real opportunity pipeline", () => {
  it("verifies an existing tenant and its real public-source projection without cloud writes", async () => {
    process.loadEnvFile(".env.local");
    const { url, publishableKey } = readSupabasePublicConfig(process.env);
    const { email, password } = readCloudVerificationAuth(process.env);
    const client = createClient(url, publishableKey, {
      db: { schema: "api" },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const signIn = await client.auth.signInWithPassword({ email, password });
    if (signIn.error || !signIn.data.user) {
      throw new Error("G1_REAL_AUTHENTICATION_FAILED");
    }
    const user = signIn.data.user;
    if (!signIn.data.session) throw new Error("G1_REAL_SESSION_MISSING");
    const sessionCookie = await createSessionCookie(
      url,
      publishableKey,
      signIn.data.session.access_token,
      signIn.data.session.refresh_token,
    );

    try {
      const membership = await client
        .from("active_memberships")
        .select("*")
        .eq("user_id", user.id)
        .eq("status", "active")
        .order("organization_id")
        .limit(1)
        .maybeSingle();
      expect(membership.error).toBeNull();
      expect(membership.data?.user_id).toBe(user.id);
      expect(membership.data?.status).toBe("active");
      const organizationId = String(membership.data?.organization_id ?? "");
      expect(organizationId).not.toBe("");

      const fixedNow = new Date();
      const runtime = createSourceSyncServerRuntime(client, () => fixedNow);
      const initialStates = await runtime.loadSourceStates({
        organizationId,
        actorUserId: user.id,
      });
      expect(initialStates).toHaveLength(4);

      const readPipelineProjection = async () => {
        const [opportunities, evidence, sourceHealth] = await Promise.all([
          client
            .from("opportunities")
            .select(
              "id,organization_id,business_name,total_score,score_bucket,stage,version",
            )
            .eq("organization_id", organizationId)
            .limit(1_000),
          client
            .from("opportunity_evidence")
            .select(
              "organization_id,opportunity_id,signal_id,source_key,source_provider,source_record_id,source_url,observed_at,raw_hash,license_decision,license_url",
            )
            .eq("organization_id", organizationId)
            .limit(1_000),
          client
            .from("source_health")
            .select("source_key,status,last_trace_id,last_success_at")
            .eq("organization_id", organizationId)
            .limit(10),
        ]);
        if (opportunities.error || evidence.error || sourceHealth.error) {
          throw new Error("G1_REAL_PROJECTION_QUERY_FAILED");
        }
        return {
          opportunities: opportunities.data ?? [],
          evidence: evidence.data ?? [],
          sourceHealth: sourceHealth.data ?? [],
        };
      };
      const projection = await readPipelineProjection();
      const verifiedProjection = verifyG1CloudProjection({
        organizationId,
        enabledSourceKeys: initialStates.map(({ sourceKey }) => sourceKey),
        sourceHealth: projection.sourceHealth,
        opportunities: projection.opportunities,
        evidence: projection.evidence,
      });

      if (process.env.G1_REAL_DIAGNOSTICS === "1") {
        const diagnosticStarted = performance.now();
        const workspaceStarted = performance.now();
        const workspaceQuery = await client.rpc("opportunity_workspace", {
          p_actor_user_id: user.id,
          p_limit: 500,
        });
        const workspaceMs = performance.now() - workspaceStarted;
        if (workspaceQuery.error) throw workspaceQuery.error;
        const opportunityStarted = performance.now();
        const opportunityQuery = await client
          .from("opportunities")
          .select("*")
          .eq("organization_id", organizationId)
          .order("updated_at")
          .limit(500);
        const opportunityMs = performance.now() - opportunityStarted;
        if (opportunityQuery.error) throw opportunityQuery.error;
        const evidenceStarted = performance.now();
        const evidenceQuery = await client
          .from("opportunity_evidence")
          .select(
            "organization_id,opportunity_id,signal_id,source_key,source_provider,source_record_id,source_url,observed_at,raw_hash,license_decision,license_url",
          )
          .eq("organization_id", organizationId)
          .in(
            "opportunity_id",
            (opportunityQuery.data ?? []).map(({ id }) => String(id)),
          )
          .order("observed_at");
        const evidenceMs = performance.now() - evidenceStarted;
        if (evidenceQuery.error) throw evidenceQuery.error;
        console.info(
          "G1_REAL_QUERY_DIAGNOSTICS",
          JSON.stringify({
            opportunities: opportunityQuery.data?.length ?? 0,
            workspaceRows: Array.isArray(workspaceQuery.data)
              ? workspaceQuery.data.length
              : 0,
            workspaceMs,
            opportunityMs,
            evidence: evidenceQuery.data?.length ?? 0,
            evidenceMs,
            totalMs: performance.now() - diagnosticStarted,
          }),
        );
      }

      const performanceEvidence = await measureAuthenticatedOpportunityApi({
        baseUrl: process.env.G1_REAL_BASE_URL ?? "http://127.0.0.1:3018",
        sessionCookie,
        organizationId,
        iterations: Number(process.env.G1_REAL_PERF_ITERATIONS ?? "100"),
      });
      expect(performanceEvidence.realOpportunityCount).toBeGreaterThanOrEqual(
        500,
      );
      expect(performanceEvidence.p95Ms).toBeLessThan(800);
      expect(performanceEvidence.traceCoverage).toBe(1);

      const fullApiProjection = await readAuthenticatedOpportunityApiFully({
        baseUrl: process.env.G1_REAL_BASE_URL ?? "http://127.0.0.1:3018",
        sessionCookie,
        organizationId,
      });
      expect(fullApiProjection.opportunityCount).toBe(
        verifiedProjection.opportunityCount,
      );
      expect(fullApiProjection.duplicateCount).toBe(0);
      expect(fullApiProjection.completed).toBe(true);

      console.info(
        "G1_REAL_EVIDENCE",
        JSON.stringify({
          projectRef: new URL(url).hostname.split(".")[0],
          actorUserId: user.id,
          organizationId,
          verificationMode: "READ_ONLY_EXISTING_TENANT",
          sourceDefinitions: initialStates.length,
          sourceHealth: projection.sourceHealth.map(
            ({ source_key, status }) => ({ sourceKey: source_key, status }),
          ),
          opportunities: verifiedProjection.opportunityCount,
          linkedEvidence: verifiedProjection.evidenceCount,
          isolationCandidates: verifiedProjection.isolationCandidates,
          rawSnapshotChainVerifiedBySignalForeignKey:
            projection.evidence.length > 0,
          performance: performanceEvidence,
          fullApiProjection,
        }),
      );
    } finally {
      await client.auth.signOut();
    }
  }, 120_000);
});

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`G1_REAL_ENVIRONMENT_REQUIRED:${name}`);
  return value;
}

async function createSessionCookie(
  url: string,
  publishableKey: string,
  accessToken: string,
  refreshToken: string,
): Promise<string> {
  const cookies = new Map<string, string>();
  const serverClient = createServerClient(url, publishableKey, {
    db: { schema: "api" },
    cookies: {
      getAll: () => [...cookies].map(([name, value]) => ({ name, value })),
      setAll: (values) => {
        for (const { name, value } of values) cookies.set(name, value);
      },
    },
  });
  const result = await serverClient.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  });
  if (result.error || cookies.size === 0) {
    throw new Error("G1_REAL_SESSION_COOKIE_FAILED");
  }
  return [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
}

async function measureAuthenticatedOpportunityApi(input: {
  baseUrl: string;
  sessionCookie: string;
  organizationId: string;
  iterations: number;
}) {
  if (!Number.isSafeInteger(input.iterations) || input.iterations < 1) {
    throw new Error("G1_REAL_PERF_ITERATIONS_INVALID");
  }
  const samples: number[] = [];
  let traceCount = 0;
  let realOpportunityCount = 0;
  for (let iteration = 0; iteration < input.iterations; iteration += 1) {
    const startedAt = performance.now();
    const response = await fetch(
      new URL("/api/opportunities?limit=500", input.baseUrl),
      {
        headers: {
          accept: "application/json",
          cookie: input.sessionCookie,
        },
        cache: "no-store",
      },
    );
    const body = (await response.json()) as {
      traceId?: unknown;
      organization?: { id?: unknown };
      items?: { organizationId?: unknown }[];
    };
    samples.push(performance.now() - startedAt);
    if (!response.ok) throw new Error(`G1_REAL_PERF_HTTP_${response.status}`);
    if (typeof body.traceId === "string" && body.traceId) traceCount += 1;
    const items = Array.isArray(body.items) ? body.items : [];
    if (iteration === 0) realOpportunityCount = items.length;
    if (
      body.organization?.id !== input.organizationId ||
      items.some(
        ({ organizationId }) => organizationId !== input.organizationId,
      )
    ) {
      throw new Error("G1_REAL_PERF_TENANT_MISMATCH");
    }
  }
  samples.sort((left, right) => left - right);
  return Object.freeze({
    realOpportunityCount,
    iterations: input.iterations,
    p95Ms: samples[Math.ceil(samples.length * 0.95) - 1] ?? Infinity,
    traceCoverage: traceCount / input.iterations,
  });
}

async function readAuthenticatedOpportunityApiFully(input: {
  baseUrl: string;
  sessionCookie: string;
  organizationId: string;
}) {
  const opportunityIds = new Set<string>();
  const cursorKeys = new Set<string>();
  let cursor: Readonly<{ createdAt: string; id: string }> | null = null;
  let pageCount = 0;
  let duplicateCount = 0;

  for (; pageCount < 100; pageCount += 1) {
    const url = new URL("/api/opportunities", input.baseUrl);
    url.searchParams.set("limit", "500");
    if (cursor) {
      url.searchParams.set("afterCreatedAt", cursor.createdAt);
      url.searchParams.set("afterId", cursor.id);
    }
    const response = await fetch(url, {
      headers: { accept: "application/json", cookie: input.sessionCookie },
      cache: "no-store",
    });
    const body = (await response.json()) as {
      organization?: { id?: unknown };
      items?: { id?: unknown; organizationId?: unknown }[];
      nextCursor?: { createdAt?: unknown; id?: unknown } | null;
    };
    if (!response.ok) throw new Error(`G1_REAL_FULL_HTTP_${response.status}`);
    const items = Array.isArray(body.items) ? body.items : [];
    if (
      body.organization?.id !== input.organizationId ||
      items.some(
        ({ organizationId }) => organizationId !== input.organizationId,
      )
    ) {
      throw new Error("G1_REAL_FULL_TENANT_MISMATCH");
    }
    for (const item of items) {
      const id = String(item.id ?? "");
      if (!id) throw new Error("G1_REAL_FULL_ID_MISSING");
      if (opportunityIds.has(id)) duplicateCount += 1;
      opportunityIds.add(id);
    }

    if (body.nextCursor === null || body.nextCursor === undefined) {
      return Object.freeze({
        opportunityCount: opportunityIds.size,
        pageCount: pageCount + 1,
        duplicateCount,
        completed: true,
      });
    }
    if (
      typeof body.nextCursor.createdAt !== "string" ||
      typeof body.nextCursor.id !== "string"
    ) {
      throw new Error("G1_REAL_FULL_CURSOR_INVALID");
    }
    cursor = {
      createdAt: body.nextCursor.createdAt,
      id: body.nextCursor.id,
    };
    const cursorKey = `${cursor.createdAt}:${cursor.id}`;
    if (cursorKeys.has(cursorKey)) {
      throw new Error("G1_REAL_FULL_CURSOR_DID_NOT_ADVANCE");
    }
    cursorKeys.add(cursorKey);
  }

  throw new Error("G1_REAL_FULL_PAGE_LIMIT_EXCEEDED");
}
