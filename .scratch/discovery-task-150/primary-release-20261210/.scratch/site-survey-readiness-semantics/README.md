# Site Survey readiness semantics

Status: `IN_REVIEW` on 2026-10-08. The 2026-10-06 Width-only decision below is
superseded by the Product Owner's 2026-10-08 clarification: a current-photo,
positive-length `WIDTH` **or** `HEIGHT` measurement marked Core makes that Sign
Survey Ready. This does not change the downstream pricing or firm-quote accuracy
gate. Production behavior and UI acceptance remain to be verified separately.

## 2026-10-08 superseding rule and regression scope

- OUR DESIGN (Product Owner confirmed): a saved current-photo Width or Height
  measurement with positive real length and `coreMeasurement=true` is qualifying
  Survey evidence. Core defaults to unchecked for newly drawn lines; editing a
  saved line retains its stored Core value.
- A qualifying photo thumbnail shows its saved measurement lines and dimensions,
  and must not also show `Add measurement`. If no qualifying line exists, it
  shows `Add measurement` and the Sign remains `Needs calibration`.
- The same current photo/version evidence drives Sign status, Ready Signs,
  Project Details Site Survey progress, stage navigation, and unpublished
  downstream availability. Replaced/deleted/stale measurements revoke current
  readiness; published Proposal/Handoff versions remain immutable.
- This later rule supersedes every `WIDTH`-only acceptance criterion below;
  the historical 2026-10-06 verification log is retained as past evidence, not
  as a current product invariant.

## Task contract

- Goal: a Sign is Survey `Ready` when one of its currently associated photos
  has a saved `WIDTH` measurement with `coreMeasurement=true` and a positive
  real entered length. Saving that measurement must update the Sign count and
  Project/Site Survey summaries after the existing workspace refresh.
- Non-goals: changing photo editor/measurement overlay behavior, HTTP/client
  commands, database schema, Mockup pricing accuracy, immutable Proposal or
  Handoff versions, or the `VISUAL_ONLY` firm-quote rule.
- OBSERVED: Vuely requires one core measurement and supports additional
  measurement arrows; the current schema already persists and returns
  `dimensionKind`, `coreMeasurement`, and `realLengthInches` for active Survey
  measurement events.
- INFERRED: the Mockup workspace projection already passes those fields through,
  but the TypeScript read model discards them and the Survey UI currently treats
  only `FIELD_CALIBRATED` measurements as ready.
- OUR DESIGN (Product Owner confirmed): `CALIBRATION_REVIEW_REQUIRED` remains
  accuracy metadata for downstream pricing/firm-quote decisions, not a separate
  Site Survey action or readiness status. `HEIGHT`, non-core, stale-photo, and
  missing/invalid real-size measurements do not make a Sign ready and remain
  `Needs calibration`. A thumbnail without the qualifying measurement displays
  `Add measurement`.

## Ownership and sequence

- Owned: Survey readiness/status model and tests, Mockup read model and tests,
  Project Survey reference/status rendering, Project Overview Survey summary,
  and this task record.
- Excluded: `survey-photo-editor.tsx` and its CSS/tests, Survey photo dialog
  measurement overlays, Survey photo HTTP/client, schema/migrations, Proposal,
  Pricing, and Handoff implementation.
- Sequence: inspect schema/read model -> RED focused tests -> minimal model/UI
  implementation -> focused tests -> web test/typecheck/lint -> diff/risk review.

## Acceptance checks

1. Current-photo `WIDTH` + core + positive real length counts Ready even while
   accuracy is `CALIBRATION_REVIEW_REQUIRED`.
2. `HEIGHT`, non-core Width, stale-photo measurement, and legacy accuracy alone
   do not count Ready.
3. Site Survey status has only `Needs photo`, `Needs calibration`, or `Ready`;
   no `Calibration review required` user action remains.
4. A non-qualifying photo thumbnail visibly says `Add measurement`.
5. The same readiness count drives the status dialog, Project Details Survey
   card, stage summary, and downstream availability without mutating already
   published Proposal/Handoff artifacts.

## Verification log

- RED: the four focused Vitest files failed because the read model dropped
  Width/core metadata, a review-required core Width counted `0/1`, the Project
  card stayed `3/4`, and the Sign UI showed `Calibration review required`.
- GREEN: `./node_modules/.bin/vitest run apps/web` exited 0: 89 files and 480
  tests passed; two explicit cloud gate tests were skipped.
- `./node_modules/.bin/tsc --noEmit -p apps/web/tsconfig.json` exited 0.
- Changed-file ESLint exited 0 with `--max-warnings=0`. Repository-wide ESLint
  remains blocked by the existing `project-workspace.tsx:242` exhaustive-deps
  warning, which is outside this task's ownership.
- The task record passed Prettier; a targeted trailing-whitespace scan returned
  no matches. Several pre-existing untracked Project files are not globally
  Prettier-formatted and were not bulk-rewritten during concurrent work.
- The repository Node/DB suite ran 177 tests: 176 passed and the existing
  `committed Project dual-entry migration is the exact reviewed composition`
  check failed because schema 32 and its committed migration differ. The task
  did not modify schema or migration files. A follow-up Turbo package run was
  stopped after package scripts attempted unavailable npm registry access;
  the complete Web package suite above remained green.
