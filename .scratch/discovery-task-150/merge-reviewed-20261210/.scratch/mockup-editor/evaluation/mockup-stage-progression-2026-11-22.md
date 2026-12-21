# Mockup completion and Proposal progression

**Status:** IN_REVIEW  
**Owner:** Codex  
**Scope:** Project overview stage state and Proposal summary only.

## Contract

- **OUR DESIGN:** Sign Mockups completes when each distinct active Sign has at least one current, persisted generated result or a current legacy render explicitly accepted by the user. A generated result must still match the current photo, Cleanup, and Survey evidence.
- A queued, running, failed, or manual-review candidate without a current accepted pointer does not complete a Sign. An accepted current result remains usable while a newer attempt is pending, under review, or failed.
- Removed Signs and stale Cleanup/photo/Survey outputs do not count. Multiple photos on one Sign count as one covered Sign; projects with no active Signs are not considered complete.
- When every active Sign is covered, Sign Mockups becomes COMPLETE and Proposal becomes CURRENT. The Proposal summary says `Ready to prepare` until concept selection and pricing are independently ready; no price, concept selection, or persisted workflow milestone is fabricated.

## Evidence

- **OBSERVED:** The local SignFlow browser at `/projects/11?stage=proposal` showed `✓ Sign Mockups · 5 ready` and `Proposal · Ready to prepare`. The Proposal stage remained gated on selecting a persisted concept and pricing, with no `Needs mockup` or internal review status displayed.
- **OBSERVED:** The Project overview showed five current Sign mockups marked Day + Night. Sign 6 also had a failed newer attempt; its earlier accepted current pair remained available and counted, preserving the saved result.
- **OBSERVED:** On the desktop browser, Sign Mockups showed a green check and the next Proposal step; no database writes were made.
- **INFERRED:** Deriving stage readiness from the current authenticated workspace read model keeps the visible stepper aligned with saved artifacts while preserving the independent Proposal pricing gate.

## Verification

- Isolated full Web suite: 167 files passed, 2 existing cloud-gated files skipped; 1611 tests passed, 2 skipped (exit 0; rerun after the mockup overview layout update).
- Isolated TypeScript check (`tsc --noEmit -p tsconfig.json`) and scoped ESLint passed (exit 0).
- Stage/coverage unit tests: 75 passed. Root runtime sync checks: 60 targeted tests, TypeScript, and scoped ESLint passed.
- Five-viewport Playwright overflow check was attempted against the local app, but Chromium could not launch in the macOS sandbox (`bootstrap_check_in ... Permission denied`, exit 1). The active Chrome browser confirmed the desktop state; 5-viewport and console-error evidence remains outstanding.

## Remaining gate

The accepted Sign coverage and stage summary are verified on the local project. Full UI-stage sign-off remains IN_REVIEW until the five required viewport and console checks can run in a permitted browser harness.
