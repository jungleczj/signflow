# Task 20 — Canonicalize the legacy Mockups stage URL

- **Owner:** Frontend engineering
- **Status:** `IN_REVIEW`
- **Request:** Opening `/projects/:projectId?stage=mockups` must redirect to `/projects/:projectId?stage=details#mockups` so users land on the Mockups section in the Project Details overview instead of the retired standalone Mockups stage.
- **Scope:** Frontend route normalization only. Preserve the existing details overview, Mockups section, stage navigation behavior, and all backend behavior.
- **Acceptance:**
  1. A request to a legacy `?stage=mockups` URL is redirected to `?stage=details#mockups` before loading workspace data.
  2. Project IDs are URL-encoded in the canonical target.
  3. Existing `projectStageHref` behavior for all other stages remains unchanged.
  4. A focused unit test covers the canonical URL, and typecheck/lint pass on the changed files.
- **Current result:** `projectMockupsOverviewHref` defines the encoded canonical target. The Project route redirects legacy `stage=mockups` requests before session/workspace loading. Other stage URLs are unchanged.
- **OBSERVED — current diff verification:** `./node_modules/.bin/vitest run apps/web/app/projects/project-ui-model.test.ts 'apps/web/app/projects/[projectId]/page.test.tsx'` → exit `0`, 12 tests passed; `./node_modules/.bin/tsc --noEmit -p apps/web/tsconfig.json` → exit `0`; targeted ESLint → exit `0` (repository's existing missing root `pages/` directory warning); `git diff --check` → exit `0`.
- **NOT VERIFIED:** `curl http://localhost:3018/projects/41?stage=mockups` could not connect from this execution sandbox, despite a local listener. The real route response and anchor scroll have not yet been browser-verified.
- **Next action:** Verify the redirect in the browser against the active app and confirm it lands on the Mockups anchor. Keep `IN_REVIEW` until Product Owner route verification and acceptance.
