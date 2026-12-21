import { readFile } from "node:fs/promises";
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

// Emitted SQL contracts only: these do not execute PostgreSQL or verify RLS,
// transaction visibility, concurrency, production permissions or provider cost.
const schemaPath = "supabase/schemas/66_cleanup_budget_evaluation.sql";
const migrationPath =
  "supabase/migrations/20261012130000_cleanup_budget_evaluation_parser_fix.sql";
const schema = await readFile(schemaPath, "utf8").catch((error) => {
  if (error.code === "ENOENT") return "";
  throw error;
});
const allowed = schema.split("-- Owner-only conversion")[0];
const configure = schema.split("-- Owner-only conversion")[1] ?? "";

test("budget evaluation parser repair is a new append-only migration composed from schema 66", async () => {
  assert.ok(schema, "schema 66 is required for the new forward migration");
  assert.equal(
    await readFile(migrationPath, "utf8"),
    await composeSchemaMigration(process.cwd(), [
      "66_cleanup_budget_evaluation.sql",
    ]),
  );
  assert.match(
    schema,
    /create or replace function private\.cleanup_evaluation_allowed/,
  );
  assert.doesNotMatch(schema, /alter function|drop |truncate |delete from/i);
});

test("the failed migration remains an unchanged historical artifact, not executable validation", async () => {
  const failedMigration = await readFile(
    "supabase/migrations/20261012110000_cleanup_budget_evaluation.sql",
  );
  assert.equal(
    createHash("sha256").update(failedMigration).digest("hex"),
    "dd3135bc8fe758a16e900f82c758276d86452b4942117ebf0c78cf70ab4362d0",
  );
});

test("IF comparison CASE expressions keep WHEN THEN inside parentheses", () => {
  // Narrow emitted-SQL regression guard for the owner's reported 42601. This
  // does not parse PL/pgSQL: PostgreSQL compilation remains an external gate.
  assert.doesNotMatch(
    allowed,
    /unit_cost_micros is distinct from case|endpoint'\) is distinct from case|purpose <> case/i,
  );
  assert.doesNotMatch(configure, /purpose <> case/i);
  assert.match(
    allowed,
    /unit_cost_micros is distinct from \(case p_route[\s\S]*?end\)/,
  );
  assert.match(
    allowed,
    /endpoint'\) is distinct from \(case p_route[\s\S]*?end\)/,
  );
  assert.match(allowed, /purpose <> \(case p_route[\s\S]*?end\)/);
  assert.match(
    configure,
    /purpose <> \(case v_registry\.route_key[\s\S]*?end\)/,
  );
});

test("unbounded time is accepted only with explicit budget mode, JSON null and reviewed rates", () => {
  assert.match(allowed, /v_scope->>'mode' = 'BUDGET_BOUNDED'/);
  assert.match(
    allowed,
    /v_scope->'expiresAt'\) is distinct from 'null'::jsonb/,
  );
  assert.match(
    allowed,
    /v_review is null or v_review <> timestamptz '2027-01-01T00:00:00Z'/,
  );
  assert.match(allowed, /not p_recovery and now\(\) >= v_review/);
  assert.match(allowed, /v_max <> 5/);
  assert.match(
    allowed,
    /v_registry\.unit_cost_micros is distinct from \(case p_route/,
  );
  assert.match(allowed, /v_registry\.request_limits->'max_cost_micros'/);
});

test("legacy 24-hour scopes retain their existing expiry and recovery rules", () => {
  assert.match(allowed, /v_scope \? 'mode' then return false/);
  assert.match(allowed, /v_end - v_start > interval '24 hours'/);
  assert.match(allowed, /not p_recovery and now\(\) >= v_end/);
  assert.match(allowed, /if p_recovery then return true; end if;/);
});

test("budget evaluation retains exact actor, tenant, start, membership and spent request counting", () => {
  assert.match(
    allowed,
    /organizationId'\) is distinct from p_organization_id::text/,
  );
  assert.match(
    allowed,
    /actorUserId'\) is distinct from p_actor_user_id::text/,
  );
  assert.match(allowed, /p_created_at < v_start or p_created_at > now\(\)/);
  assert.match(allowed, /p_started_at is distinct from v_start/);
  assert.match(allowed, /member\.status = 'active'/);
  assert.match(allowed, /organization\.status = 'active'/);
  assert.match(
    allowed,
    /job\.created_at >= v_start and job\.started_at is not null/,
  );
  assert.match(allowed, /return v_count < v_max/);
  assert.match(
    allowed,
    /v_registry\.status <> 'PENDING_EVALUATION' or v_registry\.evaluated_at is not null/,
  );
});

test("owner conversion rejects missing, mixed, changed-price or approved profiles", () => {
  assert.match(configure, /security invoker set search_path = ''/);
  assert.match(configure, /order by route_key for update/);
  assert.match(configure, /v_seen <> 3/);
  assert.match(
    configure,
    /v_registry\.request_limits->'evaluation'\) is distinct from v_scope/,
  );
  assert.match(
    configure,
    /v_registry\.status <> 'PENDING_EVALUATION' or v_registry\.evaluated_at is not null/,
  );
  assert.match(
    configure,
    /v_registry\.request_limits - 'evaluation'\) is distinct from v_limits/,
  );
  assert.match(
    configure,
    /v_registry\.unit_cost_micros is distinct from v_cost/,
  );
  assert.match(configure, /maxRequests'\) is distinct from '5'::jsonb/);
  assert.match(
    configure,
    /revoke all on function private\.configure_cleanup_user_evaluation_without_expiry\(bigint,uuid\) from public,anon,authenticated,service_role/,
  );
  assert.doesNotMatch(configure, /grant execute|create function api\./);
});

test("conversion preserves the original start and quota and only changes evaluation time mode", () => {
  assert.match(
    configure,
    /v_scope := v_scope \|\| jsonb_build_object\('expiresAt',null,'mode','BUDGET_BOUNDED'/,
  );
  assert.match(configure, /'priceReviewAt','2027-01-01T00:00:00\.000Z'/);
  assert.match(
    configure,
    /set request_limits = jsonb_set\(request_limits,'\{evaluation\}',v_scope,false\)/,
  );
  assert.match(
    configure,
    /if v_scope = v_previous then return v_scope; end if;/,
  );
  const updates = [
    ...configure.matchAll(
      /update private\.ai_model_registry set ([\s\S]*?)\s+where /gi,
    ),
  ];
  assert.equal(updates.length, 1);
  assert.doesNotMatch(
    updates[0][1],
    /unit_cost_micros\s*=|status\s*=|evaluated_at\s*=|started_at\s*=|created_at\s*=/i,
  );
  assert.doesNotMatch(
    configure,
    /insert into|update signage\.|claim_cleanup|startsAt',to_char/,
  );
});

test("existing claim serializes per-route quota and recovery never reaches a paid lease", async () => {
  const claim = await readFile(
    "supabase/schemas/65_cleanup_evaluation_claim.sql",
    "utf8",
  );
  assert.match(
    claim,
    /private\.ai_model_registry where route_key = v_route for update/,
  );
  assert.ok(
    claim.indexOf("for update;\n  select jsonb_build_object") <
      claim.indexOf("and private.cleanup_evaluation_allowed(v_route"),
  );
  assert.ok(
    claim.indexOf("CLEANUP_LEASE_EXPIRED_AMBIGUOUS") <
      claim.indexOf("started_at = now(),profile_snapshot"),
  );
  // Independent arithmetic: maximal reservations are USD 4.50 + .25 + .25.
  assert.equal(5 * 900000 + 5 * 50000 + 5 * 50000, 5000000);
});
