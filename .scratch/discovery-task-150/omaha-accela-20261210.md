# Omaha: real public search, detail403 stop

OBSERVED / task150 IN_REVIEW. No cloud write, source permission upgrade, activation, shared whitelist change or Git operation. [Safe result](./omaha-accela-20261210.result.json), [candidate recipe](./omaha-accela-20261210.recipe-candidate.json), [exact approved search contract](./omaha-accela-20261210.search-contract.json).

**Actual result:** source62/v1 `us-ne-omaha-accela` has a normal anonymous Permits search. The old hash55b965 entry body was never saved by the original probe (`persist=False`), so it could not establish a challenge. Current robots404, Welcome200 and observed public Search URL200 have no visible captcha or required login. Generic login navigation is not an access denial.

The actual Search button uses the page's normal ASP.NET POST action. Root explicitly authorized one read-only public search; tool review accepted that exact action. A fresh anonymous form was fetched and its normal state/cookie carried only in memory for the POST. Criteria were the observed commercial **Remodel of Existing Spaces** option and 11/11/2026–12/10/2026. No account/application/inspection/collection operation was submitted.

The response returned **45 matches; only the first 10 were read**. One Pending record, `BLD-26-13520`, mentions retail/storefront scope. Its exact returned detail URL was followed with ordinary GET and returned **403**. The origin was stopped immediately; no cookie/method/parameter retry, alternate endpoint, Contacts or attachment read occurred. **5 GET + 1 authorized search POST = 6/8 requests.** The remaining two were unused.

The result date column is labelled only **Date**. Application/filing semantics were not verified because detail access failed. Therefore the retail row remains an unqualified research candidate; qualified recent storefront leads are **0**, not a claim of zero opportunities in Omaha. Contact roles are NOT_OBSERVED; Contacts and attachments are NOT_RUN due to detail403. Procurement, reachability and supplier status remain UNKNOWN.

## Reusable code

- [`accela_public_fields.py`](../../scripts/contacts/accela_public_fields.py): reads observed public navigation, form action, labels, type options and Search event target. It ignores generic script captcha tokens, detects visible challenges/explicit login requirements and rejects cross-origin form actions or invented types. Output never contains opaque state values.
- [`accela_public_search.py`](../../scripts/contacts/accela_public_search.py): independent connector accepting an existing DB source/configuration plus injected anonymous transport/capture. It performs normal robots/entry/form/search requests, never guesses APIs, never retries a failed method and stops on known origin denials. Only an explicitly authorized read-only POST may run. It tracks partial results, preserves generic Date semantics and optionally follows only an actually returned record link. No current shared scanner was changed.

The real search used the fields parser. The shared connector has **not** been live-rerun after the observed403; its orchestration was verified through synthetic transport/capture tests. The recipe candidate remains OUR DESIGN and cannot be treated as a persisted fixed-source integration. Its prior-access evidence forbids automatic replay until the detail restriction is resolved through an allowed process.

## Capture and verification

Cookies and new live-form opaque state were not persisted. Search/detail snapshots are redacted and are **not original-byte proof**. The safe report uses separate `originalResponseHash` and `redactedHash`: the former fingerprints the original response observed in memory, the latter verifies stored redacted bytes. `rawProofReady=false`; no primary-contact archive proof is manufactured from the redacted snapshot. The private search records contain only the observed result rows, not hidden form state.

OBSERVED: **16/16** Accela tests and full contacts suite **312/312**, exit0. [Accela log](./omaha-accela-20261210.all-accela-green.txt), [full log](./omaha-accela-20261210.full-green.txt). Tests cover actual Search POST fields, generic login/script-token false positives, visible captcha, exact observed URLs/types, source version binding, partial pages, memory-only state/redacted receipt, and terminal detail403 without follow-up requests.

Owner root: review the independent connector/recipe for future authorized source-version integration; preserve current source62 permission and detail403 evidence. Actual application-date semantics, complete pagination, original role/contact fields and attachment evidence remain unverified. This package does not claim that Omaha fixed ingestion is complete.
