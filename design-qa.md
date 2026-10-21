# SignFlow A-06 Logo Design QA

**Source visual truth**

- User-selected reference: `/Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/logo-a06/selected-a06-reference.png`
- Original concept board: `/Users/chenzhijiang/.codex/generated_images/01a0470a-b820-7f31-851e-59ac9dd84bd0/exec-42f1d20a-bc9c-4a38-96e8-e61621f9cac2.png`
- Selected board cell: second row, first column, numbered `06`; canonical variant ID `A-06`.

**Implementation evidence**

- Canonical asset: `/Users/chenzhijiang/Documents/ChatGPT/totti/apps/web/public/brand/signflow-mark.svg`
- Landing screenshot: `/Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/logo-a06/landing-vector-current.png`
- Opportunity screenshot: `/Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/logo-a06/opportunities-vector-current.png`
- Focused comparison: `/Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/logo-a06/logo-comparison-vector.png`

**Normalization and state**

- Source board: 1536×1024 px. Selected mark was isolated to a 218×178 source region and mechanically traced into two closed vector contours.
- Landing: 1440×900 CSS px and screenshot pixels, device density 1; scrolled product-section state with sticky navigation visible. Focused brand region: 159×42 px.
- Opportunity workspace: 1280×720 CSS px and screenshot pixels, device density 1; read-only preview state. Focused brand region: 227×38 px.
- The full views establish placement and surrounding visual language. The focused comparison is required because the mark is too small for reliable silhouette judgment in the full views.

**Findings**

- No actionable P0/P1/P2 mismatch. The rounded upper band, open center notch, separated lower sweep, silhouette proportions, monochrome treatment, and clearspace match the selected `A-06` concept at both production sizes.
- Fonts and typography: existing lowercase `signflow` wordmark remains consistent between public and product surfaces; weight, baseline, and spacing remain legible next to the wider A-06 mark.
- Spacing and layout rhythm: existing navigation and sidebar slots were preserved; no neighboring layout shifted and no clipping is visible.
- Colors and visual tokens: the mark inherits the existing near-black foreground color; no unapproved gradients, shadows, or additional brand colors were introduced.
- Image quality and asset fidelity: the canonical asset is a real vector path mechanically traced from the selected Image 2 concept, not an embedded bitmap or CSS reconstruction. Transparent edges render cleanly at 29 px and 42 px.
- Copy and content: the wordmark stays exactly lowercase `signflow`; page content was not changed.
- Console errors: landing `0`; Opportunity workspace `0`.

**Comparison history**

1. Initial isolation used a transparent raster inside an SVG wrapper. This was rejected before handoff because it would not remain sharp at arbitrary sizes.
2. The selected source silhouette was mechanically traced into a true two-contour vector; byte-identical copies replaced the landing asset and app icon.
3. Post-fix browser captures show the same silhouette on both surfaces with no clipping or console error.

**Implementation checklist**

- [x] Canonical `A-06` SVG installed.
- [x] Landing copy and app icon are byte-identical to canonical.
- [x] Lowercase wordmark preserved.
- [x] Contract, Web unit tests, typecheck, lint, and production build pass.
- [x] Landing and Opportunity browser rendering checked.

**Follow-up polish**

- P3: before using the mark above 128 px in print or signage, commission a human optical Bézier cleanup while preserving the accepted silhouette and variant ID.

## Projects Grid/List replication — 2026-09-28

**Source visual truth**

- Grid reference: `/Users/chenzhijiang/Downloads/stitch_ui_interface_replication/screen.png` (1600×1334).
- List reference: `/Users/chenzhijiang/Downloads/stitch_ui_interface_replication (1)/screen.png` (1600×1280).
- The attached HTML files were treated as interaction/layout evidence only; their Vuely branding, customer names, hosted imagery, scripts, and source markup were not copied into runtime code.

**Implementation evidence**

- Grid screenshot: `/Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/project-list-replication/grid-1600x1334.png`.
- List screenshot: `/Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/project-list-replication/list-1600x1280.png`.
- Side-by-side Grid comparison: `/Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/project-list-replication/grid-comparison.png`.
- Side-by-side List comparison: `/Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/project-list-replication/list-comparison.png`.

**Findings**

