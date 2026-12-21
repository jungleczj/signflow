# Structured original-source fields and exact-record backfill — 2026-12-09

Task-150 continuation. Parent owns shared HTML parser/runner, archive, DB/schema, ledger and commit. This package owns only `scripts/contacts/primary_source_rows.py`, its test, this evidence prefix and private `task150-primary-source-backfill-20261209/` until handoff.

## Contract and preflight

Current AGENTS original-source rule applies: explicitly recorded names/business/phone/email are extracted directly with their exact fields and roles, without confidence or a second external source. Buyer authority, reachability and supplier status are not inferred. Private values never enter public logs/reports.

The pure parser covers the verified NYC DOB NOW, Seattle Building, Chicago Building and LA submitted schemas. It reads only fixed original fields; API metadata caches, agency/site header/body/help data and unrelated contact-like keys are ignored. Names-only subjects are distinct from actual phone/email channels. LA lacking those fields yields NO_CONTACT_FIELDS, not a claim that unexamined original Contacts/attachments are empty.

TDD is sequential in the two owned source/test files. Parent independently supplies a shared-archive target export without contact values. Network work depends on that export and normal approval: at most one robots plus one exact <=20-ID API GET per origin, no 30-day identity filter, no wide query, no retries; 401/403/429 or 503 stops that origin immediately. No Auth/tenant/DB write, source activation or watermark occurs. Source record/site/unit correspondence is checked before parsed values are returned for parent archive review.

Current implementation and actual read results will be appended after verification.

## Parser implementation

`parse_source_row(sourceKey, row)` returns original-source subjects only from fixed verified fields. NYC combines source first/middle/last fields without changing spelling; stores applicant/filing representative/property owner as separate roles and retains original company/role labels. Seattle stores contractorcompanyname as businessName with no fabricated person. Chicago pairs only same-index contact_N_name/type through slot15; missing/unfamiliar source role stays PERMIT_CONTACT. LA business_unit and all arbitrary body/header/help/agency contact-like fields are ignored. Missing or malformed source record ID fails before extraction.

`subjectState=FOUND` means at least one original name/business role entry. `contactState=FOUND` requires an actual mapped phone/email. These four primary schemas have no dedicated channel fields, so name-only observations correctly retain NO_CONTACT_FIELDS while remaining available for direct archive. Each subject carries name/company selectors, original-role selector when supplied, `buyerAuthority=UNKNOWN` and `reachability=UNKNOWN`. There is no confidence score, external corroboration requirement or date cutoff.

## Exact-record actual reads

Parent exported six shared-public-archive targets without contact values into the exclusive private directory: NYC2, Seattle3, Chicago1. The read used exact saved source IDs only, max20 IDs/rows, no date filter or broad cohort. Source permission and endpoint were checked before reading. Exact record identity and normalized original address were checked before returning subjects; all five successful target matches passed. The archived targets have no unit value; extraction remains tied to their exact original record and does not assert a tenant-level building merge.

| Source | Real request result | Original fields result | Remaining boundary |
| --- | --- | --- | --- |
| NYC w9ak-ipjd, 2 target IDs | robots200 + one exact-ID API200 | **5 original subject entries**: APPLICANT2, PROPERTY_OWNER2, FILING_REPRESENTATIVE1; all five carry a name and business field; phone0/email0 | Original detail/Contacts/public attachments NOT_RUN |
| Seattle76t5-zqzr, 3 target IDs | robots200 + one exact-ID API200 | contractorcompanyname empty in these three actual records; zero subject entries; original link is preserved in the private exact response | Original detail/Contacts/public attachments NOT_RUN; empty contractor API field is not a complete no-contact conclusion |
| Chicago ydr8-5enu, 1 target ID | robots transport URLError; **no HTTP response** | No record query executed; original-field state NOT_RUN, source UNAVAILABLE | No retry, alternate endpoint or same-origin further request; cannot count as no contact |

Total **5 network attempts / 4 HTTP responses**, below the six-request ceiling; zero retries, zero cloud writes. Five subjects are five **source-role observations**, not five independently verified people or ten name+company contacts. Phone0/email0 is actual mapped-column coverage; it does not imply no channels in unexamined Contacts/attachments. No source/query failure was serialized as a successful empty result.

Byte-exact raw captures and per-subject real JSON paths/names/businesses remain private under `task150-primary-source-backfill-20261209/{nyc,seattle,chicago}/`. Parent archive input: `all-sources-primary-fields.private.json`; per-source `parsed-primary-fields.private.json` contains attempts, real response URL/UTC/hash and exact row indices. Chicago has no raw manifest because no HTTP response existed; its parsed attempt preserves the robots phase, timestamp, failed URL and exception class. Original target export was not modified. All new private artifacts are mode0600 in mode0700 directories.

## TDD / current-diff validation

| Command | Exit | Result |
| --- | --- | --- |
| `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=scripts/contacts python3 -m unittest test_primary_source_rows` before implementation | 1 | `.red.txt`: 10 tests / 21 expected assertion or subtest failures; no test errors |
| `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=scripts/contacts python3 -m unittest test_primary_source_rows` after implementation | 0 | `.green.txt`: all 10 passed |
| `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s scripts/contacts -p 'test_*.py'` | 0 | `.contacts-tests.txt`: all 226 passed, including parent's independent HTML parser/runner tests present at this run |
| `HTTPS_PROXY=http://127.0.0.1:7897 HTTP_PROXY=http://127.0.0.1:7897 ALL_PROXY=http://127.0.0.1:7897 PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/primary-source-backfill-20261209.read.py` | 0 | Process records successful NYC/Seattle and STOPPED Chicago; process exit is not an all-source success claim |
| Offline raw hash/length/UTC/subject-role check | 0 | Four real HTTP body hashes verified; five original role entries, zero channels, no confidence or buyer upgrade; Chicago has no raw HTTP body |
| New-source compile / `git diff --no-index --check /dev/null` | no errors | `.source-review.json`: both owned files compile and have no whitespace issues; source hashes preserved |

The initial type-free parser stub produced expected missing behavior; the test boundary assertion converts missing structured results into clear assertion failures. All ordinary test names, company names and channel samples are synthetic; real response values are never printed or written into source/fixtures/public evidence.

## Handoff and unresolved work

The implementation and actual original-field input are ready for parent integration. The two assigned source files are returned to parent ownership. Parent owns actual direct archive writes/readback and source-detail/attachment continuation; this package did not change table/schema/SQL, shared runner, ledger, staging or commits.

No database write/readback, member/anonymous API/UI path or outreach was performed. Chicago remains UNAVAILABLE until a later bounded healthy source observation; no retry occurred. Seattle's exact original links and NYC/Chicago original entry evidence from the prior field audit are next original-source paths, not permission to skip directly to an external fallback while original detail/attachment checks are unrun. The shared original API fields now have actual NYC/Seattle results; the earlier metadata-only audit remains separate evidence.
