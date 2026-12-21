# LA business-registry location candidate matching — 2026-12-09

Task-150 evidence, not a separate ledger. Owner: matching subagent until handoff; parent owns registry/network completeness, source registration, DB/archive, ledger and commit. Exclusive source files: `los_angeles_business_registry.py` and its test. No network/DB/other shared source changes. Parent additionally authorized only the new private `task150-la-business-pages-20261209/matcher-candidates.private.json`; existing report rows/manifests remain untouched.

## Contract / preflight

- Input: source-shaped target fields, official 6rrh-rzua registry rows, nominal as-of date. Source metadata has CC0_10, `naics` (not `primary_naics`), location account/name/DBA/address/dates; no phone/email/website contact fields.
- Strict house+street+ZIP comparison, reusing the existing LA permit address splitter. Known different suites reject; one missing suite, unknown city or invalid end date remains ambiguous. No cross-city/state guess, geospatial substitution or fuzzy business-name matching.
- `naics` supplies deterministic industry support/conflict only; it does not prove a tenant. Same-account identical mirrors deduplicate; conflicting duplicate accounts fail closed. Known end date before as-of rejects. Old registrations are retained with temporal caution, never excluded by a 30-day identity cutoff.
- FOUND means a registry candidate was found, never a verified identity, current tenant or buyer. All of those remain UNKNOWN; no contact is created. All names/accounts remain in private results; shared outputs show counts/status only.
- Critical path: failing synthetic contracts → minimal pure matcher → targeted/all-contact checks → complete saved-cohort private replay → source/diff review → handoff. Source/test writes are sequential; parent independently owns the bounded network reads. Parent confirmed complete cohort 1,478 rows from 1,000+478 pages; no retry or extra network occurs here.

Results and exact verification commands will follow.

## Implementation and source semantics

The pure matcher uses the existing `los_angeles_storefront.permit_address` suite split, deterministic house/street-direction/suffix and ZIP5 normalization, exact source-city agreement and the target's explicit CA scope. Known different suites/ZIP/city reject. One missing suite, missing source ZIP/city or unknown nonempty end date remains AMBIGUOUS, never a binding. No coordinates, missing suite or business name are guessed.

Actual `naics` gives a coarse, versioned industry context. A clear conflicting category is retained privately as an `INDUSTRY_CONFLICT` rejection, not silently discarded as a zero source result. Missing/unknown NAICS stays UNKNOWN. `primary_naics_description` is not used as a code, and the nonexistent `primary_naics` field is never substituted. Multiple accounts at a compatible location remain AMBIGUOUS; identical same-account mirrors deduplicate, conflicting same-account rows raise `REGISTRY_ACCOUNT_CONFLICT`.

Known end dates earlier than as-of reject. No 30-day identity filter exists: older registrations stay available with `REGISTRATION_PREDATES_APPLICATION` caution. A published active-registry row without a reported end date does not prove the business still operates, this new project's tenant, procurement authority or a selected/open supplier. Every accepted/rejected candidate retains UNKNOWN currentTenant/identity/buyer; `canBind=false`, `contactCount=0`.

## Actual saved-source replay

`OBSERVED`: metadata license CC0_10; `naics` exists and phone/email fields do not. Independently verified the original raw page bytes/hashes, terminal 1,000+478 page sizes, strictly increasing unique account IDs and byte-decoded rows equal to the complete merged 1,478-row file. The cohort is the parent's bounded 17-target query, not all Los Angeles businesses. No initial truncated page was relabeled complete and no new HTTP request was issued.

| Result for 17 existing commercial targets | Count |
| --- | ---: |
| FOUND: one compatible source registration candidate | 1 |
| AMBIGUOUS | 4 |
| NOT_FOUND in the complete supplied query scope after strict location checks | 12 |
| Retained registration rows / unique accounts across targets | 2 / 2 |
| Retained rows with one missing suite | 1 |
| Retained rows whose registration predates the application | 1 |
| New contacts / verified current tenants / verified identities / buyers | 0 / 0 / 0 / 0 |

Three AMBIGUOUS results have only conflicting-industry registrations after location checks. Five leads have at least one industry conflict, including some with other candidates; these overlap and must not be added as separate funnel losses. Four known different-suite source rows were rejected. The two retained registrations have one SUPPORTS and one UNKNOWN industry assessment. Neither is certified as the current tenant. NOT_FOUND says nothing about contacts elsewhere or a business that never registered/notified closure/uses another permitted source.

Private, mode0600 output: `private/discovery-contact-review-20261205/task150-la-business-pages-20261209/matcher-candidates.private.json`. It contains exactly 17 per-lead actual source attempts, candidate/rejected account IDs, business/DBA values and original raw page URL/UTC/hash/array-index references. Existing `manifest.json` and `registry-rows.private.json` were not modified. Public companion JSON exposes only lead IDs, statuses and counts; no account, business/DBA, person or contact value.

The parent can archive those source attempts and raw evidence through the existing private archive contract. `candidateCount` counts retained hypotheses; `rejectedCandidates` separately preserves industry/end-date conflicts. AMBIGUOUS with zero retained candidates can still have actual rejected source observations; do not turn that into “source not executed” or “zero public records.” No lead.business_name update, identity upgrade, source activation or contact publication occurred.

## Verification

| Command | Exit | Result / artifact |
| --- | --- | --- |
| `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=scripts/contacts python3 -m unittest test_los_angeles_business_registry` before implementation | 1 | `.red.txt`: 12 tests / 25 expected failing assertions or subtests |
| Focused NAICS-whitespace test before normalization fix | 1 | `.naics-red.txt`: one expected failure; valid padded source text was wrongly marked conflicting |
| Same targeted suite after minimal implementation/fix | 0 | `.green.txt`: all 13 tests passed |
| `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s scripts/contacts -p 'test_*.py'` | 0 | `.contacts-tests.txt`: all 202 tests passed |
| `PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/la-business-matching-20261209.replay.py` | 0 | 17 saved-cohort attempts; zero network/DB calls, original hashes/completeness checked |
| Source compile + new-file `git diff --no-index --check` | 0/no errors | `.source-review.json`: both new source/test files compile; no whitespace errors; source hashes recorded |

All ordinary fixtures are synthetic. Actual names/accounts remain only in the approved private output; raw bytes remain at their original private paths. Exact-city comparison is conservative: unverified locality aliases are not guessed. The matcher can process incomplete input, but its own `coverageScope=PROVIDED_ROWS_ONLY` never claims completeness; only this actual replay attaches the parent's verified complete source cohort.

No live current-registration reread, external entity/website/social search, legal-operator cross-check, contact publication, DB readback, authenticated UI or tenant action was run. Owner: parent for archive and later independent verification. These are identity research candidates only. Both new source files are returned to parent ownership; no ledger, staging, commit or other shared source file was changed.
