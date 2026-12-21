# Composition card generation runtime audit — 2026-11-14

Owner: Codex. Scope: answer the owner's current-runtime question; no runtime change, tenant access, cloud write or paid model call.

- **OBSERVED (source):** `apps/web/app/projects/[projectId]/mockups/new/mockup-editor.tsx:3225` filters the target. Artwork card excludes text and selects its Artwork ID; text card selects one nonblank line and excludes Artwork. Untargeted bottom action includes all nonblank text and enabled Artwork when text exists; without text it requires exactly one Artwork.
- **OBSERVED (source):** text preparation renders font paths, freezes a composition SVG/hash and persists/reuses its version before submitting a normal generation command (`mockup-editor.tsx:3340`, `apps/web/src/lib/projects/mockup-text-prepare.ts:96`). Newly prepared text requiring upload checks/asks before replacing an existing current generation.
- **OBSERVED (source):** the command has one artworkVersionId, top-level placement/spec and photo/sign/cleanup identity (`apps/web/src/lib/projects/mockup-generation-client.ts:16`). `spec.composition` can contain multiple text/Artwork elements; one asset version does not imply one visual element.
- **OBSERVED (source):** server authenticates, validates, freezes a job and schedules worker via Next after; one queued/running job per photo (`mockup-generation-server.ts:103`, `supabase/schemas/104_mockup_approved_day_scene.sql:68`). Worker base is active Cleanup or original photo, not the previous card's saved 3D (`104_mockup_approved_day_scene.sql:221`, `mockup-generation-worker.ts:216`). DAY/NIGHT branching and scene processing mean one job is not guaranteed one or two model calls.
- **OBSERVED (source):** current result is unique by organization/project/sign/photo and successful completion replaces the whole job pointer (`supabase/schemas/81_mockup_image_generation.sql:72`, `supabase/schemas/90_mockup_artwork_replacement.sql:320`). FAILED/MANUAL_REVIEW completion does not promote the job. A prior newly uploaded composition can already have archived the previous current pointer (`90_mockup_artwork_replacement.sql:223`); history/files are retained.
- **INFERRED:** single-card A followed by single-card B does not accumulate A's 3D into B. They share a photo-level current result, not independent saved 3D layers. To include text and Logo together, the existing bottom combined action must include both in one composition input.
- **OBSERVED (source):** text lines own their font/fabrication fields; Artwork cards currently share photo-level Composition preferences (`mockup-editor.tsx:937`, `:1206`, `:1312`). A per-card action alone does not create independent Artwork fabrication storage.

## Current checkout verification

`E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/mockup-text-generation.spec.ts --workers=1 --grep 'card generation:|two independent rows'`

**OBSERVED:** exit 0, 4 passed (5.6s): mixed two-line+Logo prepare/upload/start/readback/reload; targeted text excludes unfinished other line/Logo; targeted Artwork excludes unfinished text and skips text preparation/upload; pure text prepares path SVG and submits. Routed fixture persistence/queue/storage, real application handlers, no real account or provider. This proves local input routing, not visual model quality or real account acceptance.

Task 56 is independently committed as `b5546c8`; five-viewport alignment was rerun by the main agent, exit 0, 5 passed (5.5s), with exact left/right alignment and no console errors/overflow. This audit does not change remaining task acceptance states.
