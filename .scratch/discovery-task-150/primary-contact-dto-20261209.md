# Direct primary-application contact DTO — 2026-12-09

Parent owns schema162/SQL/cloud/archive and the unique task ledger/commit. This package owns only the archive/contact read-model source and test files; `read-model.ts` requires no change. Existing uncommitted Fargo NEWC corrections in the two archive-model files are preserved. Project conversion has a separate existing eligibility check and is outside this package.

## Contract and parallel preflight

`OUR DESIGN`: add an explicit `PRIMARY_APPLICATION_RECORD` verification discriminant with rule/method, score:null, exact official original provenance and field selector; no fake score100 or independent-family counts. Preserve actual sourceRole, UNKNOWN purchasing/reachability, permission and suppression. New branch accepts only PHONE/EMAIL and an exact supporting evidence proof on an explicitly allowed original official source origin/path. DB owns raw byte/field-value and lead-relation verification; frontend rechecks its signed-in DTO's source/record/URL/hash/time/permission consistency. External multisource gates remain unchanged; anonymous contacts are not opened. No confidence scoring, UI layout, source read, SQL/cloud write, ledger/staging or commit here.

Independent root SQL/archive and this DTO package own different files. Main path: source-shaped synthetic RED → minimal discriminated reader → targeted/full Web/type/lint → source diff review → parent integration. Root's live API/browser verification is a separate final join gate.

## Implemented behavior

The existing contact candidate type now has an explicit primary-application verification union: `state/method='PRIMARY_APPLICATION_RECORD'`, rule `primary-application-record-v1`, `score:null`, original `sourceRole`, `hasConflict:false` and exact `primaryRecord` with fieldSelector. Independent family fields are absent and rejected if fabricated. No policy weight, confidence calculation or fake score was introduced.

The archive mapper validates the new discriminant before its existing external multisource path. It accepts one exact primary evidence proof, preserving the original official sourceKey and source role, without calling external multisource checks or ranking. It requires the actual role to equal verification.sourceRole, valid PHONE/EMAIL, public-business read permission, actual source proof and nonempty selector. It retains suppression and UNKNOWN buyer/reachability; no original GC/property owner becomes a tenant or decision maker. Name-only subjects stay archived separately and do not manufacture a contactValue.

The Contacts reader rechecks the same proof against the contact provenance and this opportunity's supporting contactEvidence, including record ID, URL, hash, UTC instant, read-permission status and policy URL. If the evidence includes fieldSelector it must also match; the regular SQL provenance can omit it because the required verification.primaryRecord selector is checked by the DB against raw extraction. Permission labels remain read permission only. The new method/null score survives into Contacts; no multisource/fake100 metadata is added.

Allowed official contracts are explicit: TDLR exact TABS project record; Fargo PrmtView with published ref; New Orleans submitted-case PrmtView/LicView; NYC w9ak-ipjd, Chicago ydr8-5enu and Seattle76t5-zqzr API paths. Merchant websites, foreign origins, unrelated official paths, unknown source keys and unknown Seattle detail paths do not qualify as primary. Parent's SQL owns raw byte/field-value validation and exact parent/lead relation; client checks do not claim to reconstruct those private facts.

Anonymous `organizationId='public'` primary contacts are refused, while existing anonymous/member API/RLS boundaries are unchanged. Existing external `VERIFIED_MULTI_SOURCE` checks, evidence-family rules and suppression behavior remain intact. `read-model.ts`, Project conversion, UI components/layout, SQL/schema and all other files were not modified. The earlier uncommitted Fargo NEWC correction in the archive model/test was retained.

## Current-diff verification

| Command | Exit | Result / evidence |
| --- | --- | --- |
| `pnpm --dir apps/web exec vitest run src/lib/opportunities/discovery-archive-model.test.ts src/lib/opportunities/contact-read-model.test.ts` before implementation | 1 | `.red.txt`: 234 tests, 4 expected failures for direct PHONE/EMAIL projection, Contacts preservation and suppression |
| Same targeted command for the added fake-family boundary | 1 | `.family-red.txt`: one expected failure before rejecting invented independent counts |
| Focused contact-reader suite with malformed primary phone assertion | 1 | `.phone-red.txt`: one expected failure before matching the archive PHONE format gate |
| Same complete targeted command, final implementation | 0 | `.green.txt`: all **242** tests passed (136 archive / 106 contact reader) |
| `pnpm --dir apps/web test` | 0 | `.web-tests.txt`: **2,718 passed / 4 existing skipped**; 282 files passed / 4 skipped |
| `pnpm --dir apps/web typecheck` | 0 | `.typecheck.txt`: no TypeScript errors |
| `pnpm --dir apps/web exec eslint src/lib/opportunities/discovery-archive-model.ts src/lib/opportunities/discovery-archive-model.test.ts src/lib/opportunities/contact-read-model.ts src/lib/opportunities/contact-read-model.test.ts --max-warnings=0` | 0 | `.lint.txt`: no errors or warnings |
| `pnpm exec prettier --check` on those four files | 0 | All matched files pass |
| `git diff --check --` those four files | 0 | No whitespace errors |

First typecheck caught unknown-value narrowing and a test helper whose inferred type hid fieldSelector. The helper now has an explicit structured proof and the reader narrows the actual verification value before using it. The initial diagnostics are retained in `.typecheck-before-narrowing.txt`; no production unsafe cast or relaxed type/test gate was added for that fix.

Fixtures demonstrate source-role preservation for all allowed official contracts, null score/no family counts, correct PHONE/EMAIL and unassessed procurement, anonymous rejection, suppression retention, name-only rejection, exact proof/source/time/permission/hash/record checks, foreign merchant/official-path rejection and unchanged external multisource cases. All fixture people/channel values are fictional.

## Review and handoff

`.source-review.json` records current source hashes and review; `.diff.patch` contains the scoped working-tree diff, including the earlier Fargo NEWC changes that were already present. `.result.json` records commands/exits/counts and remaining gates. No material unresolved defect was found in this package's scope.

No source HTTP, actual member API/browser, database/archive write or readback, SQL migration, Auth/tenant operation, outreach, ledger/staging/commit occurred here. Four pre-existing cloud-gated tests remain skipped. Root owns DB validation and the actual signed-in API → Contacts/browser verification; those cannot be claimed from synthetic DTO tests. Unknown Seattle detail URLs require a later observed-contract update rather than a generic origin allowlist.

All four assigned source/test files are returned to parent ownership after the recorded checks. This package is IN_REVIEW and does not mark the overall phase complete.
