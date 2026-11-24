import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const file = "106_mockup_card_generation.sql";
const source = () => readFile(`supabase/schemas/${file}`, "utf8");
const sqlFunction = (sql, name) => {
  const start = sql.indexOf(`function ${name}(`);
  const end = sql.indexOf("\n$$;", start);
  assert.ok(start >= 0 && end > start, `Missing ${name}`);
  return sql.slice(start, end);
};
const inOrder = (sql, ...parts) => {
  let position = -1;
  for (const part of parts) {
    position = sql.indexOf(part, position + 1);
    assert.ok(position >= 0, `Missing or misplaced ${part}`);
  }
};

test("card generation has a dedicated service-role start gate with the existing parameter list", async () => {
  const sql = await source();
  const wrapper = sqlFunction(sql, "api.start_mockup_card_generation");
  const old = sqlFunction(
    await readFile("supabase/schemas/81_mockup_image_generation.sql", "utf8"),
    "api.start_mockup_generation",
  );
  assert.equal(
    wrapper.slice(wrapper.indexOf("("), wrapper.indexOf(") returns")),
    old.slice(old.indexOf("("), old.indexOf(") returns")),
  );
  inOrder(
    wrapper,
    "security invoker",
    "p_manifest ? 'cardUpdate'",
    "private.start_mockup_generation(",
  );
  assert.match(
    sql,
    /revoke all on function api\.start_mockup_card_generation\([\s\S]*?from public, anon, authenticated;/,
  );
  assert.match(
    sql,
    /grant execute on function api\.start_mockup_card_generation\([\s\S]*?to service_role;/,
  );
});

test("start and claim bind only a visible same-source parent, with explicit null and mode parity", async () => {
  const sql = await source();
  const parent = sqlFunction(sql, "private.require_mockup_card_parent");
  assert.match(
    parent,
    /jsonb_typeof\(p_card->'expectedCurrentJobId'\).*?not in \('string','null'\)/s,
  );
  assert.match(
    parent,
    /current_pointer\.organization_id = p_org[\s\S]*?current_pointer\.project_id = p_project[\s\S]*?current_pointer\.sign_id = p_sign[\s\S]*?current_pointer\.photo_version_id = p_photo/,
  );
  assert.match(
    parent,
    /job\.cleanup_version_id is not distinct from p_cleanup/,
  );
  assert.match(parent, /job\.status = 'SUCCEEDED'/);
  assert.match(
    parent,
    /v_parent\.id::text is distinct from p_card->>'expectedCurrentJobId'/,
  );
  assert.match(parent, /v_has_night is distinct from p_requires_night/);
  const start = sqlFunction(sql, "private.start_mockup_generation");
  inOrder(
    start,
    "'mockup-photo:'",
    "'replayed', true",
    "private.require_mockup_card_parent",
    "insert into signage.mockup_generation_jobs",
  );
  assert.match(
    start,
    /p_manifest \? 'approvedDayScene'[\s\S]*?MOCKUP_CARD_UPDATE_INVALID/,
  );
  const claim = sqlFunction(sql, "private.claim_mockup_generation");
  inOrder(
    claim,
    "'mockup-photo:'",
    "private.require_mockup_card_parent",
    "set status = 'RUNNING'",
    "'cardBase', v_card_base",
  );
  for (const key of [
    "jobId",
    "artworkVersionId",
    "placement",
    "spec",
    "day",
    "night",
  ])
    assert.match(parent, new RegExp(`'${key}'`));
  assert.match(claim, /'cardUpdate', v_job\.manifest->'cardUpdate'/);
  assert.match(claim, /exception when sqlstate '40001' or sqlstate '22023'/);
});

test("worker completion and review both recheck the frozen parent before promotion", async () => {
  const sql = await source();
  for (const [name, terminal] of [
    [
      "complete_mockup_generation",
      "update signage.mockup_generation_jobs set status = p_status",
    ],
    [
      "accept_reviewed_mockup_generation",
      "update signage.mockup_generation_jobs\n  set status = 'SUCCEEDED'",
    ],
  ]) {
    const body = sqlFunction(sql, `private.${name}`);
    inOrder(
      body,
      "'mockup-photo:'",
      "private.require_mockup_card_parent",
      "private.require_mockup_card_result_layers",
      terminal,
      "insert into signage.mockup_generation_current",
    );
  }
});

test("cumulative paired restore validates both saved mode sets before changing the same photo", async () => {
  const sql = await source();
  const restore = sqlFunction(
    sql,
    "private.restore_mockup_generation_with_artwork",
  );
  inOrder(
    restore,
    "'mockup-photo:'",
    "v_current_job_id is distinct from p_expected_current_job_id",
    "v_current_artwork_version_ids is distinct from v_expected_artwork_version_ids",
    "v_restore_artwork_version_ids := array[v_job.artwork_version_id]",
    "v_job.manifest ? 'cardUpdate'",
    "private.mockup_card_restore_artwork_ids(v_job.day_result)",
    "private.mockup_card_restore_artwork_ids(v_job.night_result)",
    "v_night_layer_artwork_ids is distinct from v_day_layer_artwork_ids",
    "MOCKUP_ARTWORK_VERSION_NOT_FOUND",
    "MOCKUP_ARTWORK_ASSIGNMENT_STALE",
    "set superseded_at = now()",
    "assignment.artwork_version_id <> all(v_restore_artwork_version_ids)",
    "set superseded_at = null",
    "assignment.artwork_version_id = any(v_restore_artwork_version_ids)",
    "set job_id = p_job_id",
  );
  const ids = sqlFunction(sql, "private.mockup_card_restore_artwork_ids");
  assert.match(ids, /jsonb_typeof\(v_layers\) is distinct from 'array'/);
  assert.match(
    ids,
    /jsonb_typeof\(layer->'artworkVersionId'\) is distinct from 'string'/,
  );
  assert.match(ids, /select distinct \(layer->>'artworkVersionId'\)::bigint/);
  assert.match(
    restore,
    /other_photo\.photo_version_id <> p_photo_version_id[\s\S]*?same_photo\.photo_version_id = p_photo_version_id/,
  );
});

test("card migration is a mechanical forward copy", async () => {
  const files = (await readdir("supabase/migrations")).filter((name) =>
    /^\d{14}_mockup_card_generation\.sql$/.test(name),
  );
  assert.equal(files.length, 1);
  assert.equal(
    await readFile(`supabase/migrations/${files[0]}`, "utf8"),
    await composeSchemaMigration(process.cwd(), [file]),
  );
});

test("readback exposes authorized frozen text snapshots without exposing layer records", async () => {
  const read = sqlFunction(await source(), "private.read_mockup_generation");
  inOrder(
    read,
    "auth.uid() is null",
    "private.has_active_membership(organization_id)",
    "if v_job.id is null then return null",
    "jsonb_array_elements(v_job.day_result->'cardLayers')",
    "'cardTextLines', v_card_text_lines",
  );
  assert.match(read, /layer->>'kind' = 'text'/);
  assert.match(read, /line->>'id' = layer->>'id'/);
  assert.match(read, /jsonb_agg\(distinct layer->>'artworkVersionId'/);
  assert.match(
    read,
    /layer->>'artworkVersionId'\) ~ '\^\[1-9\]\[0-9\]\{0,18\}\$'/,
  );
  assert.match(
    read,
    /'cardTextArtworkVersionIds', v_card_text_artwork_version_ids/,
  );
  assert.doesNotMatch(read, /'underlayHash'|'region'|'path'|'cardLayers',/);
});
