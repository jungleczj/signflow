# Read-only production catalog and Sign3 error check

2026-11-15. Verified linked ref matched the repository's sole configured production project. Commands were `pnpm exec supabase db query --linked --file <catalog.sql or sign3.sql>` from the primary repository; both corrected SELECT-only queries exited 0. The CLI needed filesystem escalation for its own telemetry initialization. No migration, business write, Auth change or paid model invocation was performed.

**OBSERVED:** the actual production catalog has no `supabase_migrations.schema_migrations` table. The required cumulative-card start RPC, KEEP_CURRENT_APPEND upload behavior, and cumulative text readback are absent. Existing frozen Composition readback is present. See `catalog.sql` and boolean-only `catalog.json`. A first combined query failed because it selected migration rows from the absent table; the corrected query uses `to_regclass` and does not infer any history entries.

**OBSERVED:** the exact user-supplied error Reference ID identifies job 48, FAILED with `MOCKUP_SIGN_REGION_PROMPT_INVALID`, a text composition, and neither DAY nor NIGHT saved. See `sign3.sql` and status-only `sign3.json`. It was not a cumulative-card job. This confirms the production symptom targeted by the local prompt correction; it does not prove a new paid render succeeds.

**OBSERVED:** a later native CUA Chrome visit, using the existing authenticated session normally, opened Sign3 (`signId=31`, current photo 17). Its Anton text draft and two-dimensional overlay are visible. Project Mockups shows no saved current Sign3 3D result. No Generate, Upload, Restore or Cleanup control was clicked. No raw tenant screenshot, cookie, Storage signature or HAR is saved.

**INFERRED:** the missing migration history explains why the earlier dry-run considered old migrations pending. It does not identify which historic scripts were manually executed. Do not manufacture history, replay the entire old list, use an alternate project/workdir to bypass the gate, or apply direct SQL as a substitute. The owner was asked for the actual deployment source/records so the database maintainer can reconcile the real catalog with the reviewed artifacts under the repository's constraints.

Next: obtain the deployment records and an approved reconciliation decision, then satisfy the exact-list dry-run before any authorized forward push. Afterwards, verify real tenant/source/concurrency/restore behavior and one bounded generation before calling Sign3 complete. Local source and fixture tests remain useful but cannot replace that acceptance.
