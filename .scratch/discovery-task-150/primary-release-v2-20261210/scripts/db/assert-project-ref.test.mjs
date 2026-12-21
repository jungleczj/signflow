import assert from "node:assert/strict";
import test from "node:test";

async function loadSubject() {
  try {
    return await import("./assert-project-ref.mjs");
  } catch (error) {
    assert.fail(`project-ref guard is not implemented: ${error.message}`);
  }
}

test("accepts only the fixed SignFlow production project ref", async () => {
  const { assertProjectRef } = await loadSubject();

  assert.equal(
    assertProjectRef("cqgahycxekkmjgowwldo"),
    "cqgahycxekkmjgowwldo",
  );
  assert.throws(
    () => assertProjectRef("another-project"),
    /PROJECT_REF_MISMATCH/,
  );
  assert.throws(() => assertProjectRef(""), /PROJECT_REF_REQUIRED/);
});
