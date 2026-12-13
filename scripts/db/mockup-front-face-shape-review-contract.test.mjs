import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const source = "190_mockup_front_face_shape_review.sql";
const migration = "20261213120000_mockup_front_face_shape_review.sql";
const checkNames = [
  "artworkIdentity",
  "frontFaceShape",
  "oldSignRemoved",
  "dayLightsOff",
  "nightSignPresent",
  "sceneConsistency",
  "returnAppearance",
];

test("front-face-shape migration is exactly generated from schema", async () => {
  assert.equal(
    await readFile(`supabase/migrations/${migration}`, "utf8"),
    await composeSchemaMigration(process.cwd(), [source]),
  );
});

test("reviewer registry is patched in place instead of inserting a duplicate route", async () => {
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  assert.match(
    sql,
    /select \* into v_model from private\.ai_model_registry[\s\S]*for update/,
  );
  assert.match(
    sql,
    /if not found then[\s\S]*MOCKUP_VISUAL_REVIEW_REGISTRY_MISSING/,
  );
  assert.match(
    sql,
    /update private\.ai_model_registry[\s\S]*where route_key = v_model\.route_key/,
  );
  assert.doesNotMatch(sql, /insert\s+into\s+private\.ai_model_registry/i);
});

test("seven review checks are required by reviewer schema, storage functions and selection", async () => {
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  for (const name of checkNames) {
    assert.ok(sql.includes(`'${name}'`), `missing ${name}`);
  }
  assert.match(
    sql,
    /'required',jsonb_build_array\('artworkIdentity','frontFaceShape','oldSignRemoved',[\s\S]*'returnAppearance'\)/,
  );
  const sevenCheckArrays = [
    ...sql.matchAll(
      /(?:array\[|jsonb_build_array\()'artworkIdentity','frontFaceShape'[\s\S]{0,220}?'returnAppearance'(?:\]|\))/g,
    ),
  ];
  assert.equal(sevenCheckArrays.length, 8);
  assert.match(
    sql,
    /frontFaceShape: Compare each installed element's projected front face/,
  );
  assert.match(sql, /including the frozen front-face shape and size/);
  assert.match(sql, /\(r->'checks'\)->>'frontFaceShape'='PASS'/);
  assert.match(
    sql,
    /create or replace function private\.mockup_generator_feedback_shape/,
  );
  assert.match(sql, /p_review->'generatorFeedback'->'DAY'/);
  assert.match(sql, /gf_day->>'verdict'<>'PASS'/);
  assert.match(
    sql,
    /create or replace function private\.mockup_candidate_improves/,
  );
  assert.match(sql, /v_new_confidence<=v_old_confidence/);
  assert.match(sql, /p_new->'review'->'generatorFeedback'/);
  assert.match(sql, /jsonb_typeof\(p_feedback->'failures'\)='array'/);
  assert.match(sql, /f->>'reason'/);
  assert.match(sql, /f->>'fix'/);
});

test("front-face-shape migration remains forward-only and non-destructive", async () => {
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  assert.doesNotMatch(sql, /\b(drop|truncate)\b/i);
  assert.doesNotMatch(sql, /delete\s+from/i);
  assert.doesNotMatch(sql, /alter\s+table/i);
  assert.doesNotMatch(sql, /insert\s+into\s+private\.ai_model_registry/i);
});