- No actionable P0/P1/P2 mismatch remains in the requested Projects content surface. The header, search/filter/sort controls, view switcher, three-column cards, compact rows, status pills, recency color, quick-survey banner, card action menu, and responsive one/two/three-column behavior reproduce the supplied states.
- Grid and List use one API-backed Project collection; search, status filter, sort order, view state, Survey menu, Project menu, Open, Edit, and View Project controls are interactive.
- The view switch closes open menus, preventing stale overlays from leaking between Grid and List.
- Intentional differences: the approved SignFlow brand and existing 256px/48px application shell remain unchanged; customer thumbnails are omitted when the real API has no assets; Delete is visibly disabled because no reviewed destructive command exists; fixture records exist only in Playwright test code.
- Recording/avatar/browser artifacts and Vuely/customer assets are absent from the implementation.
- Automated browser evidence reports zero horizontal overflow in both supplied viewport sizes.

**Comparison history**

1. The first browser capture exposed an action menu persisting after Grid → List switching.
2. View switching was changed to close Project and Survey menus.
3. Final Grid/List captures and side-by-side comparisons show the corrected state.

## Project Detail replication — 2026-09-29

**Source visual truth**

- Attached ZIP: `/Users/chenzhijiang/Downloads/stitch_ui_interface_replication (2).zip`.
- Extracted reference: `/Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/project-detail-reference/screen.png` (1600×1280).
- The attached HTML hierarchy, visible control content, icon roles, layout classes, and scripted interaction contract were converted into the existing React route. Vuely branding, customer data, hosted imagery, recording artifacts, and the handcrafted customer map remain excluded.

**Implementation evidence**

- Full implementation capture: `/Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/project-detail-reference/implementation-1600x1280.png` (1600×2440 full page).
- Top-viewport side-by-side comparison: `/Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/project-detail-reference/comparison.png`.
- Workflow menu captures: `/Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/project-detail-reference/menu-details-1600x1280.png`, `menu-survey-1600x1280.png`, `menu-mockups-1600x1280.png`, and `menu-proposal-1600x1280.png`.
- Project Details editor capture: `/Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/project-detail-reference/project-details-dialog-1600x1280.png`.
- Required viewport editor captures: `/Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/project-detail-reference/project-details-editor-1440x900.png`, `project-details-editor-1280x720.png`, `project-details-editor-768x1024.png`, `project-details-editor-390x844.png`, and `project-details-editor-360x800.png`.
- Multiple Sign placement capture: `/Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/project-detail-reference/map-multiple-signs-1600x1280.png`.
- Dragged Sign placement capture: `/Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/project-detail-reference/map-dragged-sign-1600x1280.png`.
- Both source and compared implementation viewport are 1600×1280 CSS px at device density 1.

**Findings**

