import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function schema(name) {
  return readFile(
    new URL(`../../supabase/schemas/${name}`, import.meta.url),
    "utf8",
  );
}

async function contract(name) {
  return readFile(
    new URL(`../../supabase/tests/${name}`, import.meta.url),
    "utf8",
  );
}

test("source registry and evidence preserve tenant-scoped provenance", async () => {
  const [registry, evidence] = await Promise.all([
    schema("10_source_registry.sql"),
    schema("11_signal_evidence.sql"),
  ]);

  assert.match(registry, /create table app\.source_definitions/i);
  assert.match(registry, /organization_id bigint not null/i);
  assert.match(registry, /license_decision text not null/i);

  assert.match(evidence, /create table private\.raw_source_snapshots/i);
  assert.match(evidence, /create table app\.signals/i);
  for (const column of [
    "organization_id",
    "source_key",
    "source_record_id",
    "source_url",
    "observed_at",
    "raw_hash",
    "license_decision",
  ]) {
    assert.match(evidence, new RegExp(`\\b${column}\\b`, "i"));
  }
  assert.match(
    evidence,
    /unique \(\s*organization_id,\s*source_key,\s*source_record_id,\s*raw_hash\s*\)/i,
  );
});

test("signal provenance is constrained to the exact immutable raw snapshot", async () => {
  const evidence = await schema("11_signal_evidence.sql");

  assert.match(
    evidence,
    /unique\s*\(\s*organization_id,\s*id,\s*source_key,\s*source_record_id,\s*source_url,\s*observed_at,\s*raw_hash,\s*license_decision\s*\)/is,
  );
  assert.match(
    evidence,
    /foreign key\s*\(\s*organization_id,\s*raw_snapshot_id,\s*source_key,\s*source_record_id,\s*source_url,\s*observed_at,\s*raw_hash,\s*license_decision\s*\)\s*references private\.raw_source_snapshots\s*\(\s*organization_id,\s*id,\s*source_key,\s*source_record_id,\s*source_url,\s*observed_at,\s*raw_hash,\s*license_decision\s*\)/is,
  );
});

test("raw snapshots are append-only and private payload is not granted to clients", async () => {
  const [evidence, grants] = await Promise.all([
    schema("11_signal_evidence.sql"),
    schema("90_grants.sql"),
  ]);

  assert.match(evidence, /function private\.reject_raw_snapshot_mutation/i);
  assert.match(
    evidence,
    /before update or delete on private\.raw_source_snapshots/i,
  );
  const rawSnapshotGrants = grants
    .split(";")
    .filter((statement) => /on private\.raw_source_snapshots/i.test(statement));
  assert.equal(rawSnapshotGrants.length, 1);
  assert.match(rawSnapshotGrants[0], /to service_role/i);
  assert.doesNotMatch(rawSnapshotGrants[0], /to authenticated/i);
});

test("opportunity and review schemas enforce deterministic human-only lifecycle", async () => {
  const [opportunity, review] = await Promise.all([
    schema("12_opportunity.sql"),
    schema("13_review.sql"),
  ]);

  assert.match(opportunity, /create table app\.opportunities/i);
  assert.match(
    opportunity,
    /stage in \('NEW', 'REVIEW', 'CONFIRMED', 'REJECTED', 'MERGED', 'SUPPRESSED'\)/i,
  );
  assert.match(opportunity, /version bigint not null default 1/i);
  assert.match(opportunity, /create table app\.opportunity_signals/i);

  assert.match(review, /create table app\.opportunity_review_events/i);
  assert.match(review, /actor_user_id uuid not null/i);
  assert.match(review, /idempotency_key text not null/i);
  assert.match(review, /command_hash text not null/i);
  assert.match(review, /trace_id text not null/i);
  assert.match(review, /unique \(\s*organization_id,\s*idempotency_key\s*\)/i);
  assert.doesNotMatch(review, /create_project|send_email|send_sms/i);
});

