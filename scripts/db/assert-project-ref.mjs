import { pathToFileURL } from "node:url";

export const SIGNFLOW_SUPABASE_PROJECT_REF = "cqgahycxekkmjgowwldo";

export function assertProjectRef(value) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error("PROJECT_REF_REQUIRED: SUPABASE_PROJECT_REF is required");
  }

  if (value !== SIGNFLOW_SUPABASE_PROJECT_REF) {
    throw new Error(
      `PROJECT_REF_MISMATCH: expected ${SIGNFLOW_SUPABASE_PROJECT_REF}`,
    );
  }

  return SIGNFLOW_SUPABASE_PROJECT_REF;
}

function isMainModule() {
  return (
    Boolean(process.argv[1]) &&
    import.meta.url === pathToFileURL(process.argv[1]).href
  );
}

if (isMainModule()) {
  assertProjectRef(process.env.SUPABASE_PROJECT_REF);
  console.log(`Project ref verified: ${SIGNFLOW_SUPABASE_PROJECT_REF}`);
}
