import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const root = process.cwd();
const schema = "80_cleanup_illuminated_sign_prompt.sql";
const migration = "20261026170000_cleanup_illuminated_sign_prompt.sql";

test("Cleanup removes the complete light field caused by an illuminated sign", async () => {
  const sql = await readFile(`${root}/supabase/schemas/${schema}`, "utf8");

  assert.match(sql, /front light, backlight, halo, neon or LED bloom/i);
  assert.match(sql, /light spill, coloured or colored light cast/i);
  assert.match(sql, /full visible extent/i);
  assert.match(
    sql,
    /as if the sign and its illumination had never been present/i,
  );
  assert.match(
    sql,
    /preserve the time of day, exposure, and every unrelated light source/i,
  );
  assert.match(sql, /nearby unlit or least-affected reference areas/i);
  assert.match(
    sql,
    /completely unaffected reference areas outside the complete sign-light influence field[\s\S]*same material[\s\S]*same physical plane/i,
  );
  assert.match(
    sql,
    /white balance[\s\S]*exposure[\s\S]*brightness[\s\S]*contrast[\s\S]*saturation[\s\S]*black and white levels[\s\S]*local dynamic range[\s\S]*reflectance[\s\S]*specular response[\s\S]*texture[\s\S]*noise[\s\S]*sharpness/i,
  );
  assert.match(
    sql,
    /final full-frame self-check[\s\S]*any sign-related light[\s\S]*residue[\s\S]*visible transition[\s\S]*correct it before returning/i,
  );
  assert.match(
    sql,
    /no dark patch, bright patch, desaturated patch, hue shift/i,
  );
  assert.match(sql, /REMOVE_RESIDUAL[\s\S]*sign-caused illumination/i);
  assert.match(sql, /REPAIR_TEXTURE[\s\S]*remaining ambient light/i);
  assert.match(sql, /REPAIR_SEAM[\s\S]*lighting boundary/i);
  assert.match(sql, /complete sign-light influence field/i);
  assert.doesNotMatch(sql, /bounding box|ask for coordinates/i);
});

test("illuminated-sign prompt migration is generated from schema 80", async () => {
  assert.equal(
    await readFile(`${root}/supabase/migrations/${migration}`, "utf8"),
    await composeSchemaMigration(root, [schema]),
  );
});
