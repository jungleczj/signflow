# Phase 4–5 Real Survey and Mockup task contract

Status: `IN_REVIEW` for the local vertical slice; cloud/runtime and provider gates remain open.

## Objective

Replace the Phase 2 text-only Survey and concept-name placeholder with the thinnest real vertical slice:

`Project/Sign → immutable site photo + measurement → immutable artwork → controlled concept placement → day/night render assets → ACCEPT/REVISE → pricing-ready concept reference`.

## Evidence boundary

- `OBSERVED`: Vuely accepts field photos, artwork/logo, cleanup, sign specification and placement; it produces day/night/dimension results and exposes Edit, Refine, Calculate and Proposal actions from results.
- `INFERRED`: Vuely's provider, prompt, masking model and internal scene representation are not observable.
- `OUR DESIGN`: SignFlow freezes artwork hash and geometry, uses editable remove/keep masks, deterministic composition, FLUX Fill primary cleanup, evaluated Gemini fallback, and explicit `VISUAL_ONLY` / `FIELD_CALIBRATED` accuracy.

## File ownership

- Allowed: `AGENTS.md`, `docs/QUALITY_SCORE.md`, this task directory, `packages/vertical-signage/`, project workspace/API files under `apps/web/`, new `supabase/schemas/` and generated forward migration, related tests.
- Preserve all unrelated dirty files and current Phase 1/2 behavior.
- Do not execute cloud Supabase writes, deploy, push, or mutate production data.

## Acceptance contract

1. A signed-in active member can upload a real project site photo and logo/artwork to private storage paths bound to organization/project/sign.
2. Original asset records are immutable and content-addressed; commands carry organization, actor and idempotency key.
3. One real measurement produces a calibrated scale; without it the concept is `VISUAL_ONLY` and cannot become pricing-ready.
4. Front-lit channel letters with optional raceway can be positioned and sized without allowing an image model to redraw the artwork.
5. Render lifecycle is explicit and versioned. Edit/Refine creates a new concept version; refine preserves artwork hash, dimensions and placement.
6. ACCEPT makes the exact concept version available to deterministic pricing; REVISE does not.
7. Refresh restores persisted artifacts. Cross-tenant access is rejected.
8. The shared application shell, fixed sidebar, four-plus-one navigation and result-driven actions remain consistent.

## Known external gate

- Real FLUX/Gemini cleanup requires server-only provider credentials and a fixed evaluation set. Until configured and evaluated, the UI must show cleanup as unavailable/pending rather than synthesize success or sample output. Deterministic composition remains independently testable.
- Read-only runtime verification confirms all six Survey/Mockup migrations, including `20260923150000_project_sign_commands.sql`, and the private `project-assets` bucket are present. Existing zero-Sign Projects can now enter the real Survey/Mockup chain through the shared Add Sign form.
- Local Docker is unavailable, so the SQL has contract/composition coverage but has not been executed against a local Postgres runtime.
- Phase 6–8 remain separate core work: deterministic `QuoteVersion`, immutable `ProposalVersion`, Seller + Client signing ceremony, `ExecutedAgreement`, and a frozen Production Handoff manifest are not implemented by this slice.

## Verification evidence

See [`verification-report.md`](./verification-report.md), [`cloud-migration-runbook.md`](./cloud-migration-runbook.md), [`post-migration-verification.sql`](./post-migration-verification.sql), and [`vuely-gap-audit.md`](./vuely-gap-audit.md). Product Owner runtime acceptance with real storefront and artwork assets remains a separate gate.
