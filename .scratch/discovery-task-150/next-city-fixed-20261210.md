# Bounded next-city source evidence — 2026-12-10

OBSERVED / task-150 continuation, not a second task ledger. This package produced no new qualified lead, no activated source, no cloud/database/Auth/tenant operation, no production browser access and no Git write. It did not change shared parsers or source arrays. The useful result is a verified stale Kansas City publication and a deterministic correction of the existing Denver sample; neither is presented as a completed early-application city integration.

## Kansas City: independent public source found, freshness failed

Boston's saved CKAN/robots/entry403/code1009 stop was reused; that path was not retried. The registered Kansas City Compass portal's earlier technical denial was also not retried. One public web search identified the City's independently published [Open Data KC Permits–CPD dataset](https://data.kcmo.org/Development/Permits-CPD-Dataset/ntw8-aacc). This is a separate official public distribution channel, attributed to the Department of City Planning, rather than a technical route around the Compass portal.

Fresh ordinary GET evidence:

- `data.kcmo.org/robots.txt`: 200, API/terms/resource paths allowed, crawl delay one second observed. Initial two local attempts returned zero bytes and no HTTP response inside the network sandbox; the authorized network execution then read the same canonical URL with TLS verification intact. The two failed attempts remain in the budget and raw log.
- [Terms](https://data.kcmo.org/terms): 200. Public use requires the City's derivative-use disclaimer and compliance with additional agency conditions. Data is provided without a timeliness/completeness warranty; no production use or display was introduced.
- `/api/views/ntw8-aacc.json`: 200; confirms `applieddate`, stable `permitnum`, original `contractorcompanyname` and related contractor fields, `description`, `proposeduse`, site/unit fields and original detail `link`. There are no dedicated phone/email columns in this export. This does not prove details or public attachments have no contacts.
- `/resource/ntw8-aacc.json?$select=max(applieddate)...`: 200, **681,036 historical records; latest AppliedDate 2025-05-09**. Metadata's claimed daily/nightly cadence conflicts with actual freshness. The metadata row update was also 2025-05-09. This source cannot supply the current 30-day window, so exact recent-record details and attachments were NOT_RUN after the freshness failure.

[Safe results and exact request URLs/hashes](./next-city-fixed-20261210.json), [proposed DISCOVERED catalog record](./next-city-fixed-20261210.source-proposal.json). The proposal includes a deterministic AppliedDate query recipe and evidence for future review; it explicitly recommends no activation. No fixed production source array or database catalog was modified.

## Denver: stop on robots403; correct the saved sample offline

The existing matrix identifies a verified ArcGIS commercial-permit export with DATE_RECEIVED, DATE_ISSUED, CLASS, original CONTRACTOR_NAME and explicit unit columns. The dataset description says it contains **issued, paid commercial permits**, not all pending applications. A new robots request to `services1.arcgis.com/robots.txt` returned **403**. This package stopped that origin before any query; no alternate host, API, token, proxy route or repeated failed site request was used after that response.

The existing 2026-12-06 raw response was independently hash-checked against its original recorded SHA256 `1483908087931eab663fb906f650912eed130da0dd6e95d0926460f0889d697c`. It contains 1,000 records and `exceededTransferLimit=true`; it is an incomplete, issued-date-ordered slice, not a citywide application cohort.

The corrected **30 calendar dates** are 2026-11-11 through 2026-12-10 inclusive (`throughExclusive=2026-12-11`). Using only DATE_RECEIVED yields:

- **31** recent source-received records, versus the old runner's 238 recent DATE_ISSUED records for its earlier window. A new issue date must not refresh an old application.
- **25** have CLASS `Alteration/Tenant Finish`; the remainder are four Special Event, one Foundation Only/Excavation and one Change of Contractor. None establishes a restaurant/retail/storefront tenant, so qualified storefront leads remain **0**.
- All 31 have a source-recorded contractor company name. These facts remain tied to CONTRACTOR_NAME with source role CONTRACTOR_COMPANY, no confidence score and UNKNOWN reachability/procurement/supplier status. There is no phone/email field in this export. BID_AUTHNAME is empty in this recent slice and is not promoted to an owner or buyer.

DATE_RECEIVED's exact complete-application semantics are unconfirmed because its metadata description is empty. The audit therefore labels it source received date and never publishes a qualified application date from that inference. Original detail/Contacts/attachments remain NOT_RUN, same-site/suite sign matching remains NOT_CHECKED, and missing scope is not replaced with a commercial-class assumption.

The earlier chat's 32 received / 26 Tenant Finish numbers used November 10 as the start and therefore covered 31 nominal dates. This report and JSON use the corrected 30-date window above. The raw source did not change.

## Repeatable parser and verification

The isolated [parser](./next-city-fixed-20261210.parser.py) accepts an ArcGIS payload and explicit date bounds. It never falls back to issue date, never turns Tenant Finish into a known storefront, retains original contractor facts without a score/buyer promotion, and preserves truncation. It has no network or database side effects.

Run the full independent artifact suite with:

```sh
python3 .scratch/discovery-task-150/next-city-fixed-20261210.test.py
```

OBSERVED: initial intended RED was four assertion failures, followed by GREEN **5/5**, exit 0. [RED](./next-city-fixed-20261210.red.txt), [GREEN](./next-city-fixed-20261210.green.txt). The private audit preserves source rows, original company facts and their source fields under `private/discovery-contact-review-20261205/task150-next-city-fixed-20261210/denver-existing-snapshot-audit.json`; no contact values were copied into public evidence or synthetic tests.

## Representative-city snapshot check

The safe JSON indexes all **50 registered representative city/county regions** from the existing saved registry, with their registered discovery routes, machine-endpoint presence, stage, permission, metadata outcome and prior record-read result. It distinguishes no route, no machine endpoint, issued-only/uncertain application stage, permission review and missing explicit application-date/storefront/detail contracts. This is an audit of the saved December 6 registry/matrix, **not a live cloud registry read**. Later task-150 city/source-specific work is neither overwritten nor described as absent from today's cloud state. That boundary matters because the saved registry lacks later source configurations.

## Budget and open result

Used **7 of 8 ordinary GET attempts**, including two sandbox zero-byte attempts; successful GETs were robots/terms/metadata/aggregate for Kansas, and the remaining HTTP response was Denver robots403. There was one web search; even counting it as an additional network operation gives eight. No further network request was made after the Denver stop.

Owner root: the new Kansas candidate can be reviewed for catalog registration as DISCOVERED/inactive with freshness failure preserved. Denver cannot become a reusable current application recipe until an allowed source supplies application-date semantics, a complete cohort, actual storefront scope and original detail/contact/attachment evidence. This package has **not** met the requested new-city recent storefront sample acceptance condition; it reports the observed stop and exact missing inputs instead of manufacturing coverage.
