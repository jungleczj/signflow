# Fort Worth municipal sign-code candidate, 2026-11-27

**Status:** Source-backed extraction candidate only. No database publication or project applicability decision. The project's zoning, tenant frontage and sign classification still need confirmation. This file is evidence for task 129, not a second task ledger.

## Official source facts

- The city's [sign permit page](https://www.fortworthtexas.gov/departments/development-services/permits/sign) states that the Zoning Section enforces sign rules, attached signs require building elevations and measurements, and multiple signs require separate permits.
- The current codification's [§ 6.408](https://codelibrary.amlegal.com/codes/ftworth/latest/ftworth_tx/0-0-0-38831) applies to attached on-premise signs in commercial and industrial districts E–K, with specified exceptions. Subsection (a) limits the aggregate area on a facade to 10% of its area, capped at 500 sq ft. For structures above 15 ft, the section instead gives 1.5 sq ft per linear foot of facade. Subsection (f) also caps a tenant's total attached on-premise signage at 1,340 sq ft.
- Under § 6.408(b), attached sign length is at most 75% of the building or commercial-space frontage, whichever is less. Under (d), projection is at most 3 ft. The section does not provide one general numeric wall-sign height. A roof sign under (e) has separate limits, including at most 4 ft above the roof or parapet.
- The city-linked [sign fee schedule](https://www.fortworthtexas.gov/files/assets/public/v/2/development-services/documents/applications/sign-fee-schedule.pdf) lists a $33 application fee plus display-area, height-above-grade and electrical-amperage components for new signs. Display area is $23.90 or $0.22 per sq ft per display surface, whichever is greater. The total cannot be calculated without actual dimensions, height and electrical load.

## Three card values proposed for review

| Field | Conditional value | Required condition |
| --- | --- | --- |
| Max area | `10% of facade; max 500 sq ft/facade` | Only attached on-premise signs in E–K districts, subject to § 6.408 exceptions and the >15 ft alternative rule; tenant-wide 1,340 sq ft aggregate cap. |
| Permit | `$33 application + area + height + electrical fees` | Each sign needs its own permit; exact amount needs dimensions, install height and amps. |
| Height limit | `By placement; roof signs max 4 ft above roof` | § 6.408 has no one numeric height for all wall signs; wall signs also have length and projection limits. |

**Verification boundary:** The official site and legal codification were readable through external source inspection, while the application worker's direct fetch reported 403. Do not archive these three values until the reviewed-source/provenance contract and the project's jurisdiction and zoning are verified. The codification itself warns that its online copy may lag official legislation.
