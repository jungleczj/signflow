# Task 2 integration evidence · 2026-11-22

Status: IN_REVIEW. Product Owner approved the preview and requested real Mockup wiring plus subsequent dimension, material and multi-element corrections.

## Current-diff checks

| Check | Result | Artifact |
| --- | --- | --- |
| `pnpm lint` | exit 0 | `/private/tmp/signflow-proposal-final-lint.log` |
| `pnpm typecheck` | exit 0, 6 tasks | `/private/tmp/signflow-proposal-final-types.log` |
| Web unit suite | 1661 passed, 2 skipped | `/private/tmp/signflow-proposal-geometry-web-tests.log` |
| `pnpm exec playwright test tests/e2e/proposal-details-integration.spec.ts --reporter=line` | 8/8 passed | Five viewport PNGs in this directory |
| `gzip -dc runtime-integration.patch.gz \| git apply --reverse --check` | exit 0 for the original patch | `runtime-integration-manifest.json` verifies 8 exact working-tree file hashes |

E2E uses intercepted authenticated read fixtures and observes zero API writes. The five viewports are 1440×900, 1280×720, 768×1024, 390×844 and 360×800. At each viewport it checked horizontal overflow, console/page errors, fixed navigation, keyboard/focus and reduced motion. Screenshots `proposal-*.png` show distinct sign elements, each with its own width/height and front-view frame. Browser draft depth/Return material survives reload for the same organization/project/sign/photo/generation and clears for a different photo. A published Proposal event changes Build to Edit; opening the panel alone does not.

## Data and integrity boundaries

- The spec adapter reads the current approved generation and authorized source artwork. It does not infer true measured dimensions from a VISUAL_ONLY mockup or silently convert an overall compound size into an element size.
- Browser-controlled fabrication fields are explicitly drafts. They do not update the frozen generation, published Proposal, shared database or quote. Invalid/negative depth is rejected.
- Private artwork uses the existing authorized binary asset endpoint and Blob decode before alpha measurement. A direct signed-storage redirect previously tainted the canvas. The source crop is tracked per element.
- Older ambiguous jobs containing multiple historical text source IDs cannot be mapped to individual artwork with confidence. Those previews omit the unknown source/height rather than invent them. Owner: backend; unblock with a versioned per-card descriptor.
- Real price book/estimate, CAD export and versioned Proposal persistence are separate backend contracts; no fictitious value or write was added. Owner: pricing/Proposal backend; unblock with authorized, versioned commands and signed-off pricing rules.

## Patch ownership

The active workspace already contained extensive uncommitted Mockup work. The eight existing integration files therefore remain in their working state, and this task stores only its independently reversible delta in `runtime-integration.patch.gz` with baseline/result hashes in `runtime-integration-manifest.json`. New implementation files and tests are committed directly. This avoids staging earlier unrelated changes or pretending the delta applies to clean HEAD. Reapply the patch only against its recorded baseline hashes.
