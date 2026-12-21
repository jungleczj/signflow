import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const postcheckPath =
  ".scratch/mockup-editor/owner-task44-composition-readback-postcheck-2026-11-03.sql";

test("Task 44 postcheck verifies the API wrapper and role grants", async () => {
  const sql = (await readFile(postcheckPath, "utf8"))
    .replace(/\s+/g, " ")
    .toLowerCase();

  assert.match(
    sql,
    /to_regprocedure\(\s*'private\.read_mockup_generation\(bigint,bigint,bigint,bigint\)'\s*\)::oid as private_fn/,
  );
  assert.match(
    sql,
    /to_regprocedure\(\s*'api\.read_mockup_generation\(bigint,bigint,bigint,bigint\)'\s*\)::oid as api_fn/,
  );
  assert.match(sql, /private_fn is not null as private_read_function_exists/);
  assert.match(sql, /api_fn is not null as api_wrapper_exists/);
  assert.match(sql, /where p\.oid = api_fn[\s\S]*?and not p\.prosecdef/);
  assert.match(
    sql,
    /pg_get_functiondef\(p\.oid\) ilike '%select private\.read_mockup_generation\(%'/,
  );

  for (const [fn, role, label, denied] of [
    ["private_fn", "authenticated", "authenticated_can_read", false],
    ["private_fn", "anon", "anonymous_cannot_read", true],
    ["private_fn", "service_role", "service_role_grant_unchanged", true],
    ["api_fn", "authenticated", "authenticated_can_call_api_wrapper", false],
    ["api_fn", "anon", "anonymous_cannot_call_api_wrapper", true],
    ["api_fn", "service_role", "service_role_cannot_call_api_wrapper", true],
  ]) {
    const operator = denied ? "not " : "";
    assert.match(
      sql,
      new RegExp(
        `${fn} is not null and ${operator}coalesce\\( has_function_privilege\\('${role}', ${fn}, 'execute'\\), false \\) as ${label}`,
      ),
    );
  }

  assert.equal(
    [...sql.matchAll(/has_function_privilege\(/g)].length,
    6,
    "all private and API role checks must use the nullable OID overload",
  );
  assert.doesNotMatch(
    sql,
    /has_function_privilege\([^,]+,\s*'(?:private|api)\./,
    "privilege checks must not resolve a missing function by text signature",
  );
});

test("postcheck rejects the known pre-schema92 read function", async () => {
  const [postcheck, legacySchema] = await Promise.all([
    readFile(postcheckPath, "utf8"),
    readFile("supabase/schemas/89_mockup_generation_without_cleanup.sql", "utf8"),
  ]);
  const legacyReadFunction = legacySchema.match(
    /create or replace function private\.read_mockup_generation\([\s\S]*?end;\s*\$\$;/i,
  )?.[0];
  assert.ok(legacyReadFunction, "legacy schema must contain the old read RPC");

  const requiredMappings = [
    {
      postcheck: /ilike '%''spec'', v_job\.manifest->''spec''%'/i,
      legacy: /'spec',\s*v_job\.manifest->'spec'/i,
    },
    {
      postcheck: /ilike '%''nightView'', v_job\.manifest->''nightView''%'/i,
      legacy: /'nightView',\s*v_job\.manifest->'nightView'/i,
    },
    {
      postcheck:
        /ilike '%''artworkVersionId'', v_job\.artwork_version_id::text%'/i,
      legacy: /'artworkVersionId',\s*v_job\.artwork_version_id::text/i,
    },
  ];

  for (const mapping of requiredMappings) {
    assert.match(postcheck, mapping.postcheck);
    assert.doesNotMatch(legacyReadFunction, mapping.legacy);
  }
});
