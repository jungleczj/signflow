# Project overview mockup grid and Sign markers

**Status:** IN_REVIEW  
**Owner:** Codex  
**Scope:** Project overview mockup list cards only.

## Contract

- **OBSERVED — user reference:** Screenshot 1 shows mockups in a compact, sequential multi-column grid. Each preview has a Sign label in the blank upper-left corner; that label uses the same translucent gray pill treatment as the upper-right Day + Night badge. Screenshot 2 shows the Sign pin and name pairing.
- **OUR DESIGN:** The mockup list uses three columns above 1024px, two columns from 768px to 1024px, and one column below 768px, with a 20px gap. Each preview keeps its 16:9 `contain` frame.
- **OUR DESIGN:** The upper-left pill contains the Sign pin and name. The upper-right uses the matching Day or Day + Night pill and a green ready check. The existing lower-left mode label remains. The repeated per-card count, status line and Create mockup button are removed; the section-level New Mockup menu still targets each Sign. A card without an image retains its Sign identity, current status and guidance.

## Verification

- Isolated Web suite: `node ../../node_modules/vitest/vitest.mjs run` from `apps/web` → exit 0, 167 files passed, 2 cloud-gated files skipped; 1611 tests passed, 2 skipped; 17.06s.
- Isolated TypeScript: `node ../../node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` → exit 0.
- Isolated scoped ESLint: project overview/model and project UI model files → exit 0.
- Main workspace: overview/model and project UI model tests → exit 0, 2 files / 60 tests; TypeScript, scoped ESLint, and `git diff --check` → exit 0.
- **Unverified:** The active Chrome tab could not attach (`Debugger unattached`) when checking the updated DOM/screenshot. The previously attempted Playwright viewport check could not launch Chromium under the macOS sandbox. No new desktop or mobile screenshot was captured, so visual and five-viewport acceptance remains open.

## Remaining gate

Keep IN_REVIEW until the updated cards are visually checked in an available browser and the five required viewports, overflow, console, focus, and Reduced Motion checks are captured. Product Owner visual acceptance is also outstanding.

## 2026-11-22 badge size adjustment

- **OBSERVED — latest owner feedback:** both red-boxed Sign and Day/Night/ready badges, including their text and icons, should shrink together by about 15%.
- **OUR DESIGN:** apply `transform: scale(0.85)` to the entire left Sign marker and the entire right mode/check group. Their origins preserve alignment to the image's left and right edges. Photo and card dimensions remain unchanged.
- **Verification:** dedicated marker contract test 1/1, scoped ESLint, TypeScript, Prettier, and `git diff --check` pass. A first test invocation failed because the test referenced `globals.css` from the wrong relative directory; after correcting the path, the test passed. No UI screenshot was captured because the current Chrome debugger remained unattached; five-viewport visual acceptance stays open.

## 2026-11-22 remove repeated card headers

- **OBSERVED — latest owner feedback:** the red-boxed `1 mockup`, per-card `Create mockup`, and latest-status header row is redundant and should be removed.
- **OUR DESIGN:** remove the full repeated card header. The shared New Mockup menu remains, as do Sign labels on generated images and Sign identity/status/guidance on empty cards. The older lower-left Day/Night caption and full-image frame remain unchanged.
- **Verification:** the marker contract test now passes 2/2 in both the isolated and main workspaces; main scoped ESLint, TypeScript, Prettier, and `git diff --check` exit 0. The Chrome debugger did not attach, so the updated page remains visually unverified at five viewports.
