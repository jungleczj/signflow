import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import {
  composeSchemaMigration,
  generateSchemaMigration,
} from "./generate-schema-migration.mjs";

test("composes schema files in the explicit order with stable boundaries", async () => {
  const root = await mkdtemp(join(tmpdir(), "signflow-schema-compose-"));
  const schemaDirectory = join(root, "supabase", "schemas");
  await mkdir(schemaDirectory, { recursive: true });
  await writeFile(join(schemaDirectory, "10_a.sql"), "select 'a';\n");
  await writeFile(join(schemaDirectory, "20_b.sql"), "select 'b';\n");

  const sql = await composeSchemaMigration(root, ["20_b.sql", "10_a.sql"]);

  assert.equal(
    sql,
    "-- source: supabase/schemas/20_b.sql\nselect 'b';\n\n" +
      "-- source: supabase/schemas/10_a.sql\nselect 'a';\n",
  );
});

test("writes exactly the composed migration and refuses an existing output", async () => {
  const root = await mkdtemp(join(tmpdir(), "signflow-schema-write-"));
  const schemaDirectory = join(root, "supabase", "schemas");
  const migrationDirectory = join(root, "supabase", "migrations");
  await mkdir(schemaDirectory, { recursive: true });
  await mkdir(migrationDirectory, { recursive: true });
  await writeFile(join(schemaDirectory, "10_a.sql"), "select 1;\n");

  const output = "20260902090000_example.sql";
  await generateSchemaMigration(root, output, ["10_a.sql"]);
  assert.equal(
    await readFile(join(migrationDirectory, output), "utf8"),
    "-- source: supabase/schemas/10_a.sql\nselect 1;\n",
  );

  await assert.rejects(
    generateSchemaMigration(root, output, ["10_a.sql"]),
    /MIGRATION_ALREADY_EXISTS/,
  );
});

test("committed opportunity migration is an exact ordered schema composition", async () => {
  const files = [
    "10_source_registry.sql",
    "11_signal_evidence.sql",
    "12_opportunity.sql",
    "13_review.sql",
    "90_grants.sql",
  ];
  const expected = await composeSchemaMigration(process.cwd(), files);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260902093000_opportunity_foundation.sql",
    ),
    "utf8",
  );

  assert.equal(actual, expected);
});

test("committed ingestion migration is an exact ordered schema composition", async () => {
  const files = [
    "20_idempotency_outbox.sql",
    "21_source_health.sql",
    "91_ingestion_grants.sql",
  ];
  const expected = await composeSchemaMigration(process.cwd(), files);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260902110000_ingestion_foundation.sql",
    ),
    "utf8",
  );

  assert.equal(actual, expected);
});

test("committed review scoring migration is an exact ordered schema composition", async () => {
  const files = ["22_review_scoring.sql", "92_review_scoring_grants.sql"];
  const expected = await composeSchemaMigration(process.cwd(), files);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260903090000_review_scoring.sql",
    ),
    "utf8",
  );

  assert.equal(actual, expected);
});

test("committed Data API migration is an exact ordered schema composition", async () => {
  const files = ["23_data_api.sql", "93_data_api_grants.sql"];
  const expected = await composeSchemaMigration(process.cwd(), files);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260904090000_data_api.sql",
    ),
    "utf8",
  );

  assert.equal(actual, expected);
});

test("terminal operation guard migration is an exact schema composition", async () => {
  const files = ["24_opportunity_terminal_operations.sql"];
  const expected = await composeSchemaMigration(process.cwd(), files);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260904162000_opportunity_terminal_operations.sql",
    ),
    "utf8",
  ).catch(() => "");

  assert.equal(actual, expected);
});

test("live opportunity pipeline migration is an exact schema composition", async () => {
  const files = [
    "25_live_opportunity_pipeline.sql",
    "94_live_pipeline_grants.sql",
  ];
  const expected = await composeSchemaMigration(process.cwd(), files);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260904174500_live_opportunity_pipeline.sql",
    ),
    "utf8",
  ).catch(() => "");

  assert.equal(actual, expected);
});

test("source sync state migration is an exact schema composition", async () => {
  const files = ["26_source_sync_state.sql", "95_source_sync_state_grants.sql"];
  const expected = await composeSchemaMigration(process.cwd(), files);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260904193000_source_sync_state.sql",
    ),
    "utf8",
  ).catch(() => "");

  assert.equal(actual, expected);
});

test("score policy security migration is an exact schema composition", async () => {
  const files = ["27_score_policy_security.sql"];
  const expected = await composeSchemaMigration(process.cwd(), files);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260907074847_secure_opportunity_score_policies.sql",
    ),
    "utf8",
  ).catch(() => "");

  assert.equal(actual, expected);
});

test("opportunity workspace API migration is an exact ordered schema composition", async () => {
  const files = [
    "28_opportunity_workspace_api.sql",
    "96_opportunity_workspace_api_grants.sql",
  ];
  const expected = await composeSchemaMigration(process.cwd(), files);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260908005000_opportunity_workspace_api.sql",
    ),
    "utf8",
  ).catch(() => "");

  assert.equal(actual, expected);
});

test("opportunity workspace pagination migration is an exact ordered schema composition", async () => {
  const files = [
    "29_opportunity_workspace_pagination.sql",
    "97_opportunity_workspace_pagination_grants.sql",
  ];
  const expected = await composeSchemaMigration(process.cwd(), files);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260909093000_opportunity_workspace_pagination.sql",
    ),
    "utf8",
  ).catch(() => "");

  assert.equal(actual, expected);
});

test("source sync failure migration is an exact ordered schema composition", async () => {
  const files = [
    "30_source_sync_failure.sql",
    "98_source_sync_failure_grants.sql",
  ];
  const expected = await composeSchemaMigration(process.cwd(), files);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260914103000_source_sync_failure.sql",
    ),
    "utf8",
  ).catch(() => "");

  assert.equal(actual, expected);
});

test("real Survey and Mockup migration is an exact schema composition", async () => {
  const files = ["37_mockup_domain.sql"];
  const expected = await composeSchemaMigration(process.cwd(), files);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260921120000_real_survey_mockup.sql",
    ),
    "utf8",
  ).catch(() => "");

  assert.equal(actual, expected);
});

test("Mockup command migration is an exact schema composition", async () => {
  const files = ["38_mockup_commands.sql"];
  const expected = await composeSchemaMigration(process.cwd(), files);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260921123000_mockup_commands.sql",
    ),
    "utf8",
  ).catch(() => "");

  assert.equal(actual, expected);
});

test("Mockup workspace projection fix is an exact forward migration", async () => {
  const files = ["39_mockup_workspace_projection_fix.sql"];
  const expected = await composeSchemaMigration(process.cwd(), files);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260921150500_mockup_workspace_projection_fix.sql",
    ),
    "utf8",
  ).catch(() => "");

  assert.equal(actual, expected);
});

test("Mockup cleanup finalizer is an exact forward migration", async () => {
  const files = ["40_mockup_cleanup_finalizer.sql"];
  const expected = await composeSchemaMigration(process.cwd(), files);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260923123000_mockup_cleanup_finalizer.sql",
    ),
    "utf8",
  ).catch(() => "");

  assert.equal(actual, expected);
});

test("Mockup cleanup projection is an exact forward migration", async () => {
  const files = ["41_mockup_workspace_cleanup_projection.sql"];
  const expected = await composeSchemaMigration(process.cwd(), files);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase",
      "migrations",
      "20260923133000_mockup_workspace_cleanup_projection.sql",
    ),
    "utf8",
  ).catch(() => "");

  assert.equal(actual, expected);
});
