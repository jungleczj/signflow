import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const path = 'supabase/schemas/176_discovery_scan_checkpoints.sql';

test('shared discovery checkpoints require a private, scope-bound, forward-only archive contract', () => {
  assert.ok(existsSync(path), 'CHECKPOINT_SCHEMA_REQUIRED: add the reviewed private receipt projection');
  const sql = readFileSync(path, 'utf8');
  assert.match(sql, /create table private\.discovery_scan_checkpoints/i);
  for (const field of ['scope_key', 'source_id', 'region_id', 'revision', 'completed_through',
    'last_full_scan', 'page_record_ids', 'page_context', 'candidate_lead_ids', 'source_configuration_hash',
    'actor_key', 'idempotency_key', 'command_hash', 'organization_scope']) {
    assert.match(sql, new RegExp(`\\b${field}\\b`), `CHECKPOINT_FIELD_REQUIRED: ${field}`);
  }
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /force row level security/i);
  assert.match(sql, /from public, anon, authenticated/i);
  assert.doesNotMatch(sql, /grant[^;]+to (?:anon|authenticated|public)\b/i);
  for (const rule of ['CHECKPOINT_SCOPE_IMMUTABLE', 'CHECKPOINT_REVISION_REQUIRED',
    'CHECKPOINT_REGRESSION', 'CHECKPOINT_SOURCE_NOT_CURRENT', 'CHECKPOINT_PAGE_BINDING',
    'CHECKPOINT_CANDIDATE_BINDING', 'CHECKPOINT_PAGE_SEQUENCE', 'CHECKPOINT_TERMINAL_PAGE_REQUIRED',
    'CHECKPOINT_RECEIPT_IMMUTABLE', 'CHECKPOINT_RECEIPT_REQUIRED']) {
    assert.ok(sql.includes(rule), `CHECKPOINT_GUARD_REQUIRED: ${rule}`);
  }
  assert.match(sql, /before insert or update or delete/i);
  assert.match(sql, /create table private\.discovery_scan_receipts/i);
  assert.match(sql, /deferrable initially deferred/i);
  assert.match(sql, /old_row is distinct from current_row/i);
  assert.doesNotMatch(sql, /from private\.discovery_(?:records|source_catalog) where[^;]+for (?:share|update)/i);
  assert.match(sql, /set search_path = ''/i);
  assert.match(sql, /NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE/);
  assert.doesNotMatch(sql, /create (?:or replace )?function (?:api|public)\./i);
});