- The requested Project Overview is integrated at the existing `/projects/[projectId]` route reached by `View Project`; it is not an isolated demo.
- The supplied HTML's measured desktop geometry is reproduced: 320px sidebar, 70px top bar, 1200px content column beginning at x=360, four-step workflow card, 12-column 5/7 Project Details + map split, 483px details card, 688px map card, and 600px paired card height.
- The supplied HTML's typography is reproduced with local Inter files at weights 400/500/600/700. Measured contracts cover the 30/38px 700 page title, 17.5px 600 workflow labels, 20px 700 card titles, 15px body/label/value sizes, and the original slate color values.
- Header/status, four-step Project workflow, Project Details and map split, Local Sign Codes, Site Survey, Sign Mockups, and Proposals are present in the same hierarchy and page order as the supplied HTML.
- The reference sidebar is now converted as one React structure: Logo/theme header, workspace selector, Home and active Projects items, Work Library and Proposal Templates sub-items, Recent Projects, Shortcuts, Tutorials, Videos, and Sign out. All seven source icon roles are rendered as local inline SVGs with the reference slate/rose states; the approved SignFlow Logo and routes replace Vuely branding.
- Each of the four workflow nodes reproduces the supplied hover menu content and ordering. Menus use the measured 260/280px widths, 15px Inter labels, 15px radius, slate border/icon/text palette, source-aligned shadow, and node-relative placement; hover, click, keyboard focus, outside-click, and Escape states are supported.
- Clicking a workflow node keeps the same long page and scrolls to its corresponding anchored section with a 420ms ease-out-cubic transition; keyboard and Reduced Motion navigation move immediately.
- The supplied status menu, three-dot Project action menu, and per-Sign New Mockup dropdown are interactive. Edit Project opens and focuses Project administration. Direct status mutation and Delete Project report the unavailable command instead of fabricating a successful production change.
- Project Details includes the source-aligned edit, address, copy, contact, surveyor, notes, and calendar icons. The edit control opens the supplied long keyboard-accessible modal; Save calls the authenticated, expected-version/idempotent Project PATCH command, reloads the server projection, updates the visible card, and returns focus to Edit. Failed saves keep all entered values and expose the stable error/trace without fabricating persistence. Address copy writes the currently displayed address and exposes a confirmed accessible state.
- The same field surface is embedded in the real `/projects/new` page in forced light mode. The Projects header entry contains no plus or underline; create continues through the existing `createProject(command)` boundary and persists contacts, notes, and selected roster Surveyors.
- Organization Surveyor management is a SignFlow `OUR DESIGN` surface under Settings. Owner/admin manually adds an email-only roster entry; no invitation, Auth user, notification, or login access is created. Active records can be selected in New/Edit Project; disabled records cannot be newly assigned.
- The map now follows the supplied component structure and tone: dark aerial treatment, Satellite/Add Map control group, fullscreen, stacked Sign focus controls, grouped zoom, compass/recenter, red teardrop pins with hover tooltips, and attribution. Real Project maps and uploaded assets remain the image source.
- Map controls support Sign focus, zoom in/out, recenter, fullscreen, map selection, and click-to-place Sign creation. Each Sign record is submitted through the real idempotent `/api/projects/[projectId]/signs` boundary with its placement. Multiple Signs remain visible simultaneously; the next command uses the prior `resultingVersion`, preventing rapid sequential creation from sending a stale Project version. Existing Sign positions update through the reviewed `/api/projects/[projectId]/signs/[signId]/placement` boundary and survive refresh.
- Sign pins can be repositioned independently with mouse/touch pointer capture or keyboard. Direct manipulation has no easing, preserves the original grab offset, clamps to map bounds, and suppresses the trailing click. Arrow keys move 1%; Shift + arrow moves 5%. An optimistic placement remains visible through a stale server projection and is reconciled only when the server returns the exact saved map/x/y tuple, preventing the reported jump back to the old position.
- Stage actions navigate to the existing Survey, Mockups, Proposal, and conditional Handoff implementations. Completion labels derive from persisted artifacts and never claim missing work is complete.
- Real Project maps and uploaded assets remain the production data source. Visual regression uses a neutral, fictional aerial fixture so map imagery can be compared deterministically without copying the reference customer location or making a network request.
- Intentional content differences are limited to the approved SignFlow brand and the selected real Project's name, address, contact, status, dates, sign count, and assets. Generic UI copy, typography, spacing, borders, controls, and palette follow the attached page.
- Recording controls, presenter avatar, browser chrome, Vuely branding, and customer assets are absent.
- Desktop View Project navigation and stage action tests pass; 1440×900, 1280×720, 768×1024, 390×844, and 360×800 all have zero horizontal overflow.

**Comparison history**

1. The initial implementation retained the general 256px/48px application shell and used a compact custom Project page; the side-by-side comparison showed materially different proportions.
2. The detail route received a reference-specific 320px/70px shell, exact 1.25× geometry, four-stage workflow, and 5/7 desktop grid derived from the attached HTML.
3. Workflow circle/connector CSS was corrected so status icons and labels match the source without inherited decoration artifacts.
4. System-font approximation was replaced with locally served Inter 400/500/600/700, and computed typography/color assertions were added to the Playwright contract.
5. Below-fold Survey, Mockups, and Proposals were rebuilt in the source hierarchy; deterministic neutral map imagery was added only to browser evidence.
6. The final 1600×1280 side-by-side has no actionable P0/P1/P2 mismatch in layout, typography, palette, or control styling.
7. Four workflow dropdowns were added directly from the attached HTML and checked individually at 1600×1280; no clipping, stacking, or inherited stage-button styling remains.
8. Node clicks were connected to the matching long-page anchors; the original Project Details icons and working copy action were restored.
9. The HTML sidebar hierarchy and icon roles were converted into the reference shell, and the header/status/actions and per-Sign Mockup menus were completed.
10. Map interaction gained focus, zoom, recenter, fullscreen, click-to-place, and real Sign creation while keeping unpersisted placement coordinates explicitly draft-only.
11. The map surface was recalibrated to the attached dark aerial styling and complete control hierarchy; Add Map now opens the source-aligned menu that separates Add Map and Add Sign.
12. The Project Details pencil was converted from an anchor into the supplied long field editor modal with internal scrolling and focus return.
13. The single overwritten map draft was replaced by a per-map placement collection; an E2E regression proves S1, S2, and S3 remain visible together and that the second command uses the first command's returned version.
14. Draft pins gained pointer-captured dragging and keyboard movement; the regression also proves dragging S2 leaves S1 unchanged and does not trigger the click-to-focus zoom behavior on release.
15. The local-only editor was replaced by a real Project PATCH command and server-projection refresh; client/site/contacts/notes/roster assignments now survive reopen after the reviewed migration is applied.
16. The shared field hierarchy was embedded in `/projects/new` under forced light mode, and the Projects header `New Project` entry lost its plus glyph and underline.
17. Five viewport captures verified the long modal's independent scroll surface, sticky action footer, Escape/focus return, zero horizontal overflow, zero console error, and Reduced Motion duration `<=0.01ms`.
18. Existing Project Sign placement gained a tenant-safe persisted update command. The map now renders every stored placement at its saved coordinates after reopen; historical Signs that genuinely have no stored placement appear as map-embedded `Position required` markers instead of a lower-left list or invented coordinates.
19. Drag reconciliation was corrected so an immediately refreshed but stale projection cannot overwrite the new optimistic position. A browser regression intentionally returns the old coordinate once, then confirms the saved coordinate after reload.
20. New/Edit Project now share one Google Places Autocomplete (New) combobox. It queries only after user input, cancels stale requests, clears old candidates before a new query, resolves the selected Place with a session token, and persists the returned structured US address plus latitude/longitude. Manual entry remains available when the provider is unavailable.

