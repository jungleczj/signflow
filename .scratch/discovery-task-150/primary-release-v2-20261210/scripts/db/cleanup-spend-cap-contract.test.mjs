import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schemaName = "67_cleanup_evaluation_spend_cap.sql";
const schemaPath = `supabase/schemas/${schemaName}`;
const migrationNamePattern =
  /^20261014\d{6}_cleanup_evaluation_spend_cap\.sql$/;

async function readSchema() {
  return readFile(schemaPath, "utf8");
}

async function readMigrationName() {
  const names = (await readdir("supabase/migrations")).filter((name) =>
    migrationNamePattern.test(name),
  );
  assert.equal(names.length, 1, "one new forward migration is required");
  return names[0];
}

function functionBody(schema, name) {
  const start = schema.indexOf(`create or replace function private.${name}(`);
  assert.notEqual(start, -1, `missing replacement for ${name}`);
  const end = schema.indexOf("\n$$;", start);
  assert.notEqual(end, -1, `missing PL/pgSQL terminator for ${name}`);
  return schema.slice(start, end);
}

test("spend-cap migration is exactly generated from a new append-only schema", async () => {
  const migrationName = await readMigrationName();
  assert.equal(
    await readFile(`supabase/migrations/${migrationName}`, "utf8"),
    await composeSchemaMigration(process.cwd(), [schemaName]),
  );
  const schema = await readSchema();
  assert.doesNotMatch(schema, /\bdrop\b|\btruncate\b|\bdelete\s+from\b/i);
  assert.match(
    schema,
    /create or replace function private\.cleanup_evaluation_allowed\(/,
  );
  assert.match(
    schema,
    /create or replace function private\.claim_cleanup_evaluation_job\(/,
  );
});

test("paid eligibility is scoped to the existing tenant, actor, membership, and model profile", async () => {
  const eligibility = functionBody(
    await readSchema(),
    "cleanup_evaluation_allowed",
  );
  assert.match(eligibility, /organizationId.*p_organization_id::text/s);
  assert.match(eligibility, /actorUserId.*p_actor_user_id::text/s);
  assert.match(eligibility, /member\.organization_id\s*=\s*p_organization_id/);
  assert.match(eligibility, /member\.user_id\s*=\s*p_actor_user_id/);
  assert.match(eligibility, /member\.status\s*=\s*'active'/);
  assert.match(eligibility, /organization\.status\s*=\s*'active'/);
  assert.match(eligibility, /v_registry\.status\s*<>\s*'PENDING_EVALUATION'/);
  assert.match(eligibility, /v_registry\.evaluated_at\s+is\s+not\s+null/i);
  const migration = await readSchema();
  assert.match(
    migration,
    /v_start\s+is\s+distinct\s+from\s+timestamptz\s+'2026-10-12T10:27:29\.588Z'/i,
  );
});

test("budget, not a request count or calendar expiry, gates every new paid call", async () => {
  const eligibility = functionBody(
    await readSchema(),
    "cleanup_evaluation_allowed",
  );
  assert.match(eligibility, /language\s+plpgsql\s+volatile/i);
  assert.match(eligibility, /5000000/);
  assert.match(eligibility, /budgetStartsAt/);
  assert.doesNotMatch(eligibility, /return\s+v_count\s*<\s*v_max/i);
  assert.doesNotMatch(eligibility, /priceReviewAt|now\(\)\s*>=\s*v_review/i);
  assert.match(eligibility, /if\s+p_recovery\s+then\s+return\s+true/i);
  assert.match(eligibility, /v_spent\s*\+\s*v_route_cost\s*<=\s*5000000/);
});

test("all started routes count; only validated success cost discounts the failure reservation", async () => {
  const eligibility = functionBody(
    await readSchema(),
    "cleanup_evaluation_allowed",
  );
  assert.match(eligibility, /job\.started_at\s+is\s+not\s+null/i);
  assert.match(eligibility, /job\.started_at\s*>=\s*v_budget_start/i);
  assert.match(eligibility, /job\.organization_id\s*=\s*p_organization_id/i);
  assert.match(eligibility, /job\.actor_user_id\s*=\s*p_actor_user_id/i);
  assert.match(eligibility, /'DETECT'/);
  assert.match(eligibility, /'GENERATE'/);
  assert.match(eligibility, /'REFINE'/);
  assert.match(eligibility, /900000/);
  assert.match(eligibility, /50000/);
  assert.match(eligibility, /job\.status\s+in\s*\('DETECTED','SUCCEEDED'\)/i);
  assert.match(eligibility, /estimatedCostMicros/);
  assert.match(eligibility, /trunc\(|floor\(|mod\s*\(/i);
  assert.match(
    eligibility,
    /else\s+case\s+job\.operation\s+when\s+'DETECT'\s+then\s+900000\s+else\s+50000\s+end/i,
  );
});

test("claim serializes the shared spend check before a new provider lease", async () => {
  const claim = functionBody(
    await readSchema(),
    "claim_cleanup_evaluation_job",
  );
  const lock = claim.indexOf("for update");
  const eligibility = claim.lastIndexOf("private.cleanup_evaluation_allowed(");
  const lease = claim.indexOf("started_at = now(),profile_snapshot");
  assert.ok(
    lock >= 0 && lock < eligibility,
    "registry lock must precede budget check",
  );
  assert.ok(eligibility < lease, "budget check must precede paid lease");
  assert.match(claim, /image\.cleanup\.detect/);
  assert.match(claim, /image\.cleanup\.generate/);
  assert.match(claim, /image\.cleanup\.refine/);
  assert.match(claim, /CLEANUP_LEASE_EXPIRED_AMBIGUOUS/);
  assert.ok(claim.indexOf("CLEANUP_LEASE_EXPIRED_AMBIGUOUS") < lease);
});
