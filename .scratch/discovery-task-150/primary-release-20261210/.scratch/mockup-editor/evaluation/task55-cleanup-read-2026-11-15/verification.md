# #55 repeated Cleanup reads and duplicate workspace notification

2026-11-15. Owner Codex; Product Owner acceptance. This continues #55 without changing its <=1s requirement. No UI design or copy change.

**OBSERVED — real boundary:** the preceding native Chrome samples had two completed Mockup workspace GETs and many canceled Cleanup GETs per reload. The parent supplies an inline onCommitted callback. Cleanup's acceptRead callback depended on that changing function, and the polling effect depended on acceptRead, so unrelated parent renders canceled/restarted the request. The publication check also compared URL strings: the initial signed rendition and the authorized RPC proxy could name the same immutable Cleanup version with different URLs, falsely notifying another workspace refresh.

**OUR DESIGN:** the reader calls the latest onCommitted through a ref without subscribing its polling lifecycle to callback identity. The editor supplies the known initial Cleanup version ID; publication compares version IDs rather than rendition URLs, including genuine restoration to no active version. The compatibility path for callers lacking an initial version keeps its initial-URL comparison on the first read, then uses the observed ID. Commands still use the existing APPLY/RESTORE receipts, polling, revision/source guards and public invalidation events. Photo keys and unmount cancellation remain unchanged. No AI call, cloud mutation, dependency or supplier was added.

## Evidence on this diff

- `original-red.log`: delayed read plus a unit change observed 8 requests instead of one. Development Strict Mode legitimately can mount, cancel and remount once, so the final regression records its initial count, allows at most two initial requests, and requires zero additional reads from the unit change. This is not accepted on faith: `baseline-current-test-red.log` runs that final regression against the unmodified parent source and fails at 7 initial reads; the current implementation was restored in a finally block.
- `targeted-green.log`: both tests pass. An unchanged ID with a different authorized URL causes no workspace reload; a genuinely newer ID still refreshes exactly once. The fixture does not fake a business write or provider result.
- `E2E_BASE_URL=http://127.0.0.1:3020 ./node_modules/.bin/playwright test tests/e2e/mockup-photo-loading-task55.spec.ts tests/e2e/cleanup-automatic-journey.spec.ts tests/e2e/cleanup-failure-return.spec.ts --workers=1` → exit 0, 15 tests; `focused-browser.log`.
- `E2E_BASE_URL=http://127.0.0.1:3000 ./node_modules/.bin/playwright test tests/e2e/mockup-photo-loading-task55.spec.ts --workers=1 --grep 'local rerender|genuinely newer'` → exit 0, 2 tests against the primary integrated runtime; `primary-browser.log`.
- `../../node_modules/.bin/vitest run cleanup-controls-session cleanup-ui-model cleanup-command-flow cleanup-status-polling mockup-editor.test --silent` from isolated Web → exit 0, 5 files/85 tests; `unit.log`.
- Isolated and primary Web TypeScript `--noEmit`, scoped ESLint, isolated scoped Prettier `--check`, optimized Next build with loopback fixture Supabase configuration and `.next-card-build`, and diff checks → exit 0. See corresponding logs. Generated Next config is excluded from staging.
- Native Chrome hard reloads after primary integration: each of three samples has one workspace GET, one generation GET and two Cleanup GETs (one initial development mount canceled, one completed). `native-after.json` contains only timings and request counts. Workspace durations 3.22/2.75/4.42s show the 1s goal still fails. Network/build variance prevents claiming a latency reduction from these samples. No model/business controls were clicked, sessions extracted or raw tenant screenshots/HAR saved.

The exact narrow primary delta was replayed against captured pre-change bytes and compared byte-for-byte; hashes and compressed patch are included. The isolated commit contains actual source as well. Existing screenshot overwrites, other WIP and generated files are not staged.

## Expanded failures retained

The expanded four-spec command (same as focused plus `tests/e2e/cleanup-image-loading.spec.ts`) exited 1 with 24 passes and 6 failures (`expanded-browser.log`). The exact six journeys were then run against the preceding committed source, without this Cleanup/editor fix, and all six failed again (`baseline-six-failures.log`). Tests were not deleted, skipped or relaxed. These are not introduced by this diff, but remain required acceptance debt, owner Codex:

1. Before/After decode journey expects the old `fetchpriority=low` while #55 requires eager/current `auto`; reconcile that assertion with the actual all-thumbnail scheduling contract.
2. Composition switching fixture expects black artwork pixels but its asset response is green; trace the fixture's artwork/variant routes and then rerun the real selection/persistence assertions.
3. Replacement upload fixture never reaches POST; align its preflight generation read with the actual selected-photo current-job contract, then verify captured photo ID.
4. Adjust regeneration expects `nightView=true` but gets false; distinguish an explicit saved false preference from missing readback before changing any assertion or runtime behavior.
5. Saved clean-plate generation uses an ambiguous global Generate Mockup locator after per-card controls were added; target the intended global action and retain the A→B→A/reload checks.
6. Comparison pointer drag remains at 50 rather than reaching 100; reproduce the input geometry/scroll preconditions and verify real edge behavior before attributing it to a fixture issue.

Next: close those exact behavior gaps and reduce the still-measured auth/workspace/signing critical path. The primary runtime has these verified source fixes; cumulative-card deployment and Sign3 generation still depend on the separately recorded production migration-history gate. This packet does not mark all tasks DONE.
