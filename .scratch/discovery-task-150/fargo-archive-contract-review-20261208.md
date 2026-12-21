# Fargo NEWC archive contract review — 2026-12-08

OBSERVED / IN_REVIEW. Task-150 evidence, not another ledger. Owner: independent read-only contract reviewer; parent owns all implementation, database, shared ledger and commits. Exclusive outputs: this Markdown and same-name JSON only. No network, product/SQL/source edits, DB/Auth/tenant access, migration, activation, contact publication or outreach. NYC file ownership remains with parent.

## Result

The existing database can truthfully archive `2612-0165-NEWC` / `5600 14 Ave N` as a **New Building** for PickUp USA Fitness. The current TypeScript projection silently drops its real planned use, and would misclassify eligible new construction as tenant improvement if only the eligibility issue were bypassed. Archive storage and product projection are separate gates; storing the lead does not prove it appears correctly in Discover.

| Finding | Exact current location | Effect |
| --- | --- | --- |
| Fitness candidate is dropped | `apps/web/src/lib/opportunities/discovery-archive-model.ts:198`, helper at `:898` | `storefront('New fitness venue building')` is false because the positive word list omits fitness/gym. The row is silently skipped. |
| New construction receives renovation intent | Same file `:312` | Scoring always receives `TENANT_IMPROVEMENT`; current `phase1-v3` assigns 40 intent points to that type. |
| New construction is displayed as renovation | Same file `:349` | Output `signal` is always `Tenant improvement`, regardless of source `permitType`/`workClass`. |
| No schema type blocker | `supabase/schemas/149_discovery_source_contacts.sql:108`, `156_discovery_storefront_fields.sql:3` | `planned_use`, `permit_type`, `work_class`, `sub_type`, `scope_description` are text; there is no constraint requiring renovation or forbidding new buildings/fitness. |

`OBSERVED` local execution of the actual current `projectDiscoveryArchive` function with synthetic, source-shaped input: new fitness building → **0 projected rows**. A counterfactual new retail building with the same `New Building` facts → **1 row**, `signal='Tenant improvement'`, intent **40**. This is a local contract demonstration, not a real tenant/UI/API acceptance, and is not permission to rewrite the fitness planned-use text to retail/storefront.

## Source and existing contract evidence

- Saved v3 candidate facts, identically reproduced by the source's two prior runs: filed **2026-12-07**, `plannedUse='New fitness venue building'`, `signalStage='NEW_CUSTOMER_FACING_BUILDING'`, rule `fargo-open-commercial-storefront-v2`; signage need, supplier selection and buyer authority remain UNKNOWN.
- Exact saved report row: Project `2612-0165-NEWC`; Type `New Building`; Filed `12/07/26`; Address `5600 14 Ave N`; description explicitly says a building for PickUp USA Fitness / private members-only basketball facility. Inspections, Planning, Engineering and Fire are Pending; Health N/A. Membership access does not make it residential or an unidentified commercial shell.
- Saved report links that exact application to `https://permits.fargond.gov/PrmtView.aspx?ref=5Q5S3N`; saved public detail contains New Building, target address and brand. Identity is anchored by the original report link, not a guessed detail URL. Raw report/detail/brand hashes and UTCs are preserved in the companion JSON and original private manifests.
- Saved brand Fargo/locations pages support a planned Fargo venue / Coming soon. They belong to one publisher and do not by themselves verify a legal operator, person, phone, buying authority or supplier window. The independent contact-source review reports zero candidates reaching its publication gate.
- `docs/research/us-sign-lead-source-catalog.md:63` includes explicit new-commercial construction as a conditional primary signal; `:67` includes NAICS 71 fitness/entertainment. That existing general contract and Fargo's current reviewed v2 rule support this customer-facing new-building candidate; they do not authorize arbitrary commercial shells or an all-fitness keyword bypass.

## Truthful storage using existing fields

`OUR DESIGN / minimal mapping recommendation`, subject to parent's normal bounded write review:

- Keep exact source/version/record ID, application day, source status, source URL, UTC, hash and immutable bytes. Use the existing `renovation_record_id` FK as the legacy pointer to the actual construction application; its column name is not a license to alter the source into a renovation. Preserve report selection coordinates/index and public-detail link when storing batch bytes, following existing reviewed import scripts.
- Store `planned_use='New fitness venue building'`, `permit_number='2612-0165-NEWC'`, source-backed `permit_type='New Building'` / `work_class='New Building'`, fitness `industry_label`, and a factual new-building `scope_description`. Do not manufacture a subtype, dimensions, coordinates or exact opening day. Supply `field_record_id` and `address_record_id` as required by schema156; a website value also needs `website_record_id`.
- Keep the actual original Filed text and nominal day. Do not substitute observation/update time, the brand Coming soon text, or an inferred opening date for application recency.
- Preserve `qualification_version='fargo-open-commercial-storefront-v2'` and stage/caution in the immutable evidence/review payload. Those extra derived fields are not presently exposed as dedicated DTO fields; do not pretend they already cross the public contract.
- Retain UNKNOWN identity unless the normal exact-current-location identity check supports an upgrade. Sign scope remains NOT_CHECKED or the actual recorded partial/unavailable state; do not copy another city's `NO_MATCH_IN_SCOPE`. Contacts remain empty until their existing independent publication gate is met. Supplier/buyer status remains UNKNOWN.

Existing import pattern: `scripts/contacts/build-discovery-archive.py:116` preserves byte-exact immutable raw evidence; `:196` associates the lead with that record. It is Austin-specific and copies that cohort's sign result, so it is a pattern for provenance/FKs, not a reusable Fargo qualification/sign assertion.

## Minimal backend correction, no migration

1. Make projection eligibility consume the **already source-backed, versioned customer-facing qualification and explicit construction class**, alongside the existing negative scope guards. For this reviewed contract, accept the actual new fitness-building planned use with New Building facts; do not rename it to restaurant/retail or merely append `storefront` to pass the regex. Retain the existing exclusions for residential, office-only, shell-only, repair-only, unproven customer use and unsafe provenance.
2. Derive the existing free-text `OpportunityRecord.signal` (`read-model.ts:105`) from the actual construction class: new building must produce a factual new-construction label. Do not change layout or unrelated UI. UI/CSV consumers of this existing field need targeted regression checks in the implementation task.
3. Avoid the fixed TI score for this new-building branch. Reuse the existing `score=null`, `bucket='UNSCORED'`, null policy/breakdown contract already exercised at `discovery-archive-model.test.ts:566`. Keep current TI scoring for actual renovations. This is the smallest truthful option until a separately reviewed versioned scoring policy covers new construction. The existing scoring API accepts strings, but an unknown type defaults to zero intent and has different renovation penalties; passing a new string is not a reviewed policy. Do not relabel the permit as FUTURE_OPENING merely to obtain an existing weight; Coming soon is not a dated opening event.
4. Keep scope/provenance/recency checks, same-store sign status, all contact cross-validation/suppression, membership and adoption idempotency unchanged. `schema157:61` selects leads by region/application day, then passes existing facts at `:301`; no extra SQL type whitelist blocks the new building. `schema158:76` checks active organization/member and `:96` suppression; its adoption service does not require TI and must not be bypassed.

No new physical column, enum or migration is required for this narrow storage/projection correction. Any later scored construction type is a separate policy decision, not part of this read-only package.

## Required fixture boundaries for the implementation task

- Positive: reviewed new fitness/basketball building with source `New Building`, valid application date/provenance and original planned use survives projection; retains NEWC permit/work type, factual signal label and UNSCORED state. Actual renovation fixture retains TI label/score unchanged.
- Negative: generic shell/warehouse/office/residential/repair; negated gym/new use; absent or incompatible work class/qualification; out-of-window/missing date; invalid hash/permission/source URL; conflicting address/unit. A brand name alone cannot qualify a construction shell.
- Sign facts: NOT_CHECKED, ambiguous/stale/unavailable and matching same-store sign applications stay distinct; a match does not delete the candidate or prove a supplier has been selected.
- Contacts: zero contacts still yields the qualified construction candidate; brand-only, mirrored, wrong-city/social, single-source and unverified-person candidates do not pass the contact gate. Anonymous contacts remain empty. Member provenance, uniqueness, independent sources and suppression rules remain unchanged.
- Projection/adoption: same source facts survive member/public DTO and CSV without a TI label; organization mismatch and invalid membership fail; same org/lead and idempotency replay still produce one adopted Opportunity. No Auth or tenant fixture is created by this review.

## Verification and remaining gate

No implementation was made, so no fix or UI/DB completion is claimed. Read-only verification: exact stored response hash checks, strict saved report parsing, exact application→detail link extraction, and synthetic execution of the current TypeScript production projection; exit 0. The observed failing behavior remains present. Root owns the subsequent implementation and current-diff acceptance.