**Verification**

- `./node_modules/.bin/tsc --noEmit -p apps/web/tsconfig.json`: passed. The full Turbo wrapper was not used as evidence because its package-manager supply-chain check attempted blocked npm-registry DNS access; no TypeScript diagnostic was produced by that wrapper.
- Targeted ESLint for the Project workspace and Project detail E2E: passed.
- Web Vitest: 325 tests passed; 2 explicit cloud-only tests skipped. `vertical-signage` Vitest: 82 tests passed.
- Project combined Playwright: 28 tests passed, including five editor viewports, Project PATCH persistence, shared New Project create, Surveyor roster lifecycle, all four workflow hover menus, anchored node navigation, map multi-Sign/drag/keyboard behavior, and the local core workflow.
- Database static/migration contracts: 39 tests passed; migration validation and workspace verification passed.
- Direct TypeScript and ESLint checks passed. The local Next production build exited `0` and emitted all routes; its internal legacy ESLint adapter separately reported the environment's missing root plugin symlink, while the direct repository ESLint command passed.
- Local pgTAP was not run because Docker/Supabase is unavailable. Cloud migration and behavior verification remain a Product Owner/database-operator gate; cloud writes by the agent were `0`.

**2026-10-01 focused correction evidence**

- Address/provider and optimistic placement unit tests remain covered. Full Web Vitest: `343` passed and `2` explicit cloud tests skipped.
- Full Project Detail browser suite: `19/19` passed, including shared New/Edit autocomplete, explicit provider-configuration failure, pure-hover geometry stability, no-write click threshold, current/historical pointer drag, stale-projection reconciliation, unplaced historical Sign placement, refresh persistence, and keyboard movement.
- Web TypeScript, ESLint, and Next production build exited `0`; the production route manifest includes both `/api/project-addresses/autocomplete` and `/api/project-addresses/resolve`.
- Actual `http://localhost:3018/projects/new` inspection: horizontal overflow `0`, console errors `0`, one Project Address input. The active browser was unauthenticated, so live Google suggestions were not invoked; authenticated candidate behavior is covered by the same production routes/components in E2E.
- No schema change was required for this correction: existing Project address/latitude/longitude and Sign placement records already cover the data. Cloud writes by the agent remain `0`.
- Live provider diagnosis: the private server key is present once in git-ignored `apps/web/.env.local`; a redacted direct Places API (New) check returned HTTP `200` and `5` candidates. Runtime still distinguishes no matches, authentication, workspace access, provider configuration, quota exhaustion, and generic provider failure. Public visitors intentionally receive the manual-entry fallback; live candidates require a verified active workspace member.

## New/Edit address autocomplete and New Project Sign locations — 2026-10-01

**Source visual truth**

- User reference: `/var/folders/l5/164spx8n27nbbtz29bp4kf1m0000gn/T/codex-clipboard-6a5e8346-586f-4ae8-aff4-72216c78a377.png`.
- `OBSERVED`: address selection expands an inline Sign locations card with a starting Sign, hide/show control, satellite map, Add Map action, compact left controls, and a visible S1 pin before Contact Information.

**Implementation evidence**

- Runtime screenshot: `/Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/new-project-sign-location/new-project-sign-locations-final-1440x900.png`.
- Shared address surface: `apps/web/app/projects/project-details-fields.tsx` renders `ProjectAddressAutocomplete`; both `new/new-project-form.tsx` and `[projectId]/project-details-dialog.tsx` render that shared field surface.
- Address-selected placement: `new/sign-map-editor.tsx` initializes a deterministic centered S1 and exposes Hide/Show, Satellite/Add Map, Add Sign, accessible edit controls, click placement, and keyboard placement.

