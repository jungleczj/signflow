# Integrated Real Workflow Repair Design

## Goal

Turn the accepted SignFlow UI into one testable local product flow: the existing public landing-page final leads into real Opportunity discovery, Project creation uses real user-entered location data and a real Google map, and the Project workspace exposes working artifact-driven stage actions.

## Approved product decisions

- Reuse `prototypes/signflow-landing-page/index.html` without redesigning its visual treatment, copy, or animation.
- Serve the landing page as the application home on the same origin as the workspace. Every canonical product Logo returns to `/`.
- Remove all prefilled fake Project, contact, address, coordinate, note, Sign, and placement values from the real New Project route.
- A satellite Project map is useful only when it is backed by the entered Project address or persisted coordinates and visibly identifies Google Maps as the provider. An imported floor plan is uploaded only from the user-selected file into tenant-scoped private Storage, addressed by SHA-256 and retrieved through a short-lived authenticated route.
- The four visible Project stages remain `Details`, `Survey`, `Mockups`, and `Proposal`; `Handoff` remains conditional. Stage actions navigate to actionable stage views or call a real authenticated server command. Browser-local drafts must never be presented as saved Project artifacts. No dead buttons are allowed.
- Opportunity pages expose a bounded page of results, URL-persisted search/bucket/sort/page state, and CSV export of the current filtered result set. The UI must not render thousands of rows at once.
- Scoring remains deterministic and evidence-derived. Fixed defaults may not dominate the score. The UI exposes the policy version and component breakdown; changing the persisted cloud policy requires a forward migration and manual Product Owner execution.

## Architecture

### Landing integration

Keep `prototypes/signflow-landing-page/index.html` as the frozen Product Owner-approved fact source and publish a byte-identical deployable mirror under `apps/web/public/landing`. The first-party Next root route returns that artifact while only rebasing relative asset URLs and same-origin app links; it must not contain replacement landing markup. Landing CTAs use same-origin `/opportunities`. `ApplicationShell` always links its canonical Logo to `/`.

### Project maps

Introduce a shared Project Google-map model that builds an Embed API URL from either validated coordinates or a complete user-entered address. `NewProjectForm` starts empty and does not fabricate coordinates. `Find address` previews the actual address in Google Maps; the saved command uses coordinates only when a real geocoding result exists, otherwise it persists the manual address with nullable coordinates. The workspace renders the persisted address/coordinates through the same map component and overlays persisted Sign placement context separately.

### Artifact-driven stages

Replace generic stage placeholders with focused stage surfaces. The Phase 2 minimum command set persists a Survey reference/conditions event, selected concept reference, frozen total/published Proposal event, and conditional Handoff release. The UI derives its visible state only from persisted `project_stage_events`; a refresh must never rely on localStorage. These are deliberately thin cross-stage contracts, not substitutes for the full Survey, Mockup, Pricing, Proposal, Signature and Handoff capabilities scheduled for later phases. `RELEASE_HANDOFF` remains impossible until a real `agreement_executed` event exists.

Imported floor plans now keep the user-selected `File` through Project submission, upload before creation, persist only the returned SHA-256 in `project_maps`, and reopen through a short-lived signed URL. The UI never silently discards the file or treats a failed upload as success. Remote enablement still requires the reviewed map-asset migration, the private `project-maps` bucket, and `G2-CLOUD-04` evidence.

### Opportunity consumption and scoring

Stop recursively loading every cursor page during initial render. Fetch one backend page at a time and expose previous/next controls. Filtering and sorting stay URL-addressable; authenticated and public endpoints receive the same query contract where supported. CSV export serializes the currently loaded filtered records with provenance URLs.

The scoring repair removes unconditional fit/service-radius points and derives components only from observable facts. Recency uses age bands; intent uses source-specific evidence; corroboration uses distinct sources; reachability is awarded only when contact evidence exists; penalties remain deterministic. A distribution regression test requires materially more than the current 11 distinct totals on representative fixtures and prevents a single score from dominating the population.

## Safety and evidence

- No agent-executed cloud DDL/DML or Auth changes.
- Any schema/policy revision is declarative first and shipped as reviewable forward SQL for manual execution.
- No service-role key or secret reaches the browser.
- Tests cover real navigation, no fake New Project defaults, real map URL construction, page-size bounds, CSV content, score distribution, fixed sidebar/mobile navigation, and Logo-to-home behavior.
