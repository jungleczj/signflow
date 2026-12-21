# Integrate cumulative cards into the running SignFlow checkout

OUR DESIGN — fulfill the user's existing per-card generation request in the actual primary runtime. The isolated implementation is already committed and tested; primary currently still sends a legacy global command for card buttons. Integrate the complete frontend/client/HTTP/server/worker/compositor chain, including preservation during ordinary Add Artwork. Do not change visible layout or style.

Use c8b751a as merge base, current primary as ours, and the current isolated source as theirs. Read and hash each affected file, preserve exact before bytes outside the working files, produce candidates without applying them, inspect every conflict, and apply only with compare-and-set. Keep unrelated primary work. The original full-source rollback branch remains fixed at c8b751a.

Core behavior: per-card commands freeze the current same-source parent and update only that card; old 3D remains during pending/failure. Ordinary append with an existing result uses KEEP_CURRENT_APPEND; explicit Replace/Crop retain their original confirmation and replacement rules. Global Generate retains its full-composition behavior.

Missing 105 must not downgrade to APPEND/REPLACE. Missing 106 must not retry the global generation RPC. A text SVG may already be stored as a content-addressed blob before a later schema rejection; do not claim end-to-end zero Storage writes. The database's current result must remain unchanged. Add a browser regression for 105 present / 106 absent, retaining the old saved image and avoiding global fallback.

Acceptance: parent DAY/NIGHT preservation through artwork→text→artwork move, refresh/local-storage clearing and cumulative text readback; error/schema/parent-conflict preservation; normal append and Replace/Crop; related units, types, complete web suite, existing text, night and draft fixture journeys plus the new negative case. Independently review the integrated main source. Fixtures do not prove real Sign3 recovery, unknown legacy backgrounds, overlapping cards, model quality, cloud deployment or quota.

Parallel preflight: root owns merge candidates/runtime integration/tests and ledger; a separate agent audited the exact file group and missing-schema semantics read-only. No cloud or paid calls. The remaining actual model quota/evaluation and legitimate migration-baseline gates remain mandatory; this task makes the running code safe and reviewable rather than declaring those gates closed.
