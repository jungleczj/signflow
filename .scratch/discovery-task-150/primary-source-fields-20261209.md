# Official primary-source contact fields — 2026-12-09

OBSERVED / IN_REVIEW. Read-only audit within the existing task-150 continuation, not a new stage or parallel ledger. Parent owns all primary parser/runner/shared code, DB/archive, verification and task commit. This package writes only this evidence prefix and `private/discovery-contact-review-20261205/task150-primary-source-fields-20261209/`. No network, database/Auth/tenant read/write, source retry, code or ledger edit occurred.

## Updated extraction contract

The current AGENTS rule at line61 requires original application/details/Contacts/public-attachment facts to be archived directly, without a confidence score or a second external-source prerequisite. The actual record/site/suite relationship, original field or attachment page, URL, UTC, byte hash and permission remain mandatory. Original roles are preserved; applicants/filing representatives/property owners/contractors are not promoted to current tenants or procurement decision makers. Reachability, buyer authority and supplier selection stay UNKNOWN. The external fallback retains its separate existing verification rules and starts only after a genuine original-source missing-field result.

This audit finds **field availability**, not actual named people or complete Contacts/attachment coverage. Existing NYC, Seattle and Chicago saved read recipes omitted contact columns, so their old snapshots do not establish that the source records have no contact. No current wide query or previously denied path was repeated.

## Fixed source mappings

Machine-readable exact names, field groups, prioritized selections, role policies, relation fields, endpoint and metadata/raw evidence are in `primary-source-fields-20261209.json`. All **61 proposed field references** exist in **7** byte-verified official metadata snapshots. Metadata cached/top-value contents were deliberately ignored; they are not evidence of any target permit's people.

| Primary application source | Direct official fields | Phone / email columns | Role and next action |
| --- | --- | --- | --- |
| NYC DOB NOW `w9ak-ipjd` | Applicant first/middle/last, professional title/license/business; filing representative first/middle/last/business; owner first/last/business/type | No dedicated phone/email columns in this saved schema | Exact `job_filing_number` target read of those fields is NOT_RUN. Store APPLICANT, FILING_REPRESENTATIVE, PROPERTY_OWNER separately with the source roles. |
| Seattle Building Permits `76t5-zqzr` | `contractorcompanyname`; `link` provides exact original permit detail | No dedicated phone/email columns in this saved schema | Direct company observation is CONTRACTOR, not personal buyer. Read field on exact `permitnum`, then follow original `link.url` for full details/Contacts/attachments. Those reads are NOT_RUN here. |
| Chicago Building Permits `ydr8-5enu` | `contact_1_type/name` through `contact_15_type/name`, plus paired city/state/zipcode | No dedicated phone/email columns in this saved schema | Pair each name only with its same-index source type. Preserve the raw type; only map to property owner/contractor/applicant if explicit. Unfamiliar/missing type remains source-recorded permit contact. Exact target field read is NOT_RUN. |
| LA submitted applications `gwh9-jnip` | No dedicated person/company contact columns; `business_unit` is not a contact name or channel | No dedicated phone/email columns | This is a schema-level gap only. Original application detail/Contacts/public attachments are NOT_RUN and still require discovery; cannot conclude “LA original has no contacts.” |

NYC exact mappings:

- APPLICANT: `applicant_first_name`, `applicants_middle_initial`, `applicant_last_name`, `applicant_business_name`, `applicant_professional_title`, `applicant_license`.
- FILING_REPRESENTATIVE: `filing_representative_first_name`, `filing_representative_middle_initial`, `filing_representative_last_name`, `filing_representative_business_name`.
- PROPERTY_OWNER: `owner_first_name`, `owner_last_name`, `owner_s_business_name`, `owner_type`.
- Site relation uses `house_no`, `street_name`, `borough`, `bin`, `block`, `lot`, with `work_on_floor` and `apt_condo_no_s`. In this schema `city/state/zip` are **applicant address** fields; do not overwrite the project address with them. The site postal field is `postcode`.

Secondary official schemas were checked only to prevent conflation:

- NYC legacy BIS `ic3t-wcy2` uses different `applicant_s_*` / `owner_s_*` names and composite `job__ + doc__` identity. It is not the DOB NOW application and cannot be joined merely by a person or building name.
- NYC Sign `nyis-y4yr` has `owner_s__phone__` plus applicant/owner names. That telephone belongs to the original **sign record's property-owner role**. It cannot be copied to a renovation applicant/current tenant merely because BIN/address matches; exact source record/site/suite relation must first be recorded. Its target values were NOT_RUN here, and no phone was output.
- LA issued companion `pi9x-tg5x` likewise has only `business_unit`, no dedicated contact/link fields. It does not solve the original submitted-file gap, and its issue date cannot replace the original application day.

