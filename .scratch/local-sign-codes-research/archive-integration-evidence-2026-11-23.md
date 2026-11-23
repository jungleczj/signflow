# Local Sign Codes archive integration — 2026-11-23

## Contract and scope

- OBSERVED: Product Owner requested database-first concise values, automatic loading after address selection, online lookup on archive miss, manual online Refresh, and monthly checks.
- OUR DESIGN: the Project and Mockup cards use the same authenticated project API. Structured Project Site city/state chooses a published jurisdiction snapshot. Missing or ambiguous address clears the old jurisdiction. Published page loads read the database only.
- OUR DESIGN: an archive miss checks allowlisted official sources and records a dated discovery check. Manual Refresh forces that check, with a one-minute repeat guard. Downloaded bytes and changed source hashes stay pending review; they never become legal area, height or fee values without review. The currently published snapshot remains readable.
- INFERRED: the current domain model gives a Sign the Project Site; there is no separate verified Sign Location. State reference fallback is labeled as such, not presented as a city permit decision.

## Local review package

- `supabase/schemas/108_sign_code_reference_archive.sql` is the schema source; `supabase/migrations/20261122180000_sign_code_reference_archive.sql` is an identical forward migration. It stores immutable published summaries and tenant-scoped discovery checks. The read RPC checks active project membership. The browser never receives the secret writer credential.
- `.scratch/local-sign-codes-research/archive-candidates-2026-11-22.json` contains 53 review-only candidates. Source hashes and specific city values are deliberately absent where unverified. `scripts/sign-codes/build-reviewed-import.mjs` accepts only individually reviewed candidates and generates append-only, idempotent SQL for manual execution.
- `.github/workflows/check-sign-code-sources.yml` runs monthly and uploads a source-change report. It does **not** publish changed legal values or connect to the production database. A reviewer must approve the concise values and import before the UI can read new published versions.
- `integration.patch.gz` and `integration-manifest.json` isolate the Project Overview and shared Mockup editor changes from preexisting uncommitted user work. Apply only after reviewing the baselines and hashes. No unrelated workspace changes are included.

## Verification and release boundary

- OBSERVED: `node --test scripts/sign-codes/*.test.mjs scripts/db/sign-code-archive-contract.test.mjs` exited 0, 12/12. Archive read/refresh/source-check and Project/Mockup card unit tests exited 0. `pnpm db:validate` exited 0. The Proposal integration Playwright suite exited 0, 8/8 with fixtures and all business writes intercepted; five viewports had zero horizontal overflow and page/console errors.
- OBSERVED: no cloud migration, import SQL, data repair, deployment, or push was executed. The existing production database does not yet have this archive schema or published snapshots. Therefore database-first loading and rule replacement are locally implemented but **not live**.
- Owner: Product Owner / database operator for reviewed forward migration and reviewed import; legal reviewer for each city rule. Impact: missing city snapshots show pending or state-reference guidance, not concrete local limits. Unblock: confirm source hashes, applicability and values; run remote dry-run and review the pending migration list; operator applies the migration and import; then verify a real authorized Project address and Refresh against the deployed API. Do not overwrite prior published versions.
