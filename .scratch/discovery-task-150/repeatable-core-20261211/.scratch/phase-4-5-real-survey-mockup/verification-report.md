# Phase 4–5 verification report

Date: 2026-09-24 (Asia/Shanghai)  
Verdict: `IN_REVIEW`; all six Survey/Mockup migrations and the private bucket are runtime-verified. The remaining real-flow gate is a Product Owner-authorized run with an actual Sign, storefront photo and customer artwork.

## Current-diff evidence

| Check | Command | Result |
| --- | --- | --- |
| Full Web unit/integration suite | `cd apps/web && npm test` | exit `0`; `64` files / `276` tests passed; `2` explicitly gated cloud tests skipped |
| Database contracts/composition | `node --test scripts/db/*.test.mjs` | exit `0`; `91/91` passed |
| Typecheck | `cd apps/web && npm run typecheck` | exit `0` |
| Full lint | `cd apps/web && npm run lint` | exit `0`; warnings `0` |
| Production build | `cd apps/web && npm run build` | exit `0`; cleanup route compiled at `/api/projects/[projectId]/mockup/cleanup` |
| UI E2E | `E2E_BASE_URL=http://127.0.0.1:3019 npx playwright test tests/e2e/g4-survey-mockup.spec.ts tests/e2e/g4-real-survey-mockup.spec.ts` | exit `0`; `8` UI tests passed; `1` real test explicitly skipped because the required real session/project/asset environment was not supplied |
| Responsive overflow | same UI E2E | `360×800`, `390×844`, `768×1024`, `1280×720`, `1440×900`: horizontal overflow `0/5` |
| Diff whitespace | `git diff --check` | exit `0` after final evidence update |
| Cloud structure read-only | `node .scratch/phase-4-5-real-survey-mockup/verify-runtime-metadata.mjs` | exit `0`; `project_mockup_workspace`, `apply_mockup_command`, `complete_mockup_cleanup` exist; `project-assets` is private with 12 MB limit and the reviewed MIME list |
| Real Project workspace | in-app browser reload of an authenticated existing Project | workspace opens without the former `42703`; Details and Survey are reachable through the shared shell |
| Browser console | in-app browser logs for real Projects 3 and 4 | zero error-level entries |
| Add Sign focused contracts | `vitest …project-http… …supabase-project-port… …project-sign-client…` plus `node --test …project-sign-command…` | exit `0`; 32 Web tests and 4 SQL contract/composition tests passed |

## What the evidence proves

- Real JPEG/PNG site photos and PNG/JPEG/SVG artwork have authenticated, tenant-bound, content-addressed upload paths and immutable version commands.
- Survey records a real photo, reference-line calibration and site conditions. Missing calibration remains `VISUAL_ONLY`; only `FIELD_CALIBRATED` concepts can expose firm pricing.
- Mockup uses real uploaded assets. Placement is draggable and keyboard-operable; scale, rotation, color and optional raceway are deterministic scene parameters.
- DAY/NIGHT and calibrated DIMENSIONS results are persisted as `RenderJob`/`RenderAsset` records and can be reopened. Refine creates a version while freezing artwork and geometry.
- Human `Accept concept` is required before the result can become pricing-ready. Legacy milestone strings alone now display `Needs attention` rather than completing Survey/Mockups.
- FLUX Fill execution is server-side, finite, allow-listed and fail-closed. The remove mask is an exact source-size PNG. Server-side pixel QA rejects changes outside the selected mask before a cleanup can reach `SUCCEEDED`.
- The same fixed-sidebar application shell and four-plus-one navigation remain in use.
- Existing Projects can now receive a real user-entered Sign through a tenant-derived, version-locked, idempotent and audited command. No placeholder Sign is created automatically.
- Zero-Sign Survey and Mockups states reuse the same inline Add Sign form as Details. After creation, Survey reloads into `Upload photo` and Mockups reloads into `Upload artwork`.
- Artwork can be saved before a Survey photo. In that state the UI exposes `Complete Survey` and keeps Mockup generation disabled rather than fabricating a storefront asset.

## Runtime blockers and remaining gaps

| Gap | Impact | Owner | Release condition | Next verification |
| --- | --- | --- | --- | --- |
| Real E2E environment not supplied | no claim that cloud upload/reopen/render/accept works | Product Owner + QA | provide `G4_SESSION_COOKIE`, `G4_PROJECT_ID`, `G4_PHOTO_PATH`, `G4_ARTWORK_PATH` with `RUN_G4_REAL=I_AM_THE_PRODUCT_OWNER` | run `g4-real-survey-mockup.spec.ts` with zero route interception |
| FLUX fixed evaluation and credentials not approved | cleanup remains explicitly unavailable; deterministic base Mockup still works | Imaging owner + Product Owner | evaluation evidence plus four server-only enablement variables | run a real cleanup and demonstrate protected-region rejection fixture |
| Calibration is scale-only, not full perspective square-up | oblique facade dimensions are not production-accurate | Geometry owner | perspective correction and field trial | real measured-photo error gate |
| Pricing/Proposal/signatures/handoff are still legacy or absent | the full commercial chain is not complete | downstream phase owners | immutable QuoteVersion/ProposalVersion, double signatures, ExecutedAgreement and frozen handoff | full vertical E2E |

Skipped cloud/provider checks are gates, not passes. Mocked UI E2E is used only for interaction and responsive regression.

## Latest runtime observation

- `OBSERVED`: the three projection/finalizer RPCs and `add_project_sign` exist, and the private asset bucket matches its reviewed constraints.
- `OBSERVED`: a real authenticated Project reloads without the former workspace projection error.
- `OBSERVED`: real Project 3 has Signs; its Survey renders `Upload photo`, and its Mockups stage renders `Upload artwork`, `Complete Survey`, and a disabled Generate action while no site photo exists.
- `OBSERVED`: real Project 4 has zero Signs; Details renders the shared Add Sign form. No production Sign was submitted because the exact business input and action-time write authorization were not supplied.
