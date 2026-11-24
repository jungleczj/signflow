# Cleanup test server boundary — 2026-11-16

OBSERVED: the full suite failed during collection because this capability test imported a server-only module without the test-environment marker replacement used by the other server suites. The independent agent reproduced exit 1 / zero collected tests before adding the missing mock. Only this test file changes; production server-only markers, dependencies, credentials and capability assertions remain unchanged.

Current verification (isolated worktree, cwd apps/web): `../../node_modules/.bin/vitest run src/lib/projects/server-project-dependencies.cleanup.test.ts src/lib/projects/mockup-generation-server.test.ts src/lib/projects/server-survey-photo-dependencies.test.ts --silent --reporter=dot` exited 0, 21/21. The agent separately ran the single file (3/3), targeted ESLint/Prettier/diff checks, all exit 0. These are local capability/adapter tests, not production model or database verification.

Parallel preflight: the agent owned only this test; root owns #55 runtime and ledger. The agent hit a usage limit after the edit, then returned after reset; root observed the exact one-line diff and reran the related suite. No cloud or paid calls.
