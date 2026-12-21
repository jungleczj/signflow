# Task23 / Task27 — comparison handle versus zoom hit target

OBSERVED: the original landscape 0→50→100→0 pointer journey failed at50. A temporary probe recorded identical old/current photo bounds, rejecting the stale-coordinate hypothesis. At0 the pointer hit the range input; at50 the same handle-center hit the z13 Open enlarged photo button. The probe was removed. OUR DESIGN: while the existing comparison range has focus, its photo frame hides/disables the hover zoom hint. The existing image click, keyboard zoom button, modal close and focus return remain. This is a seven-line CSS interaction fix; no layout, color, size or other page change.

Contract comparison: Task23 requires consecutive pointer access to both exact edges, square fitted image and black gutters; Task27 requires existing slider behavior plus image/keyboard zoom and focus return. The Task27 fixture gained its missing frozen nightView=true field because Task44 deliberately defaults legacy unspecified preview mode toDAY. Task23 now waits for the actual fitted gutters after viewport resize before keeping the same >24px assertion; an earlier expanded run sampled the ResizeObserver transition at0px. No threshold, screenshot/pixel assertion, console or write check was removed.

Current-diff verification:
- Original landscape pointer journey: exit0, 1 passed (original-browser.log).
- Task23/27: exit0, 2 passed, five viewports 1440×900,1280×720,768×1024,390×844,360×800. Each Task27 viewport now performs real0→50→100→0 drags followed by image click, DAY/NIGHT modal images, keyboard opening, Escape/close and focus return; Reduced Motion and zero console/page errors/writes pass. Ten current fixture screenshots and browser-summary.json preserve evidence. Desktop card and mobile modal were visually inspected. No PO visual acceptance is implied.
- Primary localhost3000: the same two five-viewport journeys exit0 (primary-browser.log). Only the narrow CSS rule was applied; both test files matched the isolated parent before integration, so historical primary work was preserved.
- 5 relevant unit files/80 tests exit0 (unit.log); optimized Next build exit0 (build.log). Scoped ESLint/Prettier/diff exit0. Only local fixture APIs/images; no paid model or cloud writes.

Real Sign3 generation, actual private Storage/RLS integration, cloud rollout and the <=1s photo target remain unclosed. This fix is IN_REVIEW and cannot establish completion of the entire goal.
