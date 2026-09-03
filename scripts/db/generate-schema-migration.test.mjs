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
