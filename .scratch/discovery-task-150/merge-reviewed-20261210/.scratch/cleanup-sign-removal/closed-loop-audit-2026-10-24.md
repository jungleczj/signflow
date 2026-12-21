# Cleanup closed-loop audit — 2026-10-24

**Status: IN_REVIEW**

This audit records the current local implementation and the remaining acceptance evidence for Cleanup persistence across photos in one project. It does not establish cloud persistence or a live model call.

## Evidence labels

- **OBSERVED** — directly present in local source, tests, or a recorded command result.
- **INFERRED** — conclusion from local implementation, not yet demonstrated against the live authenticated app or database.
- **OUR DESIGN** — required user-facing behavior and acceptance contract.

## Audit summary

### 1. Implementation chain: defects and risks

**OBSERVED:** Local code now carries photo-scoped Cleanup state through the project/sign/photo identity, keeps the original baseline separate from the active cleanup version, verifies an APPLY receipt, refreshes the project and session, and waits for the refreshed session to report the same active version before starting the comparison reveal. The worker emits structured lifecycle events with a propagated trace ID and bounded fields. The targeted run covers seven directly targeted UI/flow/model files plus worker, runtime, HTTP, and route support suites.

**INFERRED — unresolved chain risks:** These local checks do not prove that the authenticated 3000 app’s SQL/API projection returns A’s saved pointer after switching A→B→A, or after reload. General production routing still requires an approved/evaluated Registry profile. Owner-triggered pending-model work remains subject to the server's existing scoped worker claim and cost controls; this audit did not alter cloud budget state. Persistent image QA has scalar seam/tone/texture and mask-coverage checks, but the v2 review found geometry/texture acceptance insufficient for sign-edge and shadow removal with facade preservation. No cloud write, live provider call, or authenticated A→B→A success is claimed.

### 2. Interaction improvements

**OBSERVED:** The active Cleanup path now shows a plain photo-sized busy overlay with “正在后台擦除招牌，预计约 1–2 分钟”; hides success and capability/evaluation detail from status UI; sanitizes real failures to generic user copy; and omits preview provider/confidence metadata from the active UI. If status reads fail while a job remains pending, the overlay stays visible and a generic, dismissible status/long-wait message appears in the below-photo slot. Finite polling can pause without leaving the user with an indefinitely unexplained overlay. A legacy local-preview code path still exists, but local preview is disabled for the primary Cleanup action and its metadata is not rendered by the active path. After APPLY is acknowledged, the one-shot divider reveal remains pending until the refreshed session reads back the receipt’s active version ID. It compares the original baseline image with the latest active image and resets the pending reveal on photo identity change. Worker lifecycle diagnostics are structured server-side events, with safe fields and a trace ID.

**INFERRED:** These interaction improvements are implemented in the local path; unit tests cover the plain progress copy, status sanitization, receipt handling, and relevant comparison rendering. The source contains the one-shot readback-gated animation, but browser timing and non-replay behavior have not been demonstrated in the authenticated app. This does not establish that Cleanup is currently enabled for this account or that a paid model is approved. The user-facing contract is no success toast, concise error only, and no provider/model/task-stage text.

### 3. Why the Cleanup button was grey on page load

**OBSERVED:** Opening the editor calls the Cleanup workspace read and derives button capability from the Registry status. It does not call `apply_cleanup_session_command`, enqueue a job, invoke Gemini, or inspect the active photo's image quality. The SQL projection reports a pending model as unavailable for general production routing, and the UI previously treated that as a universal click blocker.

**OBSERVED — local fix:** The read endpoint now exposes a pending route only when the verified organization/user matches the existing owner-scoped evaluation authorization and the server has its required provider/worker capability. A normal workspace read remains read-only; only the explicit Cleanup command queues execution. The worker still performs result QA after Gemini returns and enforces its existing scoped claim checks. Tests assert that a pending model becomes available only for the scoped evaluator, that missing server capability or scope stays unavailable, and that reading the page does not call the command or worker.

**INFERRED — remaining runtime gate:** This removes the false page-load block for a scoped manual invocation; it does not prove the current 3000 server has the matching evaluator scope/configuration, that the cloud-side budget qualification allows a new claim, or that an image result passes QA and saves. No budget SQL or cloud state was changed. Do not describe a click as a successful Gemini request until the authenticated page and worker are verified.

## Primary failure and acceptance path

**OUR DESIGN — primary repro and acceptance path:** In one project and sign, with photos A and B, perform `A APPLY → switch to B → return to A`. The user-visible comparison on A must remain the original Survey image for A versus A’s latest applied cleanup version. B must resolve its own cleanup session and active version; it must not inherit A’s state. Returning to A must load A’s saved active version without another detect or provider call.

The same contract applies after refinement: after two successful `REFINE` operations on A, the “before” image remains A’s original baseline and “after” is the newest active refinement. `Original` on A clears only A’s active pointer and restores A’s original image. Switching away and back must continue to resolve each photo by its own session/pointer.

## User-facing interaction contract

**OUR DESIGN — requested by Product Owner on 2026-10-24:**