test("cross-table opportunity links require the same organization", async () => {
  const [registry, evidence, opportunity, review] = await Promise.all([
    schema("10_source_registry.sql"),
    schema("11_signal_evidence.sql"),
    schema("12_opportunity.sql"),
    schema("13_review.sql"),
  ]);

  assert.match(registry, /unique \(organization_id, id\)/i);
  assert.match(
    evidence,
    /foreign key \(\s*organization_id,\s*source_definition_id\s*\)[\s\S]*references app\.source_definitions \(organization_id, id\)/i,
  );
  assert.match(
    evidence,
    /foreign key \(\s*organization_id,\s*raw_snapshot_id,[\s\S]*references private\.raw_source_snapshots \(\s*organization_id,\s*id,/i,
  );
  assert.match(
    opportunity,
    /foreign key \(\s*organization_id,\s*opportunity_id\s*\)[\s\S]*references app\.opportunities \(organization_id, id\)/i,
  );
  assert.match(
    opportunity,
    /foreign key \(\s*organization_id,\s*signal_id\s*\)[\s\S]*references app\.signals \(organization_id, id\)/i,
  );
  assert.match(
    review,
    /foreign key \(\s*organization_id,\s*opportunity_id\s*\)[\s\S]*references app\.opportunities \(organization_id, id\)/i,
  );
});

test("every opportunity actor and assignee must be an active member of the same organization", async () => {
  const [opportunity, review] = await Promise.all([
    schema("12_opportunity.sql"),
    schema("13_review.sql"),
  ]);

  assert.match(
    opportunity,
    /foreign key\s*\(\s*organization_id,\s*assignee_user_id\s*\)\s*references app\.organization_members\s*\(\s*organization_id,\s*user_id\s*\)/is,
  );
  assert.match(
    opportunity,
    /foreign key\s*\(\s*organization_id,\s*linked_by_user_id\s*\)\s*references app\.organization_members\s*\(\s*organization_id,\s*user_id\s*\)/is,
  );
  assert.match(
    review,
    /foreign key\s*\(\s*organization_id,\s*actor_user_id\s*\)\s*references app\.organization_members\s*\(\s*organization_id,\s*user_id\s*\)/is,
  );
  assert.match(
    opportunity,
    /function private\.enforce_active_membership_reference/i,
  );
  assert.match(opportunity, /opportunities_active_assignee/i);
  assert.match(opportunity, /opportunity_signals_active_linker/i);
  assert.match(review, /opportunity_review_events_active_actor/i);
  assert.doesNotMatch(opportunity, /security definer/i);
});

test("review mutation is implemented as a private atomic CAS function", async () => {
  const review = await schema("13_review.sql");

  assert.match(review, /function private\.apply_opportunity_review/i);
  assert.match(review, /set search_path = ''/i);
  assert.match(review, /for update/i);
  assert.match(review, /IDEMPOTENCY_CONFLICT/i);
  assert.match(review, /VERSION_CONFLICT/i);
  assert.match(
    review,
    /revoke all on function private\.apply_opportunity_review[\s\S]*from public, anon, authenticated/i,
  );
  assert.doesNotMatch(review, /security definer/i);
  assert.match(
    review,
    /grant execute on function private\.apply_opportunity_review[\s\S]*to service_role/i,
  );
});

test("cloud contract exercises immutable, tenant, RLS, grant, lifecycle, and idempotency behavior", async () => {
  const sql = await contract("opportunity_invariants.contract.sql");

  for (const marker of [
    "RAW_UPDATE_REJECTED",
    "RAW_DELETE_REJECTED",
    "PROVENANCE_MISMATCH_REJECTED",
    "CROSS_TENANT_LINK_REJECTED",
    "CROSS_TENANT_ACTOR_REJECTED",
    "DISABLED_MEMBER_SIGNAL_COUNT_ZERO",
    "AUTHENTICATED_SIGNAL_WRITE_DENIED",
    "ILLEGAL_STAGE_REJECTED",
    "IDEMPOTENCY_CONFLICT_REJECTED",
    "DISABLED_ASSIGNEE_REJECTED",
    "DISABLED_LINKER_REJECTED",
    "DISABLED_REVIEWER_REJECTED",
    "CAS_REPLAY_NO_DOUBLE_APPLY",
    "CAS_STALE_VERSION_REJECTED",
    "CAS_HASH_CONFLICT_REJECTED",
    "CAS_OLD_HASH_CHANGED_COMMAND_REJECTED",
    "CAS_ILLEGAL_TRANSITION_REJECTED",
  ]) {
    assert.match(sql, new RegExp(marker));
  }
});

test("every exposed opportunity table forces tenant RLS and uses explicit grants", async () => {
  const files = await Promise.all([
    schema("10_source_registry.sql"),
    schema("11_signal_evidence.sql"),
    schema("12_opportunity.sql"),
    schema("13_review.sql"),
    schema("90_grants.sql"),
  ]);
  const sql = files.join("\n");
  const tables = [
    "source_definitions",
    "signals",
    "opportunities",
    "opportunity_signals",
    "opportunity_review_events",
  ];

  for (const table of tables) {
    assert.match(
      sql,
      new RegExp(`alter table app\\.${table} enable row level security`, "i"),
    );
    assert.match(
      sql,
      new RegExp(`alter table app\\.${table} force row level security`, "i"),
    );
    const statements = sql
      .split(";")
      .filter((statement) =>
        new RegExp(`create policy[\\s\\S]*on app\\.${table}\\b`, "i").test(
          statement,
        ),
      );
    assert.ok(statements.length > 0, `missing policy for app.${table}`);
    assert.ok(
      statements.every((statement) => /to authenticated/i.test(statement)),
      `policy for app.${table} must target authenticated`,
    );
  }
});
