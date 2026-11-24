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
- **EARLIER CHECK (superseded):** a `curl` attempt to port 3018 could not connect from that execution sandbox; the authenticated browser verification below now covers the active port and route.
- **OBSERVED — authenticated browser verification (2026-11-01):** Opened `http://127.0.0.1:3000/projects/11?stage=mockups` in a new Chrome tab. The browser landed at `http://127.0.0.1:3000/projects/11?stage=details#mockups`; after workspace load, the Project Details page contained the `Mockups` section (`id=mockups`). No project write or model request occurred.
- **Next action:** Product Owner final acceptance. Keep `IN_REVIEW` until accepted.
