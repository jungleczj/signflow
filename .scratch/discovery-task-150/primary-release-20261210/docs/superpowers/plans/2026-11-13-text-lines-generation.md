# Text Lines generation implementation plan

> **For agentic workers:** use `superpowers:subagent-driven-development` with the file ownership below; when a worker is unavailable, the main agent executes that package. Steps use checkbox tracking.

**Goal:** submit approved text rows (with optional existing Artwork) through the real authorized Mockup generation API, preserving row geometry, per-row fabrication, provenance and reload.

**Architecture:** an authenticated read-only preparation endpoint renders bundled-font text into fixed SVG paths and composes those paths with authorized, hash-checked Artwork. The existing guarded APPEND upload persists one combined Artwork; the existing generation request stores full `spec.composition` in its immutable JSONB snapshot. Worker uses per-element rules/QA instead of flattening to Primary. No database migration or new paid model route.

**Tech stack:** existing Next/React/Sharp/Supabase contracts; exact `fontkit@2.0.4` per [ADR-0007](../../adr/0007-freeze-mockup-text-outlines-with-fontkit.md).

**Spec:** [accepted Text Lines UI and limits](../../ui-evidence/mockup-text-lines-2026-11-12.md), [Mockup pipeline](../../templates/mockup-pipeline-spec.md), AGENTS.md. Product Owner's 2026-11-13 “可以，开始实施” accepts the visible UI and authorizes this implementation within the existing Mockup stage.

## Global constraints and review focus

- Preserve existing UI; reuse current Generate, errors and saved-mockup replacement confirmation. APPEND also archives a current mockup, so never bypass confirmation or expected-current ID.
- All source assets must belong to the current authorized project/sign/photo, remain active and match their recorded hashes. Do not trust client paths or embedded source URLs.
- Text paths/font bytes are deterministic; unsupported exact fonts/weights/glyphs fail before upload/provider. Keep drafts on every failure.
- Single composition, existing provider call count/retry limits. Different row colors/lighting must not use Primary-wide recolor or QA; uncertain mixed NIGHT stays manual review.
- Retry keeps stable asset identity; changing text/settings/placement changes the hash/key. A photo switch while preparing must not upload or start another photo's draft.
- Published text, source Artwork IDs, row order/spec/placements and hashes reload from the same immutable generation; later edits create new inputs.

## Ownership and integration tasks

### 1. Domain snapshot and prompt — text_style_review

Files: new `packages/vertical-signage/src/mockup-text-composition.ts` and test; existing `mockup-prompt.ts`/test and `index.ts`.

- [x] Red: malformed composition, per-row styles, injection text exclusion and prompt size tests.
- [x] Implement `MockupTextLineInput`, frozen row/artwork/composition contracts, `validateMockupTextComposition(unknown)` and `mockupTextLineSpec(line)`.
- [x] Preserve legacy prompts; composition prompt retains architectural/geometry protection and per-element styles, with bounded size.
- [x] Run vertical-signage tests/typecheck and review its task delta.

### 2. Font publication — text_line_model

Files: new `apps/web/src/lib/projects/mockup-text-path.ts`/test/type declarations and Inter license.

- [x] Red: complete-run paths/kerning/spacing/outline/bounds, exact hashes, unsupported fonts/glyphs rejected.
- [x] Implement `renderMockupTextPath(line): Promise<{svg,widthPixels,heightPixels,fontHash,pathHash}>` using fixed font files and native outlines.
- [x] Run actual font tests and typecheck; no paid/network font generation.

### 3. Preparation and UI integration — main agent

Files: new preparation/composition HTTP/server/client helpers and route under `apps/web`; existing text editor, generation client/HTTP/server and editor/input adapters only where required.

- [x] Red: auth/tenant/source/hash refusal, multiple lines and Artwork mixing, no data writes during prepare; truthful failure before upload.
- [x] Prepare a path-only/embedded-PNG SVG with union placement and normalized per-element bounds, no external resources; return the validated immutable snapshot.
- [x] Reuse guarded append/confirmation; retain source Artwork and text drafts, hide only internal derived artifacts, retain expected-current/conflict checks.
- [x] Submit composite artwork ID/spec/union placement through the existing generation endpoint; validate snapshot/hash before start. Restore rows from saved composition without overwriting dirty edits.
- [x] Browser fixture: prepare → real upload-client boundary → generation → readback/reload, mixed row settings, failure retry and photo isolation; no live paid calls without a bounded verification budget.

### 4. Worker — text_contract_audit

Files: existing `mockup-generation-worker.ts` and test only; baseline backed up in `/tmp` before edit.

- [x] Red: different line colors stay separate, composition hash mismatch fails before provider, no per-line paid requests.
- [x] Validate frozen composite asset/hash/size, skip Primary-wide recolor and perform per-element color/lighting QA from normalized bounds; keep original legacy behavior.
- [x] Preserve bounded provider flow and manual review where mixed illumination cannot be established automatically.
- [x] Run worker tests and review its task delta.

## Integration gate

- [x] Domain/font/HTTP/client/worker tests; browser fixture; lint/typecheck; scoped diff/format review.
- [x] Append exact current-diff commands/results/artifacts and remaining live verification limits to the unique Mockup task ledger.
- [x] Commit only ownership-separated, verified work; never mix earlier uncommitted tasks, push, fabricate cloud success, or change production schema/history.

**Verification boundary:** all implementation and local integration checks run against the current working tree. Real tenant persistence, paid model output quality and Product Owner acceptance of generated text remain unverified. Integration hunks overlap earlier uncommitted work and are preserved as a scoped patch rather than committing unrelated changes. See the unique task ledger and evaluation evidence.
