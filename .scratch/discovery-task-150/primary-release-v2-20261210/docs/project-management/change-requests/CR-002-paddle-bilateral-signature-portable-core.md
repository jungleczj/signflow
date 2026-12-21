# CR-002: Paddle, bilateral e-signature and portable workflow core

- Status: APPROVED
- Requested/approved: 2026-08-31
- Requester/approver: Product Owner
- Baseline: 1.0 → 1.1
- Schedule: remains 24 weeks; any critical-path increase requires a new CR

## Requested change

1. Replace the previous SaaS payment boundary with Paddle.
2. Require both the sign company and client to electronically sign a frozen Proposal before execution.
3. Make workflow code portable to later design verticals, using pickleball-court design as the non-production architecture fixture.
4. Clarify that `Shop Location` means the subscribing sign company's own branch, not a customer/project/sign location.

## Scope impact

- Phase 0: add architecture/signature/billing contracts and ADRs.
- Phase 1: Paddle webhook/reconciliation and Core/Vertical Pack scaffold become foundation gates.
- Phase 2: split address terminology and register the signage workflow instead of hard-coding it.
- Phases 4–5: survey schemas, scene parameters and renderers are vertical adapters.
- Phase 6: replace one-party approval with seller-first/client-second Signature Ceremony and executed PDF.
- Phase 7: Handoff requires a completed ceremony and both signature hashes.
- Phase 8: pilot funnel measures `EXECUTED`; portability fixture remains CI-only.

## Quantified acceptance

- Paddle signature failures accepted: 0; a provider event replayed 100 times has one business effect; all seeded out-of-order sequences converge after reconciliation.
- Executed proposals missing either party: 0; signature evidence completeness: 100%; any frozen-content change invalidates the old ceremony.
- Core→vertical dependency edges: 0; signage and pickleball fixture common-contract pass rate: 100%.
- `ShopLocation` reused as `ClientLocation`, `ProjectSite` or `SignLocation`: 0 schema/API fields.

## Cost and risk

The change adds billing reconciliation, signature evidence/state-machine work and architecture tests. It reduces SaaS tax/payment implementation scope through Paddle and reduces later migration risk. If these gates cannot fit within W3–W5 and W18–W20 without dropping P0 quality gates, the Tech Lead must raise a schedule/scope CR instead of weakening them.

## Documents affected

`AGENTS.md`, `CONTEXT.md`, PRD, phase plan, master ledger, technical specification, Supabase schema/scaffold, proposal templates and pricing/unit-economics documentation.

