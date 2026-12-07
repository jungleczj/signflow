# ADR-0010 — Public source first; Apollo free-credit fallback remains gated

Status: DEFERRED / superseded before delivery. Product Owner explicitly abandoned Apollo for this stage after observing paid-only API access. No Apollo service, route fallback, UI prompt, credential or request remains in runtime.

## Historical proposal (not current implementation)

Product Owner on 2026-12-03 requested public free sources first, then Apollo's free allowance when public sources do not find a contact. A public result with a non-suppressed usable email or phone stops the lookup. A genuine no-match result permits checking the optional Apollo connection. Public-source failure is an error, never evidence that no contact exists. Known suppression cannot trigger a fallback that bypasses it.

The initial free public provider is CMS NPPES for organization office phones with exact business/address matching. This remains limited healthcare coverage. The temporary sequential policy and its tests were removed following the final instruction. The route now queries the public directory directly and returns an honest no-match without an Apollo fallback or connection prompt. No vendor request or credit consumption occurred.

## Permission, cost and scope

OBSERVED official documentation, checked 2026-12-03:

- [Apollo pricing](https://www.apollo.io/pricing), FAQ about external customer products: ordinary plans cover internal business use; external product/customer data use requires a separate agreement.
- [People Search](https://docs.apollo.io/reference/people-api-search): `api/v1/mixed_people/api_search`, zero credits, no email/phone returned.
- [Company Search](https://docs.apollo.io/reference/organization-search): `api/v1/mixed_companies/search`, one credit per page.
- [People Enrichment](https://docs.apollo.io/reference/people-enrichment): `api/v1/people/match`; email/demographic retrieval can consume one credit, mobile adds eight; waterfall may consume more.
- [Credit balance](https://docs.apollo.io/reference/view-credit-usage-stats): `api/v1/usage_stats/credit_usage_stats`, zero credits, actual cycle allowance/consumed/remaining. Published allowance is not proof of this account's live balance.

A scoped server-side key is preferred to a master key. All requests use `x-api-key`, never query-string credentials. Do not log keys, payload contact data or raw provider responses. No new package dependency is needed. Free credits still have scarcity and must never be exposed through an anonymous shared account.

If revisited in a newly authorized scope, require an authenticated organization/actor, a scoped secret, suitable data-use permission, actual free-plan/balance checks and an atomic budget/idempotency implementation; no retries, mobile reveals, waterfall, paid purchase or overage are authorized by this phase. Reusing a free account across customer organizations is not allowed by this decision.

Alternative: remain public-only with explicit missing values. This remains the operational behaviour until the Apollo conditions can be validated. Do not manufacture a successful provider connection from UI status text or fake data. No account signup, payment, OAuth grant, cloud secret write or real Apollo request has been performed.
