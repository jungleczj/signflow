# Additional-city fixed-source check — 2026-12-11

OBSERVED / #150 isolated evidence package. **No additional usable recent-application city was established.** Ordinary HTTPS stopped at the robots gate for all three attempted independent registered sources. Application counts, storefront candidates, original role/contact counts and attachment counts remain `null` / `NOT_RUN`, not zero. No shared code, cloud/DB, Auth, Git, UI, source activation, publication or outreach operation occurred. Root owns the existing task ledger and integration; this is evidence, not a second ledger.

## Selection and exact prior checks

The saved DB registry is `.scratch/discovery-task-150/source-config-20261211.json`; all IDs/versions below were checked against it. Existing executable NOLA/NYC/LA/Austin/Fargo work was excluded. Atlanta services5 robots403, Nashville paused403, Seattle restricted portal, Omaha detail403, Kansas stale, Denver services1 robots403, Boise's detected technical control and repeatedly failed Portland/Albuquerque paths were not retried or accessed through another host. Philadelphia issued-only schema was not treated as application discovery.

1. **Wichita/Sedgwick source38/v1**, `us-ks-wichita-mabcd-permits`: previous entry probe was URLError, no HTTP denial. Prior official form evidence exposed Received, Issued, Description and permit-holder fields, so this short public reporting route was attempted first. Current [official reporting page](https://ssc.sedgwickcounty.org/MabcdReporting/Permit) was located by web search, which separately found the [official public original-application lookup](https://mabcdportal.sedgwickcounty.org/Views/CDR/CDRLookUpMain.aspx). The latter remains **WEB_INDEX_OBSERVED_ONLY**, without current robots, record or contact capture; it is not a verified new source or independent second publisher.
2. **Sioux Falls source289/v2**, `SD-SIOUXFALLS-CSS`: previous portal probe was URLError; no denial was recorded. The freshly read [official city guide](https://www.siouxfalls.gov/business-permits/permits-licenses-inspections/inspections/building-inspections) documents unregistered access to Commercial Building plans, Signs permits and up to 1,000 exported CSV search rows. It does not establish current application dates, pagination completeness or anonymous original contact/attachment access.
3. **Phoenix source6/v1**, `us-az-phoenix-plan-review-search`: previous robots status was no robots file and entry HTTP200 with no detected gate. Prior repository evidence already states new commercial work moved to SHAPE PHX on 2026-04-27; the old PDD route cannot prove complete current commercial coverage. This package attempted only its registered origin's robots once after the two independent transport stops.

## Current observed requests

All three commands actually used `sandbox_permissions=require_escalated`, the normal existing HTTPS proxy, verified TLS and no redirects. No credentials, cookies or alternate-host workarounds were used. Successful unrelated root requests do not turn these failures into a global network outage.

| Seq | Canonical request | Result | Gate and next request |
| --- | --- | --- | --- |
| 1 | `https://ssc.sedgwickcounty.org/robots.txt` | URLError, 0 bytes, no HTTP status; 6.3495s | Origin stopped. Reporting entry, application query and public detail lookup NOT_RUN. |
| 2 | `https://css.siouxfalls.gov/robots.txt` | URLError, 0 bytes, no HTTP status; 5.4759s | Origin stopped. CSS shell, search/API, details and attachments NOT_RUN. |
| 3 | `https://apps-secure.phoenix.gov/robots.txt` | HTTP200, 2,145-byte HTML maintenance page; 1.7842s | It is not a robots policy. Origin stopped; PDD/SHAPE records NOT_RUN. |

For sequences1–2 the initial helper retained the outer `URLError` but did **not** record its underlying reason. The cause is therefore explicitly `CAUSE_NOT_RECORDED`; DNS/TLS/proxy attribution cannot be recovered from this evidence. Do not describe either website as down or inaccessible by policy. The helper now classifies nested exception types/reasons for future authorized runs; it was not rerun to manufacture missing diagnostics.

Phoenix's preserved page title is “City of Phoenix - Maintenance”. The page says the requested service is undergoing maintenance. The observed robots body hash and stored byte hash are both `sha256:fdc29b76085cca66cdf7c5ad3f0de74b54c70375b9d5edf94f698d7233a4cf02`; no personal application or contact record was read.

## Record and contact gaps

For every attempted city: actual application-date semantics and latest recent date, stable original record ID, commercial storefront scope, exact address/unit, pending/issued distinction, complete cohort/pagination, original applicant/tenant/owner/contractor roles, phone/email fields, contact tabs and public attachments are all **NOT_RUN**, not absent. Same-site/suite sign application checks remain NOT_CHECKED. Purchasing authority, reachability and supplier choice remain UNKNOWN. WhatsApp/LinkedIn and external supplementation are NOT_RUN; no AI or paid fallback was used.

Owner root / Discovery data owner. Impact: these cities cannot yet enter the executable queue or satisfy recent storefront/original-contact acceptance. Next verification requires a normal readable robots/policy response on the canonical allowed origin and actual application rows with date/id/scope/address/unit, then original contact/detail/attachment binding. Phoenix additionally needs a current official SHAPE application publication contract. Source status/configuration was not changed, and no ready DB proposal is produced.

## Budget and artifact verification

Used **3/12 ordinary HTTP attempts**, cumulative measured HTTP time **13.6096s/60s**, plus two read-only web-document calls for source navigation/official guidance. Even counting those tool calls as network operations gives5, below12. Unused budget was not consumed on failed origins. The private manifest and Phoenix response reside only under `private/discovery-contact-review-20261205/next-city-fixed-20261211b/` (0700 directory, 0600 files). No Set-Cookie headers or hidden state are stored.

[Safe structured evidence](./next-city-fixed-20261211b.json), [standalone capture helper](./next-city-fixed-20261211b.read.py), [offline verifier](./next-city-fixed-20261211b.verify.py). Verification checks IDs/versions, all raw bytes/hashes, modes, budgets, robots-first ordering, zero record reads, honest unknown counts and no requests after stopped origins. Actual commands/results are appended below after the verifier runs. Vuely/UI comparison and five-viewport gates are not applicable to this read-only source package; no visible UI changed. This does not complete task150.

OBSERVED verification: `PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/next-city-fixed-20261211b.verify.py` → **exit0/PASS**. It verified3 exact registered versions,1 raw response,0700/0600 modes,3 ordinary attempts/13.6096 seconds,0 record reads and0 cloud writes. JSON parsing, both Python ASTs, whitespace and public email-pattern checks passed. The capture commands each exited0 because they successfully preserved a stopped outcome; their exit status does not mean the sources or city acceptance passed.