## Original detail / Contacts / attachment entry evidence

| City | Observed official path | What was actually established | Unrun boundary |
| --- | --- | --- | --- |
| Seattle | Original saved API row's `link.url` → `https://services.seattle.gov/portal/customize/LinkToRecord.aspx?altId={permitnum}` | All three previously archived Seattle application IDs have that exact published record link in the saved 67-row response. Their URLs, array indices, original response URL, UTC/hash are preserved in JSON. The metadata explicitly says this field links to full details/current permit status. | Exact detail response, Contacts section and public attachments NOT_RUN; no guessed Accela capID, session or attachment URL |
| NYC | Saved official DOB dataset-directory page publishes `http://www.nyc.gov/dobnow` | General public entry is observed in saved official HTML; DOB NOW metadata has no exact-filing URL field. Directory hash `cf99ef73866ff9b5aa7b88ebb0b3c18902bc1034af0aa8fce8179950d9f67714`. | Actual application detail/Contacts/attachment paths NOT_RUN; do not synthesize a private/authenticated portal URL |
| Chicago | Metadata description publishes `http://www.chicago.gov/permit` | General official entry only. No exact-record URL/attachment field is supplied by this dataset. Original HTTP URL is preserved; redirects/current HTTPS behavior were not tested. | Exact permit detail/Contacts/public attachments NOT_RUN |
| LA | `gwh9-jnip` API record identity exists, but no original-detail URL field is present | Schema-level identification only. The saved metadata supplies no exact LADBS original or attachment path. | Source directory/detail/Contacts/public attachments NOT_RUN; do not invent a LADBS document endpoint or claim none exists |

The cited metadata fields establish available columns, not that all values are populated. NYC exact B01493325 snapshot and the 57-row cohort contain **none of the mapped contact fields** because the old query selected only construction facts. The Seattle prior selected response includes `link` but omits `contractorcompanyname`. JSON records these as **selection gaps**, not zero-contact findings.

Historical count scope: the four-city source review relates to NYC2 + Seattle3 + Chicago1 + LA17 = **23** historical archived candidates within the prior shared **28**-lead reference. The other five were outside this four-city request. This package did not query current DB totals or claim it inspected 28 original applications/Contacts sections. Root's current backfill must enumerate actual archive records and attach exact per-record attempt statuses; dataset registration is not execution.

## Recommended runner order and truthful outcomes

1. Read the target's existing source/record/version and same original site/unit context, using an exact record-ID predicate and only prioritized official fields. Do not run a new 30-day broad cohort to fetch old records' contact facts. Hash/UTC/field paths come from the actual exact-record response, not metadata caches.
2. Directly archive each nonempty original name/company/channel and original role, including name-only roles if that is all the original provides. No confidence score, independent-source count, or single-winner gate belongs on this original extraction path. Missing phone/email stays missing; buyer/reachability remain UNKNOWN.
3. If channels/roles remain missing, follow an **actually published** source record detail link, inspect its Contacts section and enumerated public attachments, preserving field paths/page numbers. No invented detail/attachment URL, login/robots/403 workaround or provenance gap. A table with no phone column is not the completed attachment check.
4. Use separate statuses for original-fields read, detail read, Contacts check and attachment check. `NOT_RUN` remains unexecuted, `UNAVAILABLE` transport/HTTP failure, `NOT_ALLOWED` an observed access prohibition. A genuine successfully parsed original response with a checked empty field group may be NOT_FOUND **for that precise group**, while unrun attachment paths remain NOT_RUN.
5. Only then use the fixed external identity/website/social fallback for missing data. Preserve that fallback's separate uncertainty and provenance. Do not infer a WhatsApp account from a phone or turn a property-owner/contractor contact into procurement authority.

## Verification and limits

Command: `PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/primary-source-fields-20261209.py` → exit **0**. Seven saved metadata hashes validated against their original manifests; every fixed mapping reference exists in the saved schema; three exact Seattle detail links extracted from actual source rows; old selected-field omissions independently confirmed. Subsequent offline recheck verified audit-private raw copies byte-equal to original files and added exact Seattle capture UTC/URL. The source/schema evidence index and raw copies are mode0600 beneath the exclusive private directory (mode0700). No original source snapshot or manifest was modified.

No actual person, phone or email value was extracted or emitted. No current field query/detail/attachment request was run, so no new original contacts were counted or archived here. The two-request conditional NYC allowance was unused because the metadata already existed. No repeat of 403/wide-query failures, no shared implementation/SQL/DB/ledger/staging/commit change, no contact confidence gate alteration occurred in this audit.

Owner of next action: root primary-source runner. Acceptance requires an actual per-target source response, direct role-preserving archive write and readback, and precise unresolved field/detail/attachment statuses. Metadata availability and this mapping report alone do not satisfy that backfill goal.