1. After the user clicks Cleanup, cover the full photo with the existing semi-transparent progress overlay. Show only that background work is running and an approximate wait of **about 1–2 minutes**. Do not expose provider/model names, job stages, capability/evaluation details, or internal error codes in normal UI copy; retain operational details in sanitized server-side logs.
2. Once the persisted APPLY receipt confirms the expected version is active, show the new result without a success toast, status banner, or extra save action.
3. On each newly confirmed result (including a later refinement), run one automatic before/after wipe: start with the original image fully visible and the comparison divider at the far right, then move the divider to the far left to reveal the latest active cleanup image. Keep the comparison’s before image anchored to the original photo and its after image anchored to the latest active version. Do not replay the wipe on page reload or when switching photos; only a newly confirmed version starts it.
4. Show a concise, dismissible user-facing message only on a real failure. Keep diagnostics such as provider, model, operation, job ID, failure code, and timing in background logs rather than the page.

**OBSERVED — current local UI:** Busy state uses a photo-sized semi-transparent overlay and the plain 1–2 minute estimate. `cleanupStatusMessage` hides capability/evaluation details and success feedback; actual operation failures and status-read failures are sanitized to generic messages. While work is pending, a status-read or long-wait failure is classified as an error and shown dismissibly below the image while the progress overlay remains visible. This avoids hiding the status error solely because the job is still busy. The active Cleanup UI no longer exposes provider/model/confidence metadata. APPLY is considered confirmed only when the receipt identifies the submitted version; the divider starts at the right and begins a one-shot reveal only after a session readback reports that version active. Its before image remains the original baseline; its after image is the latest active version. This source/test evidence does not prove cloud persistence or authenticated UI behavior.

**INFERRED:** The requested interaction behavior is implemented in the local path, with authenticated-page and persistence verification still open. A disabled action caused by the Registry model-approval gate remains a separate capability issue; payment does not establish evaluation approval.

**INFERRED:** This is the primary reported failure path and a useful acceptance contract; the current local evidence does not establish the root cause or prove the behavior against the live database and authenticated page.

## Local implementation and regression evidence

**OBSERVED — local source:**

- The cleanup canvas identity includes project, sign, and photo version, preventing UI state from being keyed only by the sign: `apps/web/app/projects/[projectId]/mockups/new/cleanup-ui-model.ts:9-14`.
- Cleanup session projection uses a frozen baseline hash and the session’s active pointer: `cleanup-ui-model.ts:135-138`.
- The SQL schema enforces session identity per organization/project/sign/baseline photo. The workspace projection looks up a session by the requested photo version and scopes versions through that session: `supabase/schemas/62_cleanup_sessions.sql:46-67,422-461`.
- APPLY/REFINE verifies that a version belongs to the same session and baseline photo; APPLY updates that session’s active pointer, while RESTORE clears that session’s pointer: `supabase/schemas/62_cleanup_sessions.sql:369-397`.
- The project mockup projection builds per-photo cleanup fields from each photo’s ID: `supabase/schemas/62_cleanup_sessions.sql:497-506`. Sign-level summary fields use the first photo; the editor’s selected-photo view is the relevant projection for A/B switching.
- REFINE uses `view.correctionVersion` (candidate → prior refinement source → active version); SQL accumulates prior masks and APPLY advances the active pointer. This is local code semantics, not live DB evidence.
- The comparison model keeps `baselineAssetUrl` tied to the session’s baseline content hash and `activeAssetUrl` tied to `active_cleanup_version_id`.

**OBSERVED — local regression tests:**

- `cleanup-ui-model.test.ts:26-80` covers photo-specific state and A→B→A model resolution.
- `cleanup-ui-model.test.ts:559-641` covers two successive REFINE versions while retaining the original baseline and using the newest active output.
- Cleanup targeted Vitest set passed **11 files / 154 tests** (7 directly targeted UI/flow/model files plus 4 worker/runtime/HTTP/route support files). It includes coverage that a generic status-read/long-wait message stays visible below the image while the pending job overlay remains active, plus the pending-model capability/read-only behavior above. The command was:

  ```sh
  pnpm --dir apps/web exec vitest run \
    'app/projects/[projectId]/mockups/new/cleanup-controls.test.tsx' \
    'app/projects/[projectId]/mockups/new/cleanup-automatic-options.test.tsx' \
    'app/projects/[projectId]/mockups/new/cleanup-status-polling.test.ts' \
    'app/projects/[projectId]/mockups/new/cleanup-controls-session.test.tsx' \
    'app/projects/[projectId]/mockups/new/cleanup-ui-model.test.ts' \
    'src/lib/projects/mockup-read-model.test.ts' \
    'app/projects/[projectId]/mockups/new/cleanup-command-flow.test.ts' \
    'src/lib/projects/cleanup-session-worker.test.ts' \
    'src/lib/projects/cleanup-session-runtime.test.ts' \
    'src/lib/projects/cleanup-session-http.test.ts' \
    'app/api/projects/[projectId]/mockup/cleanup-session/route.test.ts' \
    --reporter=dot
  ```

