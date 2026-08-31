# ADR-0003: Adopt Paddle Billing as the SaaS commerce boundary

- Status: Proposed — Product Owner approved; Tech Lead sign-off pending
- Date: 2026-08-31
- Decision owners: Product Owner, Tech Lead
- Related: CR-002, WBS 1.9

## Context

SignFlow needs checkout, subscriptions, invoices/receipts, SaaS tax handling, refunds/adjustments and a customer self-service portal. Supabase remains the application identity/data/file/queue platform, but it is not the commercial transaction processor. The previously documented Stripe boundary is superseded.

## Decision

1. Paddle is the source of truth for customer, subscription, transaction, adjustment/refund and SaaS tax/receipt state.
2. Supabase stores only provider identifiers, verified provider events, normalized billing projections, entitlements, usage reservations/ledger and reconciliation results. Card data never enters SignFlow.
3. The webhook handler reads the unmodified request body and verifies `Paddle-Signature` before parsing or mutating state. Invalid signatures return a non-success result and create no business projection.
4. `provider_event_id` is unique. A replay must return the previously committed outcome without duplicating entitlement, ledger, audit or notification records.
5. Webhook arrival order is not trusted. Projection changes compare provider event time and current provider state; ambiguous, stale or gap-detected sequences enqueue reconciliation against Paddle's canonical API state.
6. Checkout and customer-portal sessions are created server-side. Sandbox, staging and production use separate vendor accounts/credentials/webhook destinations.
7. Entitlements are a local projection, not an independent billing truth. A daily reconciliation job reports subscription/transaction drift; no existing customer assets are deleted when access changes.
8. Refunds, chargebacks and adjustments update commercial status and future paid actions through explicit policy. They never rewrite historical usage events.
9. Proposal tax calculated for a sign customer's job is a separate domain from SaaS subscription tax handled by Paddle.

## Minimum handled event classes

- subscription lifecycle: created, updated, paused, resumed, canceled;
- transaction lifecycle required to activate and reconcile paid access;
- adjustment/refund/dispute lifecycle required to correct entitlement or finance state;
- customer/business changes needed for portal and invoice attribution.

Exact event names and payload schemas are pinned to the installed Paddle SDK/API version and covered by contract fixtures; business code does not switch directly on unversioned raw payloads.

## Acceptance gates

- 100 invalid-signature fixtures produce zero writes.
- Replaying the same accepted event 100 times produces one normalized provider event and one business effect.
- Permutations of the same lifecycle event set converge to the same final projection in 100% of property-test runs.
- Daily reconciliation detects every seeded drift and resolves or quarantines it with a trace ID.
- Browser bundles and logs contain zero Paddle secret keys or card fields.

## Consequences

SignFlow gains a single commercial boundary and avoids duplicating tax/receipt logic. The application must maintain resilient webhook/reconciliation code and cannot grant permanent access solely because a browser checkout callback reports success.
