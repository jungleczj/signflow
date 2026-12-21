# ADR-0007 — Freeze Mockup text as font outlines

Date: 2026-11-13. Scope: approved Text Lines UI → existing Mockup generation.

## Context

The Product Owner accepted the Text Lines UI and requested implementation on 2026-11-13. The existing generation contract consumes a persisted ArtworkVersion; browser-only Canvas drafts cannot satisfy the repository's requirement to freeze text paths before publication. Existing Inter files are static 4.001, weights 400/500/600/700. System Arial/Georgia, synthetic weights, and fallback glyphs are not available as licensed, reproducible server font inputs.

## Implementation decision

Pin the MIT-licensed runtime package `fontkit@2.0.4` in `apps/web` and the workspace lockfile. Use its public complete-run layout and glyph outline APIs with repository-owned font bytes. Publish deterministic path-only SVG and freeze font/path/asset hashes plus each text row's settings. Keep existing font license notices. Font parsing is restricted to fixed repository files; users cannot supply a filesystem path or arbitrary font binary.

Only accurate bundled fonts/weights and verified glyph/layout inputs may publish. Unsupported family, weight, glyph or layout fails before upload/provider work and retains the draft. No substitution, bitmap called a path, or font-dependent `<text>` enters published Artwork.

Motivation: satisfy [Mockup pipeline step 5](../templates/mockup-pipeline-spec.md) with a mature parser/shaper. License: MIT runtime, existing font OFL retained. Cost: no service/provider fee; bounded local CPU/memory. Security: exact package/lock, fixed fonts, 20-row/200-character limits, path-only emitted markup, bounded output size and validation. Alternatives: Canvas/Sharp do not expose native outlines; browser local-font extraction requires permission and has licensing/compatibility limits; implementing a custom font parser is higher risk and unnecessary. No vendor, model, model ID, external API or global UI font change.

Official API/license reference: [fontkit v2.0.4](https://github.com/foliojs/fontkit/tree/v2.0.4).

## Consequences

Generation uses one combined Artwork and the existing bounded DAY/NIGHT flow; it does not issue per-line model calls. Every line keeps its own fabrication spec. Existing upload authorization, expected-current-generation confirmation, append mode, immutable versions, QA and manual review remain mandatory. No cloud DDL/DML is needed for nested JSONB input snapshots. Legacy single-artwork generation stays compatible.
