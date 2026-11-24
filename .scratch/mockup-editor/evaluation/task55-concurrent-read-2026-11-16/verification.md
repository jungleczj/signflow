# Task55 concurrent authorized reads — 2026-11-16

OUR DESIGN: after a verified actor, the existing active-membership read and existing user-scoped project workspace RPC now run concurrently. Both must settle; membership denial or actor mismatch remains 403 even if the RPC failed first. Unverified actor still performs no downstream work. Invalid project never reaches the RPC. Signing/returning data stays behind these gates. Commands retain their original serial authorization/write path. No UI, DB schema, role, model or credential change.

OBSERVED: the deferred scheduling regression failed before implementation (two failed / two passed), proving the RPC waited for membership. The final tests prove read overlap and zero signing/response before membership. Independent review traced the user-scoped client/RPC actor checks and active organization membership requirement, then reviewed the final diff and reran 31 relevant tests successfully. This does not add a new cross-organization guard: the pre-existing HTTP mismatch behavior and SSR rejection remain unchanged.

| Check | Exact command / cwd | Exit and result |
| --- | --- | --- |
| Focused HTTP/port/SSR | `../../node_modules/.bin/vitest run src/lib/projects/mockup-http.test.ts src/lib/projects/supabase-mockup-port.test.ts 'app/projects/[projectId]/mockups/new/page.test.tsx' src/lib/auth/server-workspace-access.test.ts --silent --reporter=dot` in apps/web | 0, 3 matching files / 25 tests, `unit.log`. The last supplied filter has no matching file and is not counted. |
| Main checkout focused | Same command in main apps/web | 0, 3 files / 25 tests |
| Photo loading browser | `E2E_BASE_URL=http://127.0.0.1:3020 PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' ./node_modules/.bin/playwright test tests/e2e/mockup-photo-loading-task55.spec.ts --workers=1` | 0, 13/13 fixture journeys, `browser.log` |
| Full web suite | `../../node_modules/.bin/vitest run --silent --reporter=dot` in apps/web | 0, 164 files passed / 2 cloud files skipped; 1487 passed / 2 skipped, `web-tests.log` |
| Mockup DB contracts | `node --test scripts/db/mockup*contract.test.mjs scripts/db/mockup-command-permission-migration-composition.test.mjs` | 0, 60/60, `db-contracts.log`; static, not Postgres integration |
| Types | `../../node_modules/.bin/tsc --noEmit` in apps/web, both checkouts | 0 / 0 |
| Lint / format | App-cwd ESLint on both changed HTTP files, `--max-warnings=0`; root Prettier check on HTTP/test/contract | 0 / 0 |
| Optimized build | `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:9 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fixture-only NEXT_DIST_DIR=.next-card-build ./node_modules/.bin/next build` in apps/web | 0, `build.log` |
| Canonical workspace command | `pnpm test` | 1 before scripts: copied baseline dependency state triggered auto-install; non-TTY purge aborted. `workspace-tests.log`; no install was approved or forced. |
| Workspace without installing | `pnpm_config_verify_deps_before_run=warn pnpm test` | 1: dependency drift warning retained, then Node suite 281/283. `workspace-tests-no-install.log`. Package workspace tasks were not reached after the failed Node step. |

The pnpm override was confirmed in installed version 11.19.0's implementation: it changes only automatic dependency installation to a visible warning for this run. No dependencies/config/lockfile were changed. The two broader failures are `Mockup cleanup projection is an exact forward migration` and `committed Project dual-entry migration is the exact reviewed composition`. Their schema/migration sources are outside this diff. Owner: database lead/Codex; next action: compare immutable historical composition against later schema changes and determine the correct forward verification. Do not edit deployed migrations, skip assertions, or treat these as passing.

## Real performance and remaining gates

This removes a serial read dependency, not a demonstrated one-second photo load. Server-Timing membership/workspace phases now overlap and must not be summed as total latency. The existing signed Storage URL and image transfer/decode work remain on the critical path. Earlier real samples failed the one-second target; no new passing real sample was obtained.

Native Chrome read-only inspection showed the existing authenticated SignFlow page, but action-time state changed repeatedly and the browser connector reported unavailable. The attempts were stopped; no cookies/profile/session, signed URLs, tenant page screenshot or raw network headers were exported. Network status observations were insufficient to derive image completion times. Re-run the real all-thumbnails-plus-selected-large-image measurement when a stable browser surface is available; fixtures do not substitute for it.

Parallel preflight: root owned only mockup-http.ts/test and this contract/evidence; independent agents repaired disjoint test/artifact files. Each repair was committed separately (`208a19a`, `f5540ad`, `de9dad4`, `c1d7d84`). The main checkout received a clean narrow HTTP patch. No cloud write, model call, or production migration occurred. Current task55 remains IN_PROGRESS; the overall goal remains active. Logs are normalized only for ANSI/trailing whitespace.
