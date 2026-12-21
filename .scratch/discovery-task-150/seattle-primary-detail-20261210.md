# Seattle original detail/Contacts/attachments — 2026-12-10

OUR DESIGN / IN_PROGRESS. Independent task150 package; parent owns shared state, ledger, archive/DB and commits. Exclusive evidence prefix and private directory follow parent allocation. Existing source input is read-only. Three Seattle exact published links were recovered from the prior byte-hash-verified official exact-record API response; record IDs and addresses match the existing archived targets and target units are absent. No fabricated detail, capID or attachment URL.

Core path: verified saved exact link → current robots/permission → official detail → visible Contacts and public attachments → field/role/hash/UTC evidence. Access controls, login/captcha, robots denial or HTTP401/403/429 stop the affected path. Max8 ordinary read-only GETs including robots and exact redirect hops; no retries, cookies, login, POST, proxy rotation or SignFlow requests. New origin requires its own robots gate. Transport failure stays UNAVAILABLE and unattempted descendant paths stay NOT_RUN. Values stay mode0600 beneath mode0700 private storage; reports contain only counts/states. Original contacts do not receive confidence; buyer/reachability/supplier remain UNKNOWN.

Preflight: parent handles other cities in parallel with separate files; Seattle source requests are sequential because their origin/budget are shared. No shared/cloud/auth/tenant side effects, watermark or source activation. Optional pure parser is limited to assigned Seattle source/test files only if a readable current official contract is observed. Actual outputs and verification will be appended after execution.

## Actual access result

OBSERVED / IN_REVIEW: exactly **1** ordinary GET attempt / **1** HTTP response, against `https://services.seattle.gov/robots.txt`. It returned **302** with published Location `https://services.seattle.gov/Portal`, content type `text/html; charset=UTF-8`, **158 bytes**. The captured response hash is `sha256:330aeefc9368ffc7dfe16cc9d88a0e5e4bfd6bf642b8bd2ca400950b2076710b`. This is a portal redirect, not a robots policy. Access rules are **UNAVAILABLE**; this is neither robots prohibition nor an accessible empty source.

The existing public-read transport contract requires a readable robots policy or genuine 404 absence before automated record reads. No applicable rule was established for these original paths, so this origin stopped. The HTML portal redirect was not treated as successful robots content. No 401/403/429, actual login screen or CAPTCHA was observed; those screens remain unexamined. Zero retries, alternate portal/guessed URL, proxy rotation, browser/authentication, cloud or SignFlow requests occurred. Dataset read permission does not automatically extend to this separate original-portal path.

| Original paths | Actual attempts / result | Preserved state |
| --- | --- | --- |
| Three exact official detail links | 0 | All 3 NOT_RUN; origin access rules unavailable |
| Three records' Contacts | 0 | All 3 NOT_RUN; no absence claim |
| Visible public attachments | 0 | All 3 NOT_RUN; no enumeration occurred |
| Original subject/contact extraction | 0 | NOT_RUN; zero extracted is not NOT_FOUND |
| Additional reverse/related permit facts | 0 | NOT_RUN; no new negative permit inference |

No current original contact fields/roles/selectors or attachment list were observed. No speculative Seattle parser or fixtures were added. Contacts receive no confidence score; buyer authority/reachability/supplier selection remain UNKNOWN. The prior empty contractor API field is still not a completed no-contact result for original detail/Contacts/attachments.

## Reusable execution and evidence

`seattle-primary-detail-20261210.read.py` consumes verified private exact-link jobs and performs bounded current permission-gated traversal. URLs derive only from saved official source links, actual response Location and visible links; ordinary GET uses no cookies/login/JS/POST. Robots and redirect hops count within the 8-request budget; attempts and byte-hash captures persist privately. This completed run refuses accidental replay into its existing directory. A later observation requires a new explicitly allocated run, rather than silently retrying this unavailable permission path.

Parent input: `private/discovery-contact-review-20261205/task150-seattle-primary-detail-20261210/results.private.json`. Exact target/record/address/link provenance is in jobs.private.json; attempts in requests.private.json; the raw response filename is its SHA256. Files are mode0600 under mode0700 private storage. Public JSON contains only states/counts and non-PII robots provenance. Prior input/captures were not modified.

## Validation and next gate

Network runner: `PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/seattle-primary-detail-20261210.read.py` → exit **0**, recording unavailable access rules and all descendant NOT_RUN. Exit0 does not mean original detail reads succeeded.

Offline verifier: `PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/seattle-primary-detail-20261210.verify.py` → exit **0**. It checks syntax, raw hash/byte length/UTC, three exact saved record/link/address bindings, private permissions, 1/8 budget and descendant NOT_RUN states. Evidence is in .verification.json. An earlier inline verification command had a Python keyword-argument syntax error before execution; it made no writes/reads and was replaced by this repeatable file.

Owner: parent. Unfinished gate: a later independently permitted official original-detail access observation. Do not count NOT_RUN as exhausted discovery, infer missing contacts, activate external fallback from this result, or invent a permitted URL. No new reverse sign-permit or supplier-selection fact was established. No shared source/test, DB/SQL/Auth/tenant/suppression/source state, ledger or Git changes occurred in this package.
