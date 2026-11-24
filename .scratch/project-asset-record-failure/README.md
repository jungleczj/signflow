# Photo asset record failure — 2026-10-03

Status: IN_REVIEW — forward repair prepared; awaiting manual cloud execution. Owner: current implementation. Cloud execution owner: Product Owner.

## Contract and evidence

- OBSERVED: user reports `PROJECT_ASSET_RECORD_FAILED`, trace `6292baa7-ded7-4e99-b81c-653cb3113dcb`. Local server confirms POST asset failures. That code is returned only after Storage upload/replay succeeds and `recordAsset` throws; no claim of successful photo registration is made.
- OBSERVED: read-only catalog query against explicitly pinned `cqgahycxekkmjgowwldo` returned `api_execute=true`, `api_is_invoker=true`, `api_calls_runtime=true`, `private_usage=true`, `runtime_execute=false`, `anonymous_runtime_execute=false` (exit 0). Only catalog booleans were returned, no customer rows or credentials.
- INFERRED from confirmed permissions: the authenticated API wrapper cannot execute its inner registration routine. This blocks all commands through that wrapper before the inner routine can validate or write; file-type/UI layout changes cannot fix it.
- Minimal correction: a new schema fragment grants authenticated EXECUTE on the exact private function signature, retaining PUBLIC/anon/service_role denial, existing auth.uid/active membership/Sign ownership guards and API SECURITY INVOKER. No table grants, data repair, Storage deletion or replacement of functions.
- Root-cause audit was parallel/read-only; main owns the new schema, mechanically generated forward migration, corrected contract test and handoff. Existing migrations remain immutable.
- Cloud DDL/DML remains prohibited to agents. The Product Owner must run the supplied migration; subsequent catalog check and user upload/reload prove deployment and real behavior separately. Local mocks are not evidence that cloud upload now succeeds.

## Repair handoff and verification

- Source of truth: `supabase/schemas/52_mockup_command_execution_grant.sql`.
- Generated forward migration: `supabase/migrations/20261003083000_mockup_command_execution_grant.sql`, produced with `node scripts/db/generate-schema-migration.mjs 20261003083000_mockup_command_execution_grant.sql 52_mockup_command_execution_grant.sql` (exit 0). No existing migration was modified; no function body/table policy/data is changed.
- RED: corrected invoker→runtime permission contract failed before the new schema grant (5 pass / 1 fail). GREEN: targeted schema/security + exact composition tests 7/7 pass, exit 0; `git diff --check` exit 0.
- Manual step: Product Owner reviews and executes the generated migration only against `cqgahycxekkmjgowwldo`. Then run `readonly-check.sql`: expect `runtime_execute=true`, `api_execute=true`, `private_usage=true`, `api_is_invoker=true`, `api_calls_runtime=true`, anonymous/service_role execution false.
- Behavioral acceptance: retry the same photo through the real authorized Survey page, require successful asset record response, correct Sign photo display and persistence after refresh. Existing content-addressed Storage upload safely recognizes the already-uploaded object; no cleanup or destructive re-upload is requested.
- Remote migration dry-run/write was not performed: the agent is limited to catalog reads and the default CLI configuration has an unrelated compatibility fault. Until manual execution and real upload evidence return, production repair remains unverified; the earlier fixture-only Survey UI tests are not substituted for this missing DB permission.

## 2026-11-02 artwork upload trace

- **OBSERVED:** The user reported `PROJECT_ASSET_RECORD_FAILED`, trace `3f094d80-c931-4a05-af58-f041c2bf8242`, while uploading artwork. The shared upload handler returns this code only after Storage create/replay succeeds and the database `recordAsset` call throws. The current `ARTWORK` adapter calls `api.upload_artwork_to_photo(bigint,bigint,bigint,jsonb,text,text,text)`, which atomically records the artwork and its selected-photo assignment.
- **OBSERVED — owner-run catalog check before migration:** `assignments_table_exists=false`, `upload_rpc_exists=false`, and `command_runtime_exists=true`. The cloud was missing the photo-scoped assignment table and the exact atomic upload RPC required by the current server path. This confirms the migration gap as the root cause of the reported registration failure; it does not identify a lower-level SQLSTATE for the earlier trace.
- **OBSERVED — owner report:** The Product Owner reports applying `20261031150000_mockup_photo_scoped_artwork.sql`. Its post-migration state is not yet verified. Run [the read-only postcheck](../mockup-editor/owner-photo-scoped-artwork-postcheck-2026-11-02.sql) before retrying upload.
- A safe server log now records only trace ID, `ARTWORK`/`PHOTO`, the fixed RPC operation name, Storage create/replay outcome, and a validated SQLSTATE/PostgREST code. It does not record file name, object path, content hash, prompt, image, or identity.
- The read-only precheck is [artwork-upload-readonly-check-2026-11-02.sql](./artwork-upload-readonly-check-2026-11-02.sql). The photo-scoped forward migration and owner rollout are [20261031150000_mockup_photo_scoped_artwork.sql](../../supabase/migrations/20261031150000_mockup_photo_scoped_artwork.sql) and [the existing rollout runbook](../mockup-editor/owner-photo-scoped-artwork-rollout-2026-10-31.md). Do not repeat an upload solely for diagnosis; after the postcheck passes, verify a single user-intended upload and A→B→A photo isolation.

- Full database static suite: `node --test scripts/db/*.test.mjs`, exit 1, **110 passed / 1 failed**. Failure: `committed Project dual-entry migration is the exact reviewed composition`; the existing dirty schema32/historical Project migration no longer match. Neither was modified in this repair; no history was rewritten or assertion skipped. Owner: Project schema maintenance; impact: aggregate static gate remains red; next action: reconcile the existing forward-change evidence without rewriting deployed migrations. The 7 repair-specific contracts remain green.

## Diagnostic limitations

- Linked CLI direct connection failed on unavailable IPv6. Default repository CLI config also reports pre-existing unsupported `local_smtp`; neither is the application root cause. Catalog check succeeded using the existing configured database URL through an isolated diagnostic workdir, with readonly PG options and output redaction.
- Official Supabase Observability guidance was consulted at https://supabase.com/docs/guides/observability; changelog inspected with no relevant change needed. Markdown URL fetching was unsupported by browser tool; HTML fallback used.
