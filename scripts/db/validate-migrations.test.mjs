import assert from "node:assert/strict";
import test from "node:test";

async function loadSubject() {
  try {
    return await import("./validate-migrations.mjs");
  } catch (error) {
    assert.fail(`migration validator is not implemented: ${error.message}`);
  }
}

test("rejects every destructive SQL class in the cloud-only baseline", async () => {
  const { validateMigrationSql } = await loadSubject();
  const cases = [
    ["drop table app.signals;", "DROP_OBJECT"],
    ["truncate app.signals;", "TRUNCATE"],
    ["delete from app.signals;", "UNBOUNDED_DELETE"],
    ["update app.signals set status = 'gone';", "UNBOUNDED_UPDATE"],
    ["alter table app.signals disable row level security;", "RLS_DISABLED"],
    ["grant all on app.signals to public;", "PUBLIC_PRIVILEGE"],
  ];

  for (const [sql, expectedCode] of cases) {
    const findings = validateMigrationSql("20260901000000_unsafe.sql", sql);
    assert.equal(findings.length, 1, sql);
    assert.equal(findings[0].code, expectedCode, sql);
  }
});

test("accepts additive schema changes with bounded data updates", async () => {
  const { validateMigrationSql } = await loadSubject();
  const sql = `
    create table app.signals (id uuid primary key);
    alter table app.signals enable row level security;
    update app.signals set id = id where id = '00000000-0000-0000-0000-000000000000';
  `;

  assert.deepEqual(
    validateMigrationSql("20260901000000_add_signals.sql", sql),
    [],
  );
});
