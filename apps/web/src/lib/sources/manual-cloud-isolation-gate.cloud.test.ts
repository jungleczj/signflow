import { createServerClient } from "@supabase/ssr";
import { createClient, type Session } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { readSupabasePublicConfig } from "../supabase/config";
import { readCloudVerificationAuth } from "./cloud-verification-auth";

const runManualCloudIsolation =
  process.env.RUN_G1_MANUAL_CLOUD_ISOLATION === "I_AM_THE_PRODUCT_OWNER";

describe.runIf(runManualCloudIsolation)(
  "G1 manual cloud isolation gate",
  () => {
    it("rejects a second tenant read and command without changing the owner record", async () => {
      process.loadEnvFile(".env.local");
      const { url, publishableKey } = readSupabasePublicConfig(process.env);
      const baseUrl = process.env.G1_REAL_BASE_URL ?? "http://127.0.0.1:3018";
      const opportunityId = requiredEnvironment(
        "G1_REAL_ISOLATION_OPPORTUNITY_ID",
      );
      const alphaAuth = readCloudVerificationAuth(process.env);
      const betaAuth = readCloudVerificationAuth({
        G1_REAL_EMAIL: process.env.G1_REAL_BETA_EMAIL,
        G1_REAL_PASSWORD: process.env.G1_REAL_BETA_PASSWORD,
      });
      const alpha = createClient(url, publishableKey, {
        db: { schema: "api" },
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const beta = createClient(url, publishableKey, {
        db: { schema: "api" },
        auth: { autoRefreshToken: false, persistSession: false },
      });

      const alphaSignIn = await alpha.auth.signInWithPassword(alphaAuth);
      const betaSignIn = await beta.auth.signInWithPassword(betaAuth);
      if (alphaSignIn.error || !alphaSignIn.data.session) {
        throw new Error("G1_REAL_ALPHA_AUTHENTICATION_FAILED");
      }
      if (betaSignIn.error || !betaSignIn.data.session) {
        throw new Error("G1_REAL_BETA_AUTHENTICATION_FAILED");
      }
      const alphaSession = alphaSignIn.data.session;
      const betaSession = betaSignIn.data.session;
      try {
        const alphaCookie = await createSessionCookie(
          url,
          publishableKey,
          alphaSession,
        );
        const betaCookie = await createSessionCookie(
          url,
          publishableKey,
          betaSession,
        );
        const [alphaMembershipResult, betaMembershipResult] = await Promise.all(
          [
            alpha
              .from("active_memberships")
              .select("organization_id,user_id,status")
              .eq("user_id", alphaSession.user.id)
              .eq("status", "active")
              .order("organization_id")
              .limit(1)
              .maybeSingle(),
            beta
              .from("active_memberships")
              .select("organization_id,user_id,status")
              .eq("user_id", betaSession.user.id)
              .eq("status", "active")
              .order("organization_id")
              .limit(1)
              .maybeSingle(),
          ],
        );
        if (alphaMembershipResult.error || !alphaMembershipResult.data) {
          throw new Error("G1_REAL_ALPHA_ACTIVE_MEMBERSHIP_REQUIRED");
        }
        if (betaMembershipResult.error || !betaMembershipResult.data) {
          throw new Error("G1_REAL_BETA_ACTIVE_MEMBERSHIP_REQUIRED");
        }
        expect(String(alphaMembershipResult.data.organization_id)).not.toBe(
          String(betaMembershipResult.data.organization_id),
        );

        const alphaBefore = await readOpportunity(
          baseUrl,
          opportunityId,
          alphaCookie,
        );
        expect(["NEW", "REVIEW"]).toContain(alphaBefore.stage);

        const betaReadDenial = await expectCrossTenantDenied(
          new URL(
            `/api/opportunities/${encodeURIComponent(opportunityId)}`,
            baseUrl,
          ),
          { headers: { accept: "application/json", cookie: betaCookie } },
        );
        const betaCommandDenial = await expectCrossTenantDenied(
          new URL(
            `/api/opportunities/${encodeURIComponent(opportunityId)}/review`,
            baseUrl,
          ),
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              cookie: betaCookie,
              "idempotency-key": `g1-isolation-${crypto.randomUUID()}`,
            },
            body: JSON.stringify({
              action: alphaBefore.stage === "NEW" ? "START_REVIEW" : "CONFIRM",
              expectedVersion: alphaBefore.version,
              reason: "G1 cross-tenant denial verification",
            }),
          },
        );
        const alphaAfter = await readOpportunity(
          baseUrl,
          opportunityId,
          alphaCookie,
        );
        expect(alphaAfter).toEqual(alphaBefore);

        console.info(
          "G1_MANUAL_ISOLATION_EVIDENCE",
          JSON.stringify({
            verificationMode: "READ_ONLY_CROSS_TENANT_ISOLATION",
            alphaOrganizationId: String(
              alphaMembershipResult.data.organization_id,
            ),
            betaOrganizationId: String(
              betaMembershipResult.data.organization_id,
            ),
            opportunityId,
            alphaBefore,
            betaReadDenial,
            betaCommandDenial,
            alphaAfter,
            successfulStateWrites: 0,
          }),
        );
      } finally {
        await Promise.all([alpha.auth.signOut(), beta.auth.signOut()]);
      }
    }, 120_000);
  },
);

async function createSessionCookie(
  url: string,
  publishableKey: string,
  session: Session,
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
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  });
  if (result.error || cookies.size === 0) {
    throw new Error("G1_REAL_SESSION_COOKIE_FAILED");
  }
  return [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
}

async function readOpportunity(
  baseUrl: string,
  opportunityId: string,
  cookie: string,
): Promise<Readonly<{ stage: string; version: number }>> {
  const response = await fetch(
    new URL(`/api/opportunities/${encodeURIComponent(opportunityId)}`, baseUrl),
    { headers: { accept: "application/json", cookie } },
  );
  expect(response.status).toBe(200);
  const body = (await response.json()) as {
    item?: { stage?: string; version?: number };
  };
  expect(body.item?.stage).toBeTruthy();
  expect(Number.isInteger(body.item?.version)).toBe(true);
  return Object.freeze({
    stage: String(body.item?.stage),
    version: Number(body.item?.version),
  });
}

async function expectCrossTenantDenied(
  url: URL,
  init: RequestInit,
): Promise<Readonly<{ status: number; tracePresent: true }>> {
  const response = await fetch(url, init);
  expect([403, 404]).toContain(response.status);
  expect(response.headers.get("x-trace-id")).toBeTruthy();
  return Object.freeze({ status: response.status, tracePresent: true });
}

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`G1_REAL_ENVIRONMENT_REQUIRED:${name}`);
  return value;
}
