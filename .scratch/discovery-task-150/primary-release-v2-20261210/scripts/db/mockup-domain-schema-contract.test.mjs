import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const schemaUrl = new URL(
  "../../supabase/schemas/37_mockup_domain.sql",
  import.meta.url,
);

async function schema() {
  return readFile(schemaUrl, "utf8");
}

test("mockup domain persists every real artifact as a tenant-scoped version", async () => {
  const sql = await schema();
  for (const table of [
    "photo_versions",
    "measurement_versions",
    "artwork_versions",
    "cleanup_versions",
    "sign_spec_versions",
    "placement_versions",
    "sign_concept_versions",
    "render_jobs",
    "render_assets",
    "concept_decisions",
  ]) {
    assert.match(sql, new RegExp(`create table signage\\.${table}\\s*\\(`, "i"));
    assert.match(
      sql,
      new RegExp(`create policy ${table}_select[\\s\\S]*?private\\.has_active_membership`, "i"),
    );
  }
});

test("photo and artwork storage is private, content-addressed and tenant scoped", async () => {
  const sql = await schema();
  assert.match(sql, /bucket_id = 'project-assets'/i);
  assert.match(sql, /storage\.filename\(name\) ~ '\^\[0-9a-f\]\{64\}\$'/i);
  assert.match(sql, /for select\s+to authenticated/i);
  assert.match(sql, /for insert\s+to authenticated/i);
  assert.doesNotMatch(
    sql,
    /create policy[\s\S]*?on storage\.objects[\s\S]*?for (?:update|delete)/i,
  );
});

test("immutable source artifacts and accepted concepts cannot be overwritten", async () => {
  const sql = await schema();
  assert.match(sql, /message = 'MOCKUP_VERSION_IMMUTABLE'/i);
  assert.match(sql, /before update or delete on signage\.photo_versions/i);
  assert.match(sql, /before update or delete on signage\.artwork_versions/i);
  assert.match(sql, /before update or delete on signage\.sign_concept_versions/i);
  assert.match(sql, /before update or delete on signage\.concept_decisions/i);
});

test("accuracy, render states and deterministic sign type are database constrained", async () => {
  const sql = await schema();
  assert.match(
    sql,
    /VISUAL_ONLY[\s\S]*FIELD_CALIBRATED[\s\S]*CALIBRATION_REVIEW_REQUIRED[\s\S]*CALIBRATION_BLOCKED/i,
  );
  assert.match(sql, /CHANNEL_LETTER_FRONT_LIT/i);
  assert.match(
    sql,
    /QUEUED[\s\S]*RUNNING[\s\S]*QA_PENDING[\s\S]*SUCCEEDED[\s\S]*REJECTED[\s\S]*FAILED[\s\S]*CANCELLED/i,
  );
  assert.match(sql, /artwork_hash ~ '\^\[0-9a-f\]\{64\}\$'/i);
  assert.match(sql, /width_ratio numeric\(9, 8\) not null/i);
  assert.match(sql, /width_inches numeric\(12, 4\),/i);
  assert.match(sql, /image_height_pixels integer not null/i);
});

test("image providers are versioned in the private model registry and default to pending evaluation", async () => {
  const sql = await schema();
  assert.match(sql, /create table private\.ai_model_registry/i);
  assert.match(sql, /flux-pro-1\.0-fill/i);
  assert.match(sql, /gemini-3\.1-flash-image/i);
  assert.match(sql, /PENDING_EVALUATION/i);
  assert.match(sql, /revoke all on private\.ai_model_registry from public, anon, authenticated/i);
});
