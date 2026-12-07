# ADR-0008 — Opportunity map raster tiles for the limited discovery pilot

Status: accepted for this authorized implementation/pilot UI; deployment/scale acceptance remains part of the discovery UI gate.

## Context and decision

The Product Owner specified the light geographic map with teal quality-sized circles and map/list selection. Existing Google Embed displays only one selected place. The standalone UI proved the desired interaction with direct OSM raster tiles; its fictional points and scratch modules must not enter production.

Use a small dependency-free React map over only source-provided valid coordinates, with standard OSM raster tiles for the viewport a human is viewing. It must retain visible attribution, the browser's caching defaults and `strict-origin-when-cross-origin` referrer policy. No prefetch, offline archive, tile proxy, cache bypass or background scans. Empty/unmapped data does not load tiles or fabricate positions. Tile failure retains the real list and states the basemap failure.

The [OSMF standard tile usage policy](https://operations.osmfoundation.org/policies/tiles/) was checked on 2026-12-03. This is a best-effort service without an SLA, not an assurance of production capacity. Before wider launch, evaluate operational load and a contracted OSM-derived provider or the existing Google platform. The implementation boundary must permit replacing the tile source without changing Opportunity contracts. Automated browser tests intercept tile requests with local fixtures; they must not pan/zoom against OSM servers.

## Alternatives, license, security and cost

- Google Embed: existing, but cannot provide this multi-point interaction.
- Google Maps JavaScript or a hosted OSM provider: mature alternatives; additional keys/billing/terms not approved by this request.
- A full mapping SDK: unnecessary package and maintenance cost for this pilot slice.

No npm dependency, paid API or offline map storage is introduced. Attribution links to OpenStreetMap copyright/licensing. Browser requests contain tile coordinates and the application origin, never contact details, evidence payloads or secrets. No geocoding is inferred or run: missing coordinates remain missing. Contact discovery, data licenses and source qualification are separate boundaries.
