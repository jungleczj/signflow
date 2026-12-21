# ADR-0011 — Public permit contacts retain their actual roles

Status: first-stage read-only implementation, IN_REVIEW. Buyer identity and purchasing authority are unverified.

## Decision

The Product Owner clarified that opportunities are visible, contact information is missing, and the useful target is the person who can choose the signage supplier. Public applicant/contractor details are an evidence source, not proof of that authority. Reuse the two already approved City of Austin datasets through a separate bounded read-only lookup; no new supplier, dependency, paid service, database table or source-ingestion mutation.

OBSERVED official metadata on 2026-12-03: [Sign/Banner](https://data.austintexas.gov/api/views/8wgz-z8nv) publishes `applicant_name` and `applicant_organization`, no phone/email; it warns that the organization is not always related to the applicant. [Construction](https://data.austintexas.gov/api/views/3syk-w9eu) publishes applicant/contractor names, organizations and phones, no email. The existing ingestion selectors did not request these fields. Schema-only evidence is in `.scratch/discovery-contacts-rollout/metadata-{dataset}.json`, with no personal records.

Contacts loads the current 20 opportunities' exact linked numeric permit IDs in at most one request per dataset. Construction requires `permit_class_mapped='Commercial'`; mailing addresses, owner fields and free-form descriptions are not selected. Names and phones retain `Permit applicant` / `Permit contractor` roles. The Sign associated organization is a separate `Associated organization (relationship unverified)` row, never assigned as the applicant's employer. Sign records cannot manufacture phones; no source here can manufacture an email.

Source record IDs, fixed canonical official URLs, UTC observation time, selected-field SHA-256 and PUBLIC_DOMAIN provenance accompany every returned contact. Contact evidence is separate from opportunity demand evidence, counts and scores. Projection requires the same source key/record ID already linked to that opportunity; arbitrary contact evidence cannot attach another permit. Known suppression survives refresh and is excluded from export.

## Safety, cost and alternatives

Same-origin JSON endpoint, streamed 64KB body bound, 20 opportunities / 8 evidence items each / 40 unique source records, fixed endpoint/field allowlists, numeric IDs, 10-second deadline, redirect rejection and a bounded salted per-source request budget. No private tenant reads, authentication impersonation, source/person payload logs, persistent contact store, outbound communication or paid requests. Source failures stay distinct from no published contact. Results live only in the current browser state. Source publication grants read provenance, not consent to send outreach.

NPPES remains an additional optional healthcare office lookup. Apollo stays abandoned. OSM contact data, commercial directories, website extraction and search providers are not silently added under the map-tile approval. Bulk PDF/portal extraction remains unimplemented and may not bypass login or access controls.

## Limits and next target

Permit contacts may be filing agents, architects, general contractors or competing sign companies. They must not be labeled as the merchant owner, verified buyer or sign-purchasing decision-maker. PUBLIC phone coverage is different from target/contact quality.

OUR DESIGN next verification: establish the actual merchant/brand and exact site/unit, find an official website using matching identity/address, inspect first-party team/contact/development information, distinguish independent owner/operator, franchise operator and corporate development/procurement roles, and preserve the public evidence for each claim. A generic office line is a route to ask who handles signage, not a direct decision-maker phone. A title alone does not prove responsibility for the specific purchase; vendor availability remains unknown until supported. The user's selected merchant has not been provided or accessed, so no particular website/person is claimed verified.

Real read-only service and browser evidence confirms phone retrieval/display/CSV, not purchasing authority: current construction sample 20 opportunities / 42 contacts with phones; default page mostly Sign records, with only 2 phones in its snapshot. No names, phones, addresses or raw responses were saved in the evidence logs. Remaining durable suppression/storage, real member identity checks and buyer validation remain stage gates.
