import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { signupTouch } from "./signals";

const sql = (name: string) =>
  readFileSync(
    new URL("../../../../../supabase/" + name, import.meta.url),
    "utf8",
  );
const schema = sql("schemas/220_seo_attribution.sql");

it("keeps the migration identical, RPCs restricted and raw facts private", () => {
  expect(sql("migrations/20261229080000_seo_attribution.sql")).toBe(schema);
  expect(schema.match(/force row level security/g)).toHaveLength(2);
  expect(
    schema.match(
      /auth.uid\(\) is not null or auth.jwt\(\)->>'role' is distinct from 'service_role'/g,
    ),
  ).toHaveLength(3);
  expect(schema.match(/security definer set search_path = ''/g)).toHaveLength(
    3,
  );
  expect(schema.match(/security invoker set search_path = ''/g)).toHaveLength(
    3,
  );
  expect(schema).toContain("from public, anon, authenticated;");
  expect(schema).not.toMatch(/grant [^;]* to (public|anon|authenticated)/i);
  expect(schema).toContain(
    "references private.seo_signups(user_id) on delete cascade",
  );
  expect(schema).toContain(
    "delete from private.seo_signups where revoke_hash = p_revoke_hash",
  );
  expect(schema).toContain("on conflict (user_id) do nothing");
  expect(schema).toContain("primary key (provider,provider_transaction_id)");
  expect(schema).toContain("unique (provider,provider_event_id)");
});

it("accepts only the fixed source categories, stripping campaign details", () => {
  const at = "2026-12-01T10:00:00.000Z";
  const allowed = schema
    .match(/source in \(([^)]+)\)/)![1]
    .match(/[a-z0-9]+/g)!;
  expect(allowed).toHaveLength(21);
  expect(allowed).toEqual(
    expect.arrayContaining([
      "producthunt",
      "saashub",
      "softwareadvice",
      "cubbie",
      "liststartup",
      "leapdradar",
      "portfolio",
    ]),
  );
  for (const source of allowed) {
    expect(
      signupTouch({
        consent: "granted",
        raw: JSON.stringify({ at, source, path: "/", campaign: "discard" }),
        account: { id: "actor", created_at: at, email_confirmed_at: at },
        now: Date.parse(at),
        paths: ["/"],
      }),
    ).toEqual({ at, source, path: "/" });
  }
});

// Run the schema's actual filtering, joins and aggregation in memory. Only bind
// parameters and Postgres clock expressions differ. This is not a PG/RLS test.
it("rejects conflicting ownership and counts the first payment across providers, never the last", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`
      attach database ':memory:' as private;
      attach database ':memory:' as app;
      create table app.bill_subscriptions(organization_id, provider, environment, provider_subscription_id);
      insert into app.bill_subscriptions values
        (1,'paddle','live','a'),(1,'creem','live','b'),(2,'paddle','live','c'),
        (3,'paddle','live','d'),(1,'paddle','sandbox','e'),(4,'paddle','live','f');
      create table app.bill_purchase_intents(organization_id,provider,environment,provider_transaction_id,provider_subscription_id);
      insert into app.bill_purchase_intents values(2,'paddle','live','conflict','c');
      create table private.organization_bootstrap_commands(user_id,organization_id,created_at);
      insert into private.organization_bootstrap_commands values ('owner',1,81),('other',2,81),('expired',3,30),('new',4,81);
      create table private.seo_signups(user_id,touched_at,registered_at,source,landing_path);
      insert into private.seo_signups values ('owner',80,81,'google','/'),('unassigned',80,81,'google','/'),
        ('expired',20,30,'google','/'),('new',80,81,'google','/');
      create table private.project_audit_events(organization_id,action,created_at);
      insert into private.project_audit_events values (1,'PROJECT_CREATED',86),(1,'PROJECT_CREATED',89),
        (2,'PROJECT_CREATED',83),(4,'PROJECT_UPDATED',83),(4,'PROJECT_CREATED',91);
      create table private.seo_receipts(organization_id,signup_user_id,provider,provider_event_id,provider_transaction_id,
        amount_cents,currency,occurred_at,primary key(provider,provider_transaction_id),unique(provider,provider_event_id));
    `);
    const bindClock = (sql: string) =>
      sql
        .replaceAll("now() - interval '720 hours'", "70")
        .replaceAll("now()", "100");
    const insert = db.prepare(
      bindClock(
        schema.match(
          /insert into private\.seo_receipts\([\s\S]+?on conflict do nothing;/,
        )![0],
      ).replace(/\bp_[a-z_]+\b/g, ":$&"),
    );
    function pay(
      sub: string,
      txn: string,
      day: number,
      event = txn,
      amount = 100,
    ) {
      return insert.run({
        p_provider: sub === "b" ? "creem" : "paddle",
        p_event: event,
        p_transaction: txn,
        p_subscription: sub,
        p_amount_cents: amount,
        p_currency: "USD",
        p_occurred_at: day,
      }).changes;
    }
    for (const sub of ["c", "d", "e", "unknown"])
      expect(pay(sub, "invalid", 89)).toBe(0);
    expect(pay("a", "conflict", 89)).toBe(0);
    expect(pay("a", "trial", 83, "trial", 0)).toBe(0);
    expect(pay("a", "future", 101)).toBe(0);
    expect(pay("a", "tooEarly", 79)).toBe(0);
    expect(pay("a", "renewal", 95)).toBe(1);
    expect(pay("a", "renewal", 95, "replay")).toBe(0);
    expect(pay("a", "different", 95, "renewal")).toBe(0);
    expect(pay("b", "earlier", 84)).toBe(1);
    expect(pay("f", "first", 95)).toBe(1);
    const report = bindClock(
      schema.match(/with cohort as \([\s\S]+?source;/)![0],
    ).replace("(a.touched_at at time zone 'UTC')::date", "a.touched_at");
    expect(db.prepare(report).all()).toEqual([
      {
        first_touch_day: 80,
        source: "google",
        landing_path: "/",
        confirmed_signups: 3,
        companies: 2,
        activated_companies: 2,
        paying_companies: 2,
        paid_after_project: 1,
      },
    ]);
  } finally {
    db.close();
  }
});
