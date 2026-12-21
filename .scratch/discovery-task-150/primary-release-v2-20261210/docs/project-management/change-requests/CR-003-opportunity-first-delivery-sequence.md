# CR-003: Opportunity-first delivery sequence

- Status: APPROVED
- Requested/approved: 2026-08-31
- Requester/approver: Product Owner
- Baseline: 1.1 → 1.2
- Schedule: remains 24 weeks; task allocation changes, not the MVP outcome

## Requested change

1. The first user-visible engineering phase must deliver Opportunity Discovery. A platform-only phase is not an acceptable first product milestone.
2. Phase 1 may build only the infrastructure required by the Opportunity Discovery vertical slice: repository/CI, Auth, tenant isolation, audit/idempotency, approved source ingestion, provenance, normalization, deterministic scoring, review queue, Map/List/Detail UI, suppression, observability, and Vuely UI evidence.
3. Move production lead-quality hardening, Places, Paddle entitlement, Model Registry, worker/storage hardening, and portability hardening to Phase 3 after the unified Project service exists.
4. Move real/synthetic image, weak-network, historical quote, Proposal rendering, and bilateral-signature experiments to their owning phases. They no longer block G0 or Phase 1.
5. G0 becomes two composite readiness decisions: `OPPORTUNITY_BASELINE_READY` and `DELIVERY_BASELINE_READY`. Both must pass; a composite gate cannot hide a failed P0 subcheck.

## Business value

- Tests the primary differentiation—finding signage opportunities—before investing in the full survey/mockup/proposal chain.
- Produces a reviewable customer workflow at G1 instead of an invisible platform milestone.
- Keeps technical foundations demand-driven while preserving tenant isolation, provenance, compliance, and idempotency as non-negotiable P0 requirements.

## Scope and schedule impact

- Phase 1 expands from platform foundation to an Opportunity Discovery Alpha and owns W3–W6.
- Phase 2 remains unified Project dual entry and owns W7–W8.
- Phase 3 becomes Opportunity Quality, Commercial and Platform Hardening and owns W9–W10.
- Phases 4–8 and Phase 6 bilateral signatures retain their product meaning and numbering.
- No feature is removed. Image/quote/weak-network evidence is deferred to G4/G5/G6 where it can be measured against working product behavior.

## Quantified acceptance

- G1 must expose approved-source signals in Map/List/Detail, with source evidence completeness `100%`, deterministic score reproducibility `100%`, unconfirmed-signal auto-project/outreach count `0`, and cross-tenant access successes `0`.
- Phase 1 UI pages must have Vuely UI Evidence Maps, visual regression for the five target viewports, console errors `0`, keyboard/reduced-motion checks, and Product Owner visual acceptance.
- Phase 1 may use manual entity review; automatic merge remains disabled until Phase 3 proves `>=98%` precision on `>=300` human-labeled pairs.
- Synthetic storefront variants must remain `SYNTHETIC_SPIKE_ONLY`; structural consistency is enforced by `AGENTS.md`, and they cannot satisfy real field-capture gates.

## Risks and controls

- **Risk:** Opportunity UI is built on weak foundations. **Control:** Auth/RLS/provenance/idempotency are Phase 1 P0 gates, not deferred.
- **Risk:** Phase 1 scope grows. **Control:** no Places, Paddle, image worker, paid model routing, automatic merge, Survey, Mockup, Quote or Proposal implementation in Phase 1.
- **Risk:** Reordering hides deferred validation. **Control:** each moved experiment appears explicitly in G3–G6 and the master RAID ledger.

## Alternatives rejected

1. Keep a platform-only Phase 1 and demonstrate Opportunity in Phase 3: rejected by Product Owner because it delays validation of the product's main differentiator.
2. Begin Opportunity UI with fake data only: rejected because provenance and real approved-source fixtures are part of the value proposition.
3. Remove image/quote/weak-network validation entirely: rejected; the evidence moves to the phase that owns the behavior.

## Documents affected

`AGENTS.md`, the phase delivery plan, the master delivery ledger, G0 readiness evidence/audit, Phase 0 issues, and later Phase 1–6 execution issues.

