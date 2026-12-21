# NYC fixed-source evidence — 2026-12-06

OBSERVED source fields; OUR DESIGN conservative qualification. This is evidence, not another task ledger.

| Application | Actual work | Sign review | Current operator/contact |
| --- | --- | --- |
| [B01493325-I1](https://data.cityofnewyork.us/resource/w9ak-ipjd.json?%24select=job_filing_number%2Cfiling_status%2Chouse_no%2Cstreet_name%2Cborough%2Cwork_on_floor%2Capt_condo_no_s%2Cfiling_date%2Cfirst_permit_date%2Capproved_date%2Csignoff_date%2Csign%2Cjob_type%2Cjob_description%2Cgeneral_construction_work_type_%2Clatitude%2Clongitude%2Cpostcode%2Cbin%2Cblock%2Clot&%24where=job_filing_number%3D%27B01493325-I1%27&%24limit=1) | New restaurant tenant interior renovation; 2026-12-03 | NO_MATCH_IN_SCOPE | UNKNOWN |
| [M01454872-I1](https://data.cityofnewyork.us/resource/w9ak-ipjd.json?%24select=job_filing_number%2Cfiling_status%2Chouse_no%2Cstreet_name%2Cborough%2Cwork_on_floor%2Capt_condo_no_s%2Cfiling_date%2Cfirst_permit_date%2Capproved_date%2Csignoff_date%2Csign%2Cjob_type%2Cjob_description%2Cgeneral_construction_work_type_%2Clatitude%2Clongitude%2Cpostcode%2Cbin%2Cblock%2Clot&%24where=filing_date+%3E%3D+%272026-11-07T00%3A00%3A00%27+AND+filing_date+%3C+%272026-12-07T00%3A00%3A00%27+AND+%28upper%28job_description%29+like+%27%25RESTAURANT%25%27+OR+upper%28job_description%29+like+%27%25RETAIL%25%27+OR+upper%28job_description%29+like+%27%25STOREFRONT%25%27+OR+upper%28job_description%29+like+%27%25COFFEE%25%27+OR+upper%28job_description%29+like+%27%25CAFE%25%27+OR+upper%28job_description%29+like+%27%25BAKERY%25%27+OR+upper%28job_description%29+like+%27%25SALON%25%27+OR+upper%28job_description%29+like+%27%25DELI%25%27%29+AND+general_construction_work_type_+%3D+%27YES%27+AND+job_filing_number+like+%27%25-I1%27+AND+job_type+in+%28%27Alteration%27%2C%27Alteration+CO%27%29+AND+first_permit_date+IS+NULL&%24order=filing_date+DESC%2Cjob_filing_number&%24limit=100) | Retail storefront replacement; 2026-11-10 | AMBIGUOUS | UNKNOWN |

The second link is the actual successful batch response. Its immutable snapshot includes the selected row index; the failed exact503 response was not relabeled as success.

NYC fixed paths: [DOB NOW applications](https://data.cityofnewyork.us/d/w9ak-ipjd), [Sign applications](https://data.cityofnewyork.us/d/nyis-y4yr), [legacy BIS applications](https://data.cityofnewyork.us/d/ic3t-wcy2), [DOHMH business identity](https://data.cityofnewyork.us/d/43nn-pn8j). The [official DOB directory](https://www.nyc.gov/site/buildings/dob/building-applications-permits.page) links the construction/sign datasets.

All-published-date BIN queries are building scope, not store/suite or supplier confirmation. Storefront replacement at200Vesey remains a candidate with AMBIGUOUS sign matches; it was not excluded. Five existing health-directory phones were not bound to this new tenant.

Public factual source reading is reviewed against [NYC Open Data terms](https://data.cityofnewyork.us/stories/s/Terms-of-Use/k9k7-3cje) and [official public policies](https://cityofnewyork.github.io/opendatatsm/publicpolicies.html). No public-domain claim, copied city UI or outreach permission is inferred.

Actual database readback:7leads/46immutable raws, hashes valid;3contact candidates unchanged,2published qualified contact records in actual member projection. Anonymous contacts0. No schema/Auth/tenant/Project/outbound writes.

Current browser proof: default7, NY state/city2, five viewports without horizontal overflow or console errors, source prefill and keyboard checks. Member DTO projection retains7opportunities/2contact records; this is not an authenticated browser submit or Project creation proof.

Artifacts: `nyc-v2-import-plan.json`, `nyc-v2-readback.json`, `nyc-entry-ui-result.json`, `nyc-member-projection-live.json`. The initial5vs7failure is preserved; no assertion was weakened.

Source breadth remains incomplete. LA3/Chicago11keyword samples were actually read but are not automatically qualified. Phoenix/Philadelphia new official-path findings are metadata/directory work, not record ingestion.
