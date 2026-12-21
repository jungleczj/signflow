# Mockup generation baseline before card accumulation

2026-11-15. Baseline branch `codex/mockup-generation-baseline-2026-11-14`. The commit contains the source, tests, and existing schema migrations required for generation. Existing task-only patches are audit evidence. The incomplete cumulative-card code is outside this baseline.

## Recorded checks

- **OBSERVED** `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:9 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fixture-only NEXT_DIST_DIR=.next-baseline ./node_modules/.bin/next build` from `apps/web` exited 0. `../../node_modules/.bin/tsc --noEmit` from `apps/web` exited 0. Next-generated tsconfig edits were removed in the isolated worktree before staging.
- **OBSERVED** `../../node_modules/.bin/vitest run mockup-generation-worker mockup-night-sign-region mockup-generation-server mockup-text-client mockup-text-prepare mockup-generation-http --silent` from `apps/web` exited 0. Six files and 114 tests, including worker request/QA/persistence with fixture provider responses, frozen text paths, trusted DAY/NIGHT scene paths, and error handling.
- **OBSERVED** `E2E_BASE_URL=http://127.0.0.1:3019 ./node_modules/.bin/playwright test tests/e2e/mockup-text-generation.spec.ts tests/e2e/task46-no-cleanup-night-reload.spec.ts tests/e2e/task42-artwork-restore-reference.spec.ts tests/e2e/mockup-text-draft-overlay.spec.ts --workers=1` exited 0. 38 tests in 30.6s against the independent optimized build. The first run caught an outdated Task 46 assertion for the user-removed review button. Its replacement checks absent review controls, candidate DAY/NIGHT readback, zoom, and zero writes.
- **OBSERVED** `node --test scripts/db/mockup-keep-current-artwork-append-contract.test.mjs scripts/db/mockup-artwork-replacement-contract.test.mjs scripts/db/mockup-generation-active-artwork-guard-contract.test.mjs` passed 13 contracts. `node scripts/db/validate-migrations.mjs` exited 0. `git diff --cached --check` passed.

The browser ran fixture endpoints and the worker used provider fixtures. Actual Sign3 image generation and remote migration execution remain unverified. The last authorized dry-run listed old migrations along with the new keep-current migration, so it was not applied. A fresh text generation with an existing current image requires that migration. The old saved result remains protected if the RPC rejects the new upload mode.
