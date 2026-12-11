# DC official fixed source — 2026-12-11

OBSERVED / #150 isolated source research. **The current official 2026 permit dataset is identified and its catalog/license metadata is captured, but no usable early-application path is established.** Its complete official web schema has43 fields, with Issue Date and system dates; no received/filing/application date is exposed. Recent application, storefront and original contact counts remain `null` / `NOT_RUN`, not zero. No shared code, cloud/DB, Auth, Git, UI, activation, contact publication, outreach or paid operation occurred.

## Existing DC contract and prior outcomes

The saved DB registry has **STATE region102 `US:DC`**, with source114/v1 `DC-DOB-SCOUT` and source115/v1 `DC-DOB-APPLICATION-DIRECTORY`; no separate DC city region exists. Prior source-matrix evidence recorded both entry pages HTTP200 with no records read. The existing contract already warned that2026 GIS layer18 exposes Issue Date/system dates, and that maps2 robots had been unavailable. No prior maps2/opendata HTTP403/429 was found. Existing denied ArcGIS and custom-portal origins were not retried.

This package owns only its `dc-fixed-source-20261211` files/private capture directory. Root owns the unique task ledger, shared connector integration and any later DB review. It is evidence, not a task ledger. Vuely/UI comparison and five-viewport gates do not apply because no visible product UI changed.

## Exact official dataset and observed schema

The [official federal catalog](https://catalog.data.gov/dataset/building-permits-in-2026) identifies DC Department of Buildings as publisher, public access, declared [CC BY4.0](https://creativecommons.org/licenses/by/4.0), item `7296e6392349498bb6ba6ba3db836644`, sublayer18, canonical FeatureServer and Hub exports. Its linked raw harvest JSON was captured by normal HTTPS. The metadata modified timestamp2026-12-08 describes the dataset metadata; it does **not** establish a recent application date or record freshness.

The [official layer metadata](https://maps2.dcgis.dc.gov/dcgis/rest/services/FEEDS/DCRA/MapServer/18) was read through the web-document tool, not a normal raw schema capture. The full43-field list is preserved in the safe JSON with this exact distinction:

- `ISSUE_DATE` is the only named business-event date; `LASTMODIFIEDDATE`, `CREATED_DATE` and `LAST_EDITED_DATE` are system dates and are rejected as application freshness.
- `PERMIT_ID`, `FULL_ADDRESS`, `DESC_OF_WORK`, permit type/subtype/category and application-status fields could support a permit supplement. There is no dedicated unit field; exact suite scope remains unverified.
- `PERMIT_APPLICANT` and `OWNER_NAME` are literal original-role field candidates, not known current buyers. No dedicated phone/email column appears. Whether freeform applicant text contains contact values is **NOT_RUN**, not absent.
- Metadata declares no layer attachments and advertises pagination/statistics. External detail documents and public attachments are NOT_RUN. Metadata capabilities do not prove complete actual records.

The proposed classification is a permit issue/role supplement. The phrase “applied for and approved” in the catalog description is not proof that pending applications, a filing date or a complete recent application cohort are present.

## Normal HTTPS evidence and stops

Every actual request used `require_escalated`, the normal existing HTTPS proxy and verified TLS. No cookies, credentials, redirected requests or alternate host were used to access a denied origin. The federal catalog is an independently published metadata distribution of the same DOB dataset; it is not independent corroboration of a permit applicant or merchant.

| Seq | Request | Current result |
| --- | --- | --- |
| 1 | `https://maps2.dcgis.dc.gov/robots.txt` | URLError whose underlying exception is **SSLEOFError**;0 bytes/no HTTP status;5.324s. The captured generic label was UNCLASSIFIED, while the exception type supports the explicit derived label TLS_EOF. Origin stopped; no schema/query/records request followed. This is not a robots denial or a website-down conclusion. |
| 2 | `https://opendata.dc.gov/robots.txt` | HTTP200/192 bytes. Dataset path allowed, **Crawl-delay60**. The planned Hub dataset read failed the local time-budget guard before HTTP and remains NOT_RUN. No export or API request occurred. |
| 3 | `https://catalog.data.gov/robots.txt` | HTTP200/157 bytes; Crawl-Delay10. |
| 4 | Federal dataset catalog | HTTP200/158,192 original bytes after10-second delay. Hidden form values were removed before private persistence; original response hash and stored redacted hash remain distinct. It is not a full raw byte archive. |
| 5 | Exact “View Raw Data” harvest link | HTTP200/3,332 bytes after another10-second delay. Original and stored bytes match; this is the complete metadata proof. |

Harvest raw hash: `sha256:b5c17208838436c4d49a4169b183dc50fc354e149b70197f27b54d1b64a14cac`. Exact UTCs, bytes, URLs, hashes and exception types are in the [safe JSON](./dc-fixed-source-20261211.json). Private files reside only under `private/discovery-contact-review-20261205/dc-fixed-source-20261211/` with directory0700/files0600. No Set-Cookie header or hidden state is stored. The raw harvest's agency support contact is metadata, not an applicant contact, and is excluded from public artifacts.

## Candidate and remaining gates

[Source proposal](./dc-fixed-source-20261211.source-proposal.json) suggests a new version1 catalog candidate `us-dc-dob-building-permits-2026`, **DISCOVERED/REVIEW_REQUIRED**, DIRECTORY only, no scan/primary-contact recipe, no verified field mappings, no auto-refresh/execution/activation. The complete normal schema/terms/record gate is **not met**. Root may consider only a truthful inactive catalog record; this package performed no DB write and does not recommend a new early-discovery route.

Owner root / Discovery data owner. Impact: DC cannot enter the executable recent storefront queue using this source. Next verification needs a normal allowed original-source schema/data path, actual application-date evidence, complete bounded records, storefront scope and exact address/unit. Then inspect original applicant/owner role values, contact tabs/details and public attachments with precise source provenance. The60-second Hub delay must be honored in a future budget; eRecords/account restrictions cannot be bypassed. Current purchase authority, phone reachability and supplier choice remain UNKNOWN; WhatsApp/LinkedIn/external supplementation remain NOT_RUN.

## Budget and verification

Used5/12 ordinary HTTP attempts,13.2781 seconds of measured HTTP plus20 seconds of required crawl delays =33.2781/60 seconds. The blocked Hub attempt emitted no HTTP. Four web search queries across two calls and two official document opens provided navigation/schema context. No record or contact value was read. Unused budget was not spent retrying TLS failures or substituting issue dates.

The [capture helper](./dc-fixed-source-20261211.read.py) enforces allowed canonical hosts, robots first, strict TLS, bounds, stop gates, no redirects and safe exception classification. The [offline verifier](./dc-fixed-source-20261211.verify.py) checks exact registry/metadata identity, hashes/modes, redaction distinction, robots/delay gates, schema-date rejection and unknown counts. Actual command/results are appended after verification. This package does not complete task150.

OBSERVED final verification: `PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/dc-fixed-source-20261211.verify.py` → **exit0/PASS**. It checked5 request outcomes,4 persisted response hashes/modes, exact DC registry identity,33.2781 seconds including required delays, schema/permission gates and0 record reads/side effects. Capture command exits0 mean an outcome was preserved; the Hub pre-HTTP attempt exited1/TIME_BUDGET. Neither result is an early-application acceptance claim.
