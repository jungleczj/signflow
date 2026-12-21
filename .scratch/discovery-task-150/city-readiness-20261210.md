# Region queue + real common-platform read

OBSERVED / task150 IN_REVIEW. New code: [`city_readiness.py`](../../scripts/contacts/city_readiness.py), [`test_city_readiness.py`](../../scripts/contacts/test_city_readiness.py). No shared source modification, cloud write, source activation, checkpoint advance or Git operation. This evidence file is not a parallel task ledger.

The current [queue](./city-readiness-20261210.current.queue.json) uses the actual metadata-only [production snapshot](./source-config-current-20261210.json), captured **2026-12-10T07:49:33.32858Z**: 102 regions including the country, 197 source versions, 192 routes and 170 field mappings. The older 194-source queue remains historical evidence.

Every registered state/city/county receives an executable source job or a concrete next action. Selection uses source ID, key, latest version, routed version, route purpose and parent region. It never substitutes an old version or infers that a statewide directory covers a child city. Explicit parent coverage produces a parent-scan reuse action, not an unfiltered duplicate city query. Known access/freshness evidence is kept in [a separate input](./city-readiness-20261210.access-evidence.json); it does not change the DB snapshot or turn the unregistered stale Kansas publication into an active source.

Current 101-region / 169-job queue:

| Action | Jobs |
| --- | ---: |
| Scan configured applications | 5 |
| Find an actual application source | 98 |
| Review a new source version / missing recipe or mappings | 9 |
| Verify parent-state coverage | 52 |
| Wait for access clearance | 4 |
| Wait for source recovery | 1 |

Missing routes, issued-only sources, source 403/503 and stale verified application dates never acquire `recordCount: 0`. Only an actual complete source read may report zero. `allRegionsRunnable=false` remains explicit. Original document/contact and same-site/suite sign matching retain separate required work.

## Real run

New Orleans **source335/v1**, existing reviewed Socrata recipe, executed from the queue through the existing permission-aware transport, fixed scanner and source-specific classifier: **2 GETs**, robots200 + application query200; **56 source records / 3 candidates**, all pages complete. These candidates are not verified buyers and no contact or procurement claim is made. Both raw responses are private; their hashes were independently read back. [Safe result](./city-readiness-20261210.nola-result.json), [commands/checks/hashes](./city-readiness-20261210.evidence.json).

## Runnable next action

Planning is local and side-effect free:

```sh
PYTHONDONTWRITEBYTECODE=1 python3 scripts/contacts/city_readiness.py \
  --registry .scratch/discovery-task-150/source-config-current-20261210.json \
  --observations .scratch/discovery-task-150/city-readiness-20261210.access-evidence.json \
  --queue /private/tmp/task150-next-queue.json \
  --since 2026-11-11 --through 2026-12-11 --mode REVIEW
```

For an explicitly selected executable job, add `--execute --only-job <jobKey> --max-sources 1 --max-requests 8 --raw-directory <new-private-directory> --report <new-safe-report>`. The saved queue must exactly match the current snapshot and evidence; changed versions require a new plan. The total HTTP budget is shared across jobs. A source stop blocks later jobs on the same origin. Network permission and current robots/permission checks remain required. Only source aggregates leave private captures.

## Verification

OBSERVED: **11/11** dedicated tests; full contacts suite **276/276**, exit0. Logs: [dedicated](./city-readiness-20261210.green.txt), [full suite](./city-readiness-20261210.full-tests-after.txt). Initial concurrent renderer TDD failures remain in the original full-test log; they were not skipped or weakened. Syntax and new-file whitespace assertions passed; `git diff --no-index --check` has no output, with exit1 meaning a new-file diff rather than a whitespace failure. The [verification replayer](./city-readiness-20261210.verify.py) checks source/raw hashes and counts without another network read.

Owner root: use the queue for the remaining versioned recipe/access/coverage work and send successful candidates through the original-document runner, sign scope and reviewed archive boundary. This implementation proves queue execution for one current city, not all 51 state jurisdictions plus 50 representative cities.