- `pnpm --dir apps/web test -- --reporter=dot` passed **120 files / 854 tests; 2 cloud-only tests skipped**.
- `pnpm --dir apps/web typecheck` passed.
- `pnpm --dir apps/web lint` passed.
- `git diff --check` passed.

These results establish local source and regression coverage only. They do not prove SQL execution, cloud persistence, authenticated browser behavior, or a Gemini request.

**OBSERVED — current local persistence guard:** APPLY/RESTORE cause project artifact reload plus session refresh, and APPLY is considered confirmed only when the command receipt is `APPLIED` and returns the exact submitted version ID. A missing or mismatched active pointer does not count as success. This closes a false-success gap in local command handling; the A→B→A behavior still needs the SQL/API projection and authenticated app checks listed below.

**OBSERVED — current logging path:** Worker lifecycle events use fixed event names and structured allowlisted fields such as trace ID, job ID, operation, terminal status, elapsed milliseconds, version ID, and sanitized Cleanup error code. Provider response text and image data are not included. The same trace ID is propagated to the worker logs; local tests assert safe event fields. These are local logging guarantees, not an assertion that production log ingestion has been inspected.

**INFERRED — persistent image QA risk from v2 review:** The worker now measures seam jump, tone offset, texture, and mask coverage before storing an output, but the v2 review found the persistent worker’s current geometry and texture thresholds insufficient to establish that sign edges/shadows are fully removed while facade structure is preserved. Treat these checks as a partial guard, not a complete image-quality gate. Do not claim the persistent QA gate is fully verified. Owner: Tech Lead. Impact: a candidate may pass scalar thresholds while retaining geometric residue or producing visually implausible texture. Exit condition: compare persistent worker acceptance against the v2 deterministic geometry/texture checks on representative wall/sign/shadow fixtures, then record passing tests and a human visual review before enabling that gate as accepted quality.

## Remaining acceptance gaps

1. **Per-photo SQL/API projection contract test — owner: Tech Lead.** Add a local contract or integration test that projects two photos in the same project independently: A has an active cleanup version, B has none (and vice versa), then switch A→B→A and verify each photo’s `cleanupSessionId`, `activeCleanupVersionId`, baseline, and version list. Current `scripts/db/cleanup-session-schema-contract.test.mjs:169-171` only performs broad source-pattern checks; it does not assert that the API/SQL projection correlates each result to `photo.value.id`. No per-photo SQL/API A/B regression test has been run.
2. **Registry/model approval gate — owner: Tech Lead.** Resolve the model’s evaluation/approval state through the existing approved process. The current local worker still enforces `CLEANUP_MODEL_NOT_APPROVED`; payment is not approval. Do not claim the account can currently execute Cleanup until an approved capability is read back and a real job succeeds. Current approval state is not verified live in this audit.
3. **Persistent image-quality gate — owner: Tech Lead.** Resolve the geometry/texture adequacy risk from the v2 review with representative fixtures and explicit acceptance criteria. Current scalar seam/tone/texture and mask-coverage checks are partial and must not be described as fully validated.
4. **Authenticated 3000 end-to-end verification — owners: Tech Lead and Product Owner.** In the real signed-in UI, execute A APPLY → B → A, reload, perform two refinements, verify Original is still the initial A image and the latest result is shown after, then restore A and confirm B is unchanged. Also verify a single right-to-left wipe begins only after the exact active version is read back and does not replay on reload/photo switch. Record the visible result and relevant photo/session/version identifiers or hashes. This has not been verified in the authenticated 3000 app during this audit.

## Readiness decision

**INFERRED:** Local code and targeted tests cover photo-scoped state, receipt confirmation, sanitized user-facing status, and structured worker logs; source code implements the readback-gated original-versus-latest wipe. The core interaction improvements are locally implemented, but cloud persistence, Registry approval, persistent image-quality adequacy, animation behavior in the browser, and authenticated 3000 A→B→A behavior remain unverified. Keep the task **IN_REVIEW** until those gaps are closed. No cloud save or live model call is claimed as verified here.

## 2026-10-24 Product Owner three-point flow update

`OUR DESIGN`: Product Owner clarified that every valid Gemini image should be saved and iteratively improvable. The persistent worker no longer rejects output based on its local seam/tone/texture scores. PNG validity, expected dimensions/hash, private Storage presence, tenant ownership, and exact outside-mask pixel preservation remain technical integrity checks. Correction text is fetched from the immutable command receipt through a service-role-only RPC bound to the running job's valid lease and appended to the fixed route prompt. Existing active-version application keeps the original Survey baseline for comparison and uses the latest cleanup version as the next iteration input.

`OBSERVED`: Targeted local worker/provider/runtime tests: 151 passed. The schema/migration contract: 2 passed. `pnpm db:validate`: passed. No live Gemini call, cloud migration, or authenticated 3000 browser verification was performed. This update supersedes audit item 3's suggestion to use local aesthetic thresholds as a save gate. Registry approval and evaluation/budget routing are separate execution availability controls and remain outside this three-point code slice.
