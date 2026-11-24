# Vuely frame-evidence baseline

Status: `IN_REVIEW — AWAITING PRODUCT OWNER WRITTEN ACCEPTANCE`

## Objective

Create the reviewable evidence contract for the approved Vuely-driven SignFlow UI rebuild before any new UI implementation starts. Every source video frame must pass through deterministic analysis; repeated frames may be clustered, but no source-frame interval may be silently skipped.

## Scope and evidence labels

- `OBSERVED`: pixels, transitions, visible controls, and responsive states directly present in the 19 local recordings.
- `INFERRED`: layout or state relationships reconstructed from repeated visual behavior.
- `OUR DESIGN`: SignFlow-only Opportunities, bilateral signatures, handoff, accessibility, safety, and production-data behavior.
- This phase does not change `apps/web`, database schemas, cloud state, authentication, notifications, billing, or image providers.

## Recording artifacts that are not product UI

The analysis contract masks these regions only during similarity analysis and never treats them as layout measurements:

- circular presenter/webcam portraits;
- the black recorder control bar and red recording control;
- cursor-emphasis markers;
- Loom/player overlays;
- browser and operating-system chrome.

Masks are video- and time-range-specific. The source recordings remain immutable. Some recording overlays move during capture and therefore remain visible in audit contact sheets; they are negative evidence, are excluded from measurements, and must never be copied into product assets or DOM.

## 2026-09-26 result

- Videos analyzed: `19/19`
- Frames decoded and processed: `81,810`
- Estimated frames from container metadata: `81,862`
- Aggregate coverage: `99.94%`
- Clustered review states: `1,085`
- Contact sheets: `78`
- Evidence map: `docs/ui-evidence/vuely-video-frame-baseline.md`

## Files and ownership

- Owned here: `analyze-videos.mjs`, `analyze-videos.test.mjs`, `artifact-masks.json`, and generated `evidence/` reports.
- Documentation output: `docs/ui-evidence/vuely-video-frame-baseline.md`.
- Existing product code and unrelated dirty files must not be modified in this phase.

## Red-green contract

1. `node --test .scratch/vuely-video-library/analyze-videos.test.mjs` must fail before the analyzer exists.
2. The minimal implementation must make the focused test pass.
3. `node .scratch/vuely-video-library/analyze-videos.mjs` must analyze all 19 videos and exit non-zero for missing video/mask/report coverage.
4. Generated reports must record decoded frame count, expected frame estimate, coverage ratio, state representatives, mask labels, and command metadata without copying presenter imagery into product assets.

## Acceptance and manual gate

- Video coverage: `19/19`.
- Analyzer coverage: all decoded frames are processed; report coverage must be at least `99.5%` of the duration/fps estimate to allow container rounding.
- Every video has explicit artifact-mask metadata, including an empty list when no artifact is observed.
- Human review covers each clustered state and all recorded transitions.
- Product Owner must accept the evidence document before a later Codex session changes application UI.
