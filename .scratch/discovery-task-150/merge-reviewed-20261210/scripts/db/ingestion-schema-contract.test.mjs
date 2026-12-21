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

test("ingestion schema defines private idempotency, cursor, quarantine, and outbox", async () => {
  const [ingestion, health, grants] = await Promise.all([
    schema("20_idempotency_outbox.sql"),
    schema("21_source_health.sql"),
    schema("91_ingestion_grants.sql"),
  ]);

  for (const table of [
    "ingestion_commands",
    "source_cursors",
    "source_quarantine",
    "outbox_messages",
  ]) {
    assert.match(ingestion, new RegExp(`create table private\\.${table}`, "i"));
  }
  assert.match(health, /create table app\.source_health/i);
  assert.match(health, /organization_id bigint not null/i);
  assert.match(health, /force row level security/i);
  assert.match(health, /to authenticated/i);
  assert.match(grants, /on app\.source_health[\s\S]*to authenticated/i);
  assert.match(grants, /on private\.ingestion_commands[\s\S]*to service_role/i);
});

test("ingestion mutation is one private invoker-rights transaction with bounded payload", async () => {
  const ingestion = await schema("21_source_health.sql");

  assert.match(ingestion, /function private\.ingest_source_page/i);
  assert.match(ingestion, /jsonb_array_length\(p_records\) > 1000/i);
  assert.match(ingestion, /for update/i);
  assert.match(ingestion, /IDEMPOTENCY_CONFLICT/i);
  assert.match(ingestion, /ACTIVE_MEMBERSHIP_REQUIRED/i);
  assert.match(ingestion, /SOURCE_NOT_ENABLED/i);
  assert.match(ingestion, /on conflict/i);
  assert.match(ingestion, /SignalObserved/i);
  assert.doesNotMatch(ingestion, /security definer/i);
  assert.match(
    ingestion,
    /revoke all on function private\.ingest_source_page[\s\S]*from public, anon, authenticated/i,
  );
  assert.match(
    ingestion,
    /grant execute on function private\.ingest_source_page[\s\S]*to service_role/i,
  );
});

test("queue payload is constrained to organization, signal, and trace identifiers", async () => {
  const ingestion = await schema("20_idempotency_outbox.sql");

  assert.match(ingestion, /outbox_messages_payload_shape_check/i);
  assert.match(ingestion, /payload - array\[[\s\S]*\] = '\{\}'::jsonb/i);
  for (const key of ["organizationId", "signalId", "traceId"]) {
    assert.match(ingestion, new RegExp(`'${key}'`, "i"));
  }
  assert.doesNotMatch(ingestion, /raw_payload[\s\S]*jsonb_build_object/i);
});

test("cloud ingestion contract proves replay and immutable evidence behavior", async () => {
  const sql = await contract("ingestion_idempotency.contract.sql");

  for (const marker of [
    "INGEST_FIRST_APPLY",
    "INGEST_RAW_COUNT_ONE",
    "INGEST_SIGNAL_COUNT_ONE",
    "INGEST_OUTBOX_COUNT_ONE",
    "INGEST_REPLAY_NO_DOUBLE_APPLY",
    "INGEST_OLD_HASH_CHANGED_COMMAND_REJECTED",
    "INGEST_CURSOR_COMMITTED",
    "INGEST_OUTBOX_PAYLOAD_MINIMAL",
    "INGEST_POISON_ISOLATED_VALID_APPLIED",
    "INGEST_POISON_QUARANTINED",
    "INGEST_VALID_RECORD_SURVIVES_POISON",
  ]) {
    assert.match(sql, new RegExp(marker));
  }
});
