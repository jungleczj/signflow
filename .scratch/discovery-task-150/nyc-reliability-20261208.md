# NYC fixed-source reliability evidence — 2026-12-08

This is a read-only evidence package within task 150, not a parallel task ledger.

## Contract and parallel preflight

- Owner: `nyc_source_reliability` subagent; parent owns the shared task ledger, integration and commit.
- Exclusive files: `.scratch/discovery-task-150/nyc-reliability-20261208.*` and private `task150-nyc-reliability-20261208/` only. No shared script, UI, configuration or database writes.
- Critical path: compare saved v3 scan recipe with immutable prior evidence, then perform one new observation-day health check against the same public source. Parent and other evidence packages run independently; all same-origin requests here remain sequential.
- Current failure: 2026-12-07 saved v3 query returned an empty array, then 503; the separate known-anchor control also returned 503.
- Network budget: robots + one minimum known-anchor GET, then at most two diagnosis controls if healthy. Maximum four HTTP requests, no retries or redirects. Stop immediately on 401/403/429 or a 503 known-anchor response; this package conservatively stops on any non-200 data response.
- Privacy: select non-person government permit fields; exact bytes remain private, output only counts/status/hash/UTC. No people, phone or email output. No Auth, tenant, outreach, payment, model call or database access.
- Acceptance: preserve exact source bytes and manifest UTC/hash; distinguish source-unavailable from empty scope; use old snapshots only for offline analysis, never as proof of current recovery.
- Evidence comparison: Vuely UI evidence is not applicable to this source-only diagnosis; source archive contract and task-150 runtime evidence are applicable. No visible UI change.

## Hypotheses before the current read

- `INFERRED`: ordinary one-day rolling-window movement cannot alone explain the prior empty result: all 57 old rows lie within 2026-11-08 inclusive to 2026-12-08 exclusive; 56 lie within the next day's 30-day window. Current source rows may have changed since capture.
- `OBSERVED` in repository configuration: v3 retains the initial-I1, GC YES, Alteration/Alteration CO and storefront-keyword predicates. It omits the old successful v2 query's `first_permit_date IS NULL`, so that difference broadens the query.
- `INFERRED`: source/data API availability is a plausible failure boundary because a record-id-only known-anchor GET returned HTTP 503 on the prior observation day. Exact infrastructure cause and the original HTTP 200 empty response remain unproven.

Current observations and validation will be appended after the bounded read.

At 12:52 UTC the known-anchor GET returned 200 but the saved v3 current-window query returned 503. Three requests were consumed. The primary pass stopped and preserved that failure. One distinct single-day control is authorized within the original four-request ceiling: keep the v3 predicate, selected fields, order and limit identical, only reduce dates to 2026-12-03 inclusive → 2026-12-04 exclusive. Reuse the current robots response. This is not a retry and does not overwrite the broad query's failure. No request follows the fourth.

## Authorized offline implementation extension

Parent assigned exclusive ownership of `scripts/contacts/fixed_source_scan.py`, `test_fixed_source_scan.py`, `run_discovery.py`, `test_run_discovery.py`. Only code/tests/offline replay; no more network, configuration write, DB write or source activation. TDD contract: optional `scanRecipe.dateSliceDays=1` for APPLICATIONS/SOCRATA/NOMINAL_ISO, preserve within-day date+id keyset and original scope context, cumulative page budget, immediate captured failure on any day, COMPLETE only after every day. Saved `scanRecipe.maxPages` (1–60) and `requestLimit` (2–64, includes robots) default to 5/12. Synthetic ordinary fixtures; real seven-row source response remains private and is used only for explicitly labeled offline replay.

## Current observations

`OBSERVED` from exact response bytes on 2026-12-08:

| UTC | Request | Status | Result |
| --- | --- | --- | --- |
| 12:52:24.198939 | robots.txt | 200 | Same robots hash as the previous observation day; resource reading allowed |
| 12:52:31.104758 | Known anchor, four government permit fields, limit 1 | 200 | One row; original filing 2026-12-03, GC YES, Alteration |
| 12:52:33.302438 | Saved DB v3 recipe, 2026-11-09 inclusive → 2026-12-09 exclusive | 503 | `service-unavailable`; 77 bytes; no current cohort count |
| 12:54:13.485869 | Identical predicate/select/order/limit, 2026-12-03 inclusive → 2026-12-04 exclusive | 200 | Seven rows, below the 100-row limit, same anchor present |

Exactly four HTTP requests, zero retries, zero configuration/database writes, zero source activation/checkpoint updates. Full UTC/bytes/hash details are in `nyc-reliability-20261208.json` and the two private manifests. Short-day raw SHA256 is `ce04fd3d3bff5a9589bc60557fb28982759e12ec18fcfa2b355f98d11f364582`; broad 503 raw SHA256 is `b9b27bf8a66b2001d38bc94c81c8a4e89ccf87a72e177f911c200409ff923953`.

All seven current rows are within the selected day, initial-I1, GC YES, Alteration/Alteration CO and contain a saved storefront keyword. None has first_permit_date. The existing `nyc-initial-storefront-v2` reviewer keeps **one** renovation candidate; seven raw rows are not seven qualified opportunities. No new sign-scope, business-identity, contact or purchasing-authority search was performed. The old same-day snapshot contained five rows; current source record sets changed, but the update cause is unknown.

