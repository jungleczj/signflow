# Settings pricing UI preview — 2026-11-22

Status: IN_REVIEW. Owner: pricing_evidence_audit; integration/review owner: /root.

## Scope and evidence

- User request: reproduce the two supplied pricing-settings screenshots for SignFlow. The user subsequently required an independent UI preview before any formal implementation.
- OBSERVED: supplied screenshots show four top tabs, Core / Sign Types / Library navigation, Channel Letters base 26, electrical 500, raceway 60; aluminum 50/6, acrylic 35/4, LED 4/10; production .5, installation 4/.25. Presenter, recording controls and annotations are excluded.
- OBSERVED: `docs/research/vuely-pricing-settings-reference.md` (2026-08-28) records Channel Letters base 24. The preview follows the newer user screenshot's 26. Neither source establishes market pricing or formula order.
- OUR DESIGN: standalone `.scratch/settings-pricing/index.html`, canonical SignFlow logo and existing semantic palette; four top tabs follow the supplied screenshot. Core General, Labor Rates and Channel Letters provide editable temporary configuration previews. Other sign types and the material library are visibly disabled under the existing MVP gate.
- OUR DESIGN: responsive pricing-category disclosure below 950px; fixed desktop/tablet sidebar and fixed bottom navigation below 768px. Source labels and default amounts serve this design review only.
- No API/business writes, localStorage, tenant data, calculation engine or successful-save feedback. Save changes stays disabled. Changes are explicitly temporary and reset on reload.
- File ownership: `.scratch/settings-pricing/**` only. No formal `apps/web` implementation or changes remain. `git status --short -- apps/web/app/settings` returned empty after reverting only this agent's temporary files and wiring. No package/dependency, schema, cloud, Proposal or shared-shell changes.

## Current verification

| Command / evidence                                                  | Result                                                                                                                                          |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `node .scratch/settings-pricing/verify-preview.mjs`                 | exit 0; 5/5 viewports                                                                                                                           |
| Five screenshots                                                    | `pricing-1440x900.png`, `pricing-1280x720.png`, `pricing-768x1024.png`, `pricing-390x844.png`, `pricing-360x800.png`                            |
| Horizontal overflow / console errors / page errors / write requests | 0 at all five viewports                                                                                                                         |
| Fixed navigation after long-page scroll                             | drift 0/5                                                                                                                                       |
| Keyboard/focus                                                      | visible input outline; Tab moves to next rate; Enter toggles material accordion at all five viewports                                           |
| Interaction                                                         | Core General/Labor/Channel switching retains local edits; negative numeric input fails native validity; deferred types and save remain disabled |
| Reduced Motion / reload                                             | exercised at all five viewports; edits reset on reload                                                                                          |
| Machine evidence                                                    | `verification-results.json`                                                                                                                     |
| Visual inspection                                                   | 1440×900 and 390×844 screenshots inspected; no clipped controls or recording artifacts                                                          |

The first headless-browser launch was blocked by the filesystem sandbox's macOS Mach-port permission. The same read-only local preview check succeeded under the approved elevated execution; it made no business write or cloud request.

## Remaining gate

Owner: Product Owner. Impact: UI is a review artifact only. Release condition: written acceptance of this preview and explicit authorization to start formal implementation. Next action: review `index.html` and the desktop/mobile screenshots. No pricing persistence, quote integration or later phase has started.
