# CR-009: Runtime-switchable CREEM payment provider

- Status: APPROVED
- Requested/approved: 2026-12-17
- Requester/approver: Product Owner
- Baseline: 1.1 → 1.2
- Related: ADR-0016

## Requested change

1. Add CREEM as a second SaaS Merchant of Record while keeping Paddle as the default.
2. Allow the active provider to be switched by a database row without redeploy.
3. Keep the existing checkout-intent authorization, webhook idempotency, subscription/entitlement projection and owner-only cancellation behavior identical for both providers.

## Scope impact

- Runtime settings, plan catalog and billing projection schemas gain additive provider columns.
- Checkout UI branches on the server response between Paddle overlay checkout and a CREEM hosted checkout URL.
- One webhook endpoint dispatches by signature header; both providers may deliver in-flight events after a switch.
- Legal copy names the active MoR generically.

## Quantified acceptance

- With `billing_mode=paddle_sandbox`, checkout, webhook projection and cancellation responses match the pre-change behavior.
- With `billing_mode=creem_sandbox`, a test-mode checkout is created server-side from a catalog product ID and returns a hosted URL; replaying one CREEM event 100 times produces one local projection effect.
- Provider and environment are parsed from the same `billing_mode` row; a switch cannot leave them pointing at different providers or environments.
- Invalid signatures from either provider produce zero business writes.
- A provider switch requires no code change or redeploy and is reflected on the next checkout-intent request.

## Cost and risk

CREEM charges 3.9% + 40c per successful transaction. Main risk is an in-flight event from the old provider after switch; header-based verification and unchanged event uniqueness prevent cross-provider acceptance. Missing webhook secret or product catalog row fails closed instead of silently falling back.

## Documents affected

`AGENTS.md`, `ARCHITECTURE.md`, ADR-0003/ADR-0016, billing schemas and webhook/checkout/cancellation modules.
