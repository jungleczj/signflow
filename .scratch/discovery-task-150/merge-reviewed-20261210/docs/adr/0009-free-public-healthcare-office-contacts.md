# ADR-0009 — Read-only public healthcare office contact lookup

Status: limited first-stage implementation; real-source and Product Owner gates remain open.

## Decision and scope

On 2026-12-03 the Product Owner chose free public business contacts with explicit missing values. Existing Austin permit/registration adapters intentionally do not project contact people, email or phone; they remain unchanged. Introduce one separate, on-demand, read-only CMS NPPES organization-office lookup, with no paid account, package dependency, mailbox or persistence. This is healthcare coverage only, not general US business-email discovery.

The official [CMS dissemination guidance](https://www.cms.gov/medicare/regulations-guidance/administrative-simplification/data-dissemination) confirms public free NPI data; the [NPI Registry API](https://npiregistry.cms.hhs.gov/api-page) documents API 2.1. Only NPI-2 active organizations and their LOCATION business practice address/telephone are consumed. Natural-person NPIs, authorized officials, mailing contacts and clinical endpoints are not projected. Data facts from this public government directory are recorded with PUBLIC_DOMAIN provenance for read/export; this is never marketing consent. Do not label an office line as a store owner, verified decision-maker or WhatsApp account.

Require exact normalized organization legal/other name and complete street/unit/city/state/ZIP5 match to the selected opportunity. Generic project labels and incomplete addresses cannot be queried. Missing/ambiguous/mismatched results remain missing. No guessed email or fuzzy automatic match. This source corroborates contact identity only and never adds opportunity intent/evidence counts or score.

## Security, cost and alternatives

One fixed HTTPS government endpoint, encoded parameters, redirect rejection, eight-second timeout, one request and limit twenty. The same-origin route caps streamed bodies at 8KB and applies a bounded in-memory request budget; it never reads tenant tables or impersonates a user. Organization/opportunity IDs bind the returned in-browser projection only, not an authorized database mutation. Neither request nor response PII is logged. Only selected organization fields are hashed/projected; the raw response is not retained. Results are transient and can be looked up again; this does not implement a durable contact store.

Existing source/tenant read authorization is unchanged. New contact evidence is independent from purchase-intent evidence, preserving score and source-count semantics. Selection/export rejects known suppression. Actor contact authorization, durable suppression, persistence and broader data-provider evaluation remain required before real outreach.

TABC public roster is a candidate with documented business phone fields, but its current catalog license is unspecified and its API field mapping unverified, so it stays disabled. Apollo/Places and other paid providers are not enabled. Wider free-source and email coverage remains a data-delivery gap. No nationwide opportunity coverage or outreach capability is implied by NPPES's national directory.
