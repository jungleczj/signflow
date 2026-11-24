# NIGHT-first generation contract

OUR DESIGN: Task 45/47 inspection must not depend on successful Task 49 daylight conversion.

- For a classified NIGHT source with Night View enabled, generate the bounded NIGHT sign region first, preserving the original night environment.
- The independent NIGHT prompt has no accepted-DAY dependency. The generated crop, local geometry, user Face/Return/LED colors and position become the geometry reference for the later DAY sign.
- Validate, store and retain NIGHT before the DAY relight call. DAY retains its existing brightness and structure gates.
- If DAY fails after NIGHT was stored, complete as `MANUAL_REVIEW` with `MOCKUP_DAY_FAILED_NIGHT_REVIEW_REQUIRED`, no DAY result, and the NIGHT candidate. Preserve the current saved Mockup pointer.
- The new reason permits an authorized NIGHT preview only. It is excluded from the accept-reviewed RPC and has no Save action. It cannot satisfy Task 49 or publish an incomplete pair.
- No new model/vendor, database schema, automatic retry, or user mode selector is introduced.

Verification: targeted worker test proves NIGHT request precedes DAY, NIGHT storage survives DAY rejection, and completion is view-only. Prompt tests prove no nonexistent DAY input is referenced. UI/server checks prove NIGHT-only preview and no acceptance path. Real Sign 1 output must still prove sign presence, selected colors, and visible near-to-far glow; a green test alone is insufficient.
