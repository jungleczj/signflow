import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

/**
 * The subscription row must record the server-owned plan key on every write
 * path. Both the recurring-checkout mirror and the subscription.* sync upsert
 * into `paddle_subscriptions`; if one path drops plan_key, that subscription
 * becomes unclassifiable. Guard both writes at the source.
 */
describe("paddle webhook subscription plan_key projection", () => {
  it("writes plan_key on both subscription upsert paths", async () => {
    const source = await readFile(new URL("./route.ts", import.meta.url), "utf8");
    // Two upserts into paddle_subscriptions: the COMPLETE_TRANSACTION mirror
    // and the SYNC_SUBSCRIPTION sync. Both must carry the plan key.
    const upserts = source.match(/\.upsert\(\s*\{[\s\S]*?\n\s*\},/g) ?? [];
    const subscriptionUpserts = upserts.filter((chunk) =>
      chunk.includes("provider_subscription_id:"),
    );
    expect(subscriptionUpserts).toHaveLength(2);
    for (const chunk of subscriptionUpserts) {
      expect(chunk).toContain("plan_key: action.planKey");
    }
  });

  it("uses the schema-scoped admin client without re-prefixing api schema", async () => {
    const source = await readFile(new URL("./route.ts", import.meta.url), "utf8");
    // createAppAdminSupabaseClient() already sets db.schema = "api". Passing
    // "api.billing_plans" to .from() resolves to api.api.billing_plans and
    // every price projection fails with PADDLE_PLAN_LOOKUP_FAILED.
    expect(source).not.toContain('.from("api.billing_plans")');
    expect(source).toContain('.from("billing_plans")');
  });

  it("dispatches both providers by signature header, not by the DB switch", async () => {
    const source = await readFile(new URL("./route.ts", import.meta.url), "utf8");
    expect(source).toContain('headers.get("creem-signature")');
    expect(source).toContain('headers.get("paddle-signature")');
    expect(source).toContain("handleCreemWebhook(raw, request.headers)");
    expect(source).not.toContain("getPaymentProvider()");
  });

  it("ships a migration that constrains plan_key to the three plans", async () => {
    const migration = await readFile(
      new URL(
        "../../../../../../supabase/migrations/20261211120000_paddle_subscription_plan_key.sql",
        import.meta.url,
      ),
      "utf8",
    );
    expect(migration).toContain("add column if not exists plan_key text");
    expect(migration).toContain(
      "plan_key is null or plan_key in ('starter', 'growth', 'scale')",
    );
  });
 });
