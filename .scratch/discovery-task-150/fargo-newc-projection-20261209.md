# Fargo NEWC projection correction — 2026-12-09

Task-150 continuation, not a new stage or a second task ledger. Parent owns the unique ledger, integration and commit. This package exclusively owns `discovery-archive-model.ts`, its existing `.test.ts` and this evidence prefix until handoff. No SQL, database/Auth/tenant, source read, outreach, UI layout or staging/commit work.

## Contract and preflight

- `OBSERVED`: prior contract replay drops `New fitness venue building`; simply bypassing the positive keyword gate would still label and score NEWC as TI. Prior evidence: `fargo-archive-contract-review-20261208.md`.
- `OUR DESIGN`: preserve only reviewed, source-backed Fargo NEWC candidates using `fargo-open-commercial-storefront-v2`, matching NEWC record/permit identity, explicit New Building facts and affirmative qualified customer use. Do not append a storefront keyword. Classify this branch as New Building, using the existing null score / UNSCORED contract. Actual TI behavior remains unchanged.
- Reject residential, repairs, shells, offices, warehouse, negated fitness, incompatible construction facts, invalid dates/provenance/permissions/hash. Contact and anonymous/member boundaries remain unchanged.
- Relevant UI baseline: `docs/ui-evidence/2026-12-03-discovery-contacts-rollout.md`, approved current discovery/contacts phase contract and `docs/FRONTEND.md`. Reuse the existing product DTO and UI; source correctness is `OUR DESIGN`, not a newly observed Vuely feature. No new UI surface or layout change.
- Critical path: failing source-shaped synthetic fixture → smallest mapper change → targeted + related regressions → type/lint/diff review → parent handoff. Tests and implementation share the two assigned files and remain sequential; independent read-only checks can run together. No shared external side effects.

Verification/results will be appended after the current-diff runs. Actual source bytes remain private; ordinary tests use synthetic records, locations and contacts.

## Implementation and observed behavior

`OUR DESIGN`: a narrow `archiveConstruction` classifier consumes the existing permitted source provenance and whitelisted facts. Fargo NEWC declarations cannot fall through to the old positive keyword path. Acceptance requires the reviewed Fargo v2 qualifier, Fargo region/source/origin, NEWC record ID matching permitNumber, explicit New Building permitType/workClass, canonical source-qualified planned use and compatible affirmative description. Residential/repair/shell/office/warehouse and negated uses are rejected. Actual Fargo REN and other existing TI records still use the original TI path.

New-building records use `signal='New building'`, retain original source/application/fact/provenance fields, and use the pre-existing `score=null`, `bucket='UNSCORED'`, null policy/breakdown contract. No weight or score policy was added. Contact parsing/publication/suppression, source scope, anonymous/member contracts, evidence identifiers and existing UI components were not changed.

| Current-diff case | Result |
| --- | --- |
| Source-qualified synthetic fitness NEWC | Retained; New building; unscored; UNKNOWN identity/supplier; zero contacts |
| Source-qualified Fargo retail NEWC | Actual New building label; no fabricated TI score |
| Append `storefront` to the NEWC use | Rejected; does not bypass qualification |
| Incompatible/negated use, engineering class, ID, date, origin, hash or permission | Rejected |
| Actual Fargo REN | Existing Tenant improvement / phase1-v3 / intent40 behavior retained |
| Unverified contact on otherwise qualified NEWC | Lead retained; contact withheld by the existing gate |

## TDD and verification

All commands below were run against this package's current source diff; logs use this evidence prefix.

| Command | Exit | Evidence |
| --- | --- | --- |
| `pnpm --dir apps/web exec vitest run src/lib/opportunities/discovery-archive-model.test.ts` before implementation | 1 | `.red.txt`: 113 tests, 4 expected failures: dropped fitness NEWC, retail NEWC mislabel, appended-keyword bypass and qualified-lead contact case |
| Same targeted command after implementation/final fixture typing | 0 | `.green.txt`: all 113 passed |
| `pnpm --dir apps/web test` | 0 | `.web-tests.txt`: 282 files passed / 4 skipped; 2,694 tests passed / 4 skipped. Existing gated cloud tests remain skipped; no gate was altered |
| `pnpm --dir apps/web typecheck` | 0 | `.typecheck.txt`: `tsc --noEmit` passed |
| `pnpm --dir apps/web exec eslint src/lib/opportunities/discovery-archive-model.ts src/lib/opportunities/discovery-archive-model.test.ts --max-warnings=0` | 0 | `.lint.txt`: no errors/warnings |
| `pnpm exec prettier --check apps/web/src/lib/opportunities/discovery-archive-model.ts apps/web/src/lib/opportunities/discovery-archive-model.test.ts` | 0 | Both matched files pass |
| `git diff --check -- apps/web/src/lib/opportunities/discovery-archive-model.ts apps/web/src/lib/opportunities/discovery-archive-model.test.ts` | 0 | No diff whitespace errors |
| `node .scratch/discovery-task-150/fargo-newc-projection-20261209.replay.cjs` | 0 | `.replay-result.json`: actual saved source application `2612-0165-NEWC` → one New building, null score/UNSCORED, zero contacts; exact raw report hash verified |

The first typecheck found an inference error in the new test helper: returning the existing generic `item` helper hid its added `facts` property from TypeScript. Replaced that test helper construction with an explicit object spread; current typecheck and the complete Web suite pass. Initial failure is preserved in `.typecheck-before-fixture-fix.txt`; no production cast or test gate was introduced. The first root-directory ESLint invocation printed the existing Next pages-path notice; the actual app-directory command above reran cleanly.

The actual-source replay reads the already captured private report and candidate facts, verifies its SHA256, then constructs only the existing source-backed field mapping in memory. It makes **zero** HTTP/DB/Auth/tenant calls and does not prove the lead has been inserted or an authenticated UI is working. `.replay-input.json` and `.replay.cjs` preserve the exact local replay inputs/command; raw original bytes remain in the existing private directory.

## Source review, limits and handoff

Scoped diff: `.diff.patch`. Source hashes/review: `.source-review.json`. Review found no remaining defect within the specified case; source rule and scoring boundaries remain explicit and conservative. No other source file, UI layout/entry, SQL/schema, scoring policy, ledger, staging or commit was changed by this package.

Three-way comparison: existing Discover UI contract and the source-only Fargo review are reused; the new source classification is OUR DESIGN, not a Vuely-observed claim. Current evidence is model tests and offline source replay. Browser/five-viewport acceptance, current live source health, archive insertion/readback, authenticated member/anonymous API behavior and real tenant adoption were not run here. Owner: parent/integration reviewer; release requires those applicable downstream checks when actual archived data is connected. This package does not mark the phase DONE or create a new phase.

Both assigned source files are returned to parent ownership after final verification. No push or commit was made.