**Findings**

- New Project and Edit Project do not have divergent address lookup code. Both use the same debounced, cancellable combobox, the same authenticated same-origin server routes, the same Google session-token flow, and the same structured address/latitude/longitude callback.
- The Google API key is server-only and git ignored; it is not embedded in client JavaScript, fixture data, screenshots, or tracked source.
- Intentional difference: the supplied reference is dark, while the implemented New Project remains in the Product Owner-requested light mode. Structure, density, control roles, pin treatment, and interaction follow the supplied state without copying Vuely branding or recording artifacts.
- Selecting or manually completing a parseable address reveals the module. Default S1 is centered at `50% / 50%`; ArrowRight moves it to `51% / 50%`. Hide/Show placement and the S1 editor menu were verified in the actual local page.
- `1440×900`, `1280×720`, `768×1024`, `390×844`, and `360×800` all report horizontal overflow `0`; browser console errors are `0`.
- No database migration is required. Existing Project address/coordinates and map/sign placement contracts are reused; cloud writes by the agent are `0`.

**Verification**

- `npm run test` in `apps/web`: `343` passed, `2` intentional cloud-only skips.
- `npm run typecheck`: exit `0`.
- Targeted ESLint across New/Edit shared address, provider, HTTP routes, and Sign editor: exit `0`.
- `npm run build`: exit `0`; route manifest includes `/api/project-addresses/autocomplete`, `/api/project-addresses/resolve`, `/projects/new`, and `/projects/[projectId]`.
- Redacted live provider check: HTTP `200`, `5` candidates; no key or candidate text recorded.

Scoped result: PASSED — shared New/Edit autocomplete and New Project inline Sign locations are implemented and locally verified. Overall Phase 2 remains `IN_REVIEW` pending Product Owner visual acceptance and any separate manual cloud gates.

final result: IN_REVIEW — local UI/application/schema evidence complete; awaiting Product Owner visual acceptance and manual cloud migration/pgTAP verification
## Project Sign waterdrop replacement — 2026-10-02

- Source visual truth: `/var/folders/l5/164spx8n27nbbtz29bp4kf1m0000gn/T/codex-clipboard-87d2194f-92ab-4031-8c58-48efca9a6bdc.png` (1024×1536 px; red shape on white).
- Implementation asset: `/Users/chenzhijiang/Documents/ChatGPT/totti/apps/web/public/project-assets/sign-waterdrop-mask.png` (128×192 px, transparent); rendered by the shared New/Edit `SignPinIcon` at 34×44.2 CSS px on the map.
- Implementation capture: Codex in-app Browser tab 1, `http://127.0.0.1:3019/projects/new`, 2026-10-02; screenshot was visually compared in the same tool output as the source image, but no durable screenshot file path was available. Browser viewport was approximately 646×768 CSS px; pixel density not independently reported.
- State: New Project, a public sample address selected, Satellite map visible with `S1` on the map and in the palette. No real Project was created.
- Focused comparison: The updated icon has the reference's broad rounded head and long pointed lower taper; the tiny map marker shows no obvious rectangular background. Computed map marker size is 34×44.2 CSS px (selected transform makes its viewport box 36.04×46.85), and the label's measured horizontal center coincides with the icon center.
- Fonts/typography: existing white `S1` label and weight retained; title and page typography unchanged.
- Spacing/layout rhythm: marker coordinates, palette spacing, and map controls unchanged.
- Colors/tokens: existing editable Sign color remains the fill; the source image's pure red is not forced onto every Sign because user-selectable colors are a required control.
- Image quality/asset fidelity: real raster mask is used instead of the previous hand-drawn waterdrop path; source-to-asset shape was visually close at runtime scale, though the generated mask has a faint transparent halo when enlarged.
- Copy/content: no page copy changed.
- Findings: no visible P0/P1 at the tested runtime size; exact pixel-fidelity P2 remains unverified because the implementation screenshot could not be saved/normalized for a durable side-by-side artifact.
- Comparison history: first transparent generation had a visible large-scale halo; a tighter prompt still retained a faint halo; the second asset was downsampled to runtime density and checked against the source beside the live map. No further browser-visible halo was observed at 34×44.2 px.
- Next verification: save a same-density focused browser capture, compare the source silhouette after normalization, and get Product Owner sign-off. Cloud placement/re-login behavior is a separate blocked gate.
- final result: blocked
