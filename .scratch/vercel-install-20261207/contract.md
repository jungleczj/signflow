# Vercel install recovery

OUR DESIGN; unnumbered repair request 2026-12-07; owner root.

User requests Vercel CLI diagnosis and repair of failed pnpm install, while continuing task150. Target verified by CLI: signflow2/signflow, prj_0oc4QarfoABD7I9OS5XbBjtl0GtG; Git jungleczj/signflow, branch codex/discovery-reviewed-20261207, commit a843161. Failed production deployment dpl_CV4QXe6nXm1chpBqSihp5vbZpfdz.

OBSERVED: CLI inspect --logs exit1 shows ERR_PNPM_IGNORED_BUILDS core-js@3.51.0 after install. Existing allowBuilds entry is instruction text, not boolean. Installed exact package postinstall only displays a funding banner; explicitly deny it, retain sharp/esbuild/unrs approvals. Add regression guard. No dependency/version change or lockfile regeneration.

OBSERVED: project root is repository root, framework Other; actual Next app is apps/web. Before retry, correct target app/framework via CLI, read settings back, build only committed reviewed source. No dirty workspace uploads, secrets output, database migration/reset, new tenant or outreach. Source push and repair of this failed deployment are within user's request; do not touch other Vercel projects.

Parallel preflight: root exclusively owns pnpm-workspace.yaml and scripts/verify-workspace.{mjs,test.mjs}, Vercel settings/side effects serial. Independent Raleigh raw evidence review is read-only/private; 3 prior agents still quota-errored, not counted as running. Shared task150 ledger remains its original source; this file only records this repair contract.

Acceptance: meaningful RED then GREEN; frozen lockfile check and Next build from isolated committed export; exact patch commit; verify remote settings and remote build READY, GET landing and /opportunities, no side effects. Preserve failures and report any runtime/env gaps.

2026-12-07 OBSERVED verification before retry: regression RED 5pass/2fail (missing exception); after minimal guard and core-js:false GREEN7/0; verify:workspace exit0, Prettier check exit0, scoped diff-check exit0. Isolated HEAD a843161 plus these three exact files: pnpm11.19 frozen-lockfile/lockfile-only/offline/ignore-scripts exit0 (not a clean full installation); actual Next production build exit0, log /private/tmp/signflow-vercel-install-build.log. Lockfile and dependency versions unchanged. Remote CLI project update exit0 then project inspect exit0 confirms same projectID, root apps/web, Next.js, frozen install and web-only build, default Next output. Real remote install/build pending; no READY claim yet.