`INFERRED`: a shorter single-day query is a workable candidate read boundary. Query complexity, range-specific execution and transient provider/gateway issues cannot be separated from this one comparison. Exact infrastructure cause, the prior HTTP 200 empty result and cross-observation repeatability remain unproven. The original 30-day query remains failed and must not be serialized as zero opportunities.

## Implementation and verification

`OUR DESIGN`: optional one-day slicing keeps the same source predicates and same-day date+id keyset. A short terminal page completes only its day. Empty days still consume the global page budget; all dates must finish before COMPLETE. Original source/version/region/scope/since/through remain in captures, with sliceSince/sliceThrough added. A failed or malformed page is captured before parsing and stops the source; no later day or watermark is advanced. Configured requests include robots, so the available data-page budget is bounded by remaining requests. Missing configuration preserves the old path and limits.

| Command | Exit | Evidence |
| --- | --- | --- |
| `HTTPS_PROXY=http://127.0.0.1:7897 HTTP_PROXY=http://127.0.0.1:7897 ALL_PROXY=http://127.0.0.1:7897 PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/nyc-reliability-20261208.py` | 0 | Diagnostic process exited normally while reporting STOPPED / 503 after three requests |
| Same environment, append `--short-day-control` | 0 | Fourth distinct request: 200 / seven raw rows; original failure retained |
| `PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=scripts/contacts python3 -m unittest test_fixed_source_scan test_run_discovery` before implementation | 1 | `nyc-reliability-20261208.red.txt`: 26 tests, 26 failing assertions/subtests; expected missing slicing/budget behavior |
| Same test command after implementation | 0 | `nyc-reliability-20261208.green.txt`: 26 tests passed |
| `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s scripts/contacts -p 'test_*.py'` | 0 | `nyc-reliability-20261208.contacts-tests.txt`: all 171 contact/source tests passed |
| `PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/nyc-reliability-20261208.py --verify-only` | 0 | Four raw hashes/lengths/UTCs, exact request ceiling and date-only control change verified offline |
| `PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/nyc-reliability-20261208.py --replay-only` | 0 | Private `task150-nyc-reliability-20261208/offline-replay.json`: actual captured URL/bytes through new one-day scanner twice; identical seven IDs/hash, zero HTTP requests |

The replay is **offline only**, uses the real private bytes, and proves code parsing/context stability; it does not prove live repeatability, 30-day completeness or production integration. The repository test files contain only synthetic government records. Parent owns shared ledger updates, integration review and the task commit; this subagent did not stage, commit or push.

Final source review: the four assigned files compile and have no trailing-whitespace errors; hashes and the new-file `git diff --no-index --check` results are in `nyc-reliability-20261208.code-review.json`. The files were already untracked when assigned, so a regular unstaged diff did not cover them. No shared staging was changed. No remaining implementation defect was found in the scoped review; broader production behavior remains subject to parent integration and the live/configuration gates below.

## Remaining gate and next action

- Owner: ingestion maintainer / parent agent. Impact: NYC 30-day completeness is unverified, and the original zero result is unexplained. Do not activate or advance a source checkpoint from this evidence.
- Release condition: a new observation-day bounded robots + known-anchor + same single-day query reproduces a healthy result; any denial stops, anchor 503 stops, and no retries expand the agreed budget. Use the exact short-day URL already preserved in its private manifest. Preserve the new UTC/hash rather than replacing this snapshot.
- Then review a **new** source configuration version containing `dateSliceDays: 1`, `maxPages: 60`, `requestLimit: 64`; preserve the v3 predicate/select and original date semantics. A 30-day scope needs at least 30 data requests plus robots and can still exceed 60 pages if busy days paginate. Budget exhaustion must remain PARTIAL_BUDGET, not COMPLETE. The proposed limits are a configuration-review example, not permission to issue 64 requests now.
- Current implementation is offline tested only; source configuration, cloud writes, sign checks, contacts, tenant adoption and UI are outside this package. No nationwide coverage claim is made.

## Parent integration follow-up: duplicate record identity

Parent identified a source-integrity risk: a filing-date correction during a scan can return the same record ID on two dates after the daily cursor resets. Added synthetic failing checks for daily repeats, unsliced SOCRATA/ARCGIS repeats with changed dates, preservation of both captured pages, and runtime STOPPED without publishing record/candidate counts or advancing checkpoints.

Minimal fix: the paginated scanner keeps normalized cursor IDs for the entire original window, independent of daily cursors, and raises `SOURCE_DUPLICATE_RECORD_ID` when an ID reappears at a later cursor. Existing non-advancing-order rejection remains intact. Raw page capture still precedes validation. No retry, network, cloud, configuration, activation, ledger or staging change.

- RED: same targeted unittest command, exit 1, 29 tests with 4 expected failing assertions/subtests; `nyc-reliability-20261208.duplicate-red.txt`.
- GREEN: same targeted command, exit 0, all 29 tests; `nyc-reliability-20261208.duplicate-green.txt`.
- Regression: contacts discovery command above, exit 0, all 174 tests; `nyc-reliability-20261208.duplicate-contacts-tests.txt`.
- Current four-file syntax/whitespace/hash review: `nyc-reliability-20261208.duplicate-code-review.json`.

File ownership returned to parent after these checks. This follow-up changed only `fixed_source_scan.py`, `test_fixed_source_scan.py`, `test_run_discovery.py` and this scoped evidence file; `run_discovery.py` required no additional change.
