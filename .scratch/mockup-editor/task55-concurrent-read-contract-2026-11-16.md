# Task55: overlap independent authorized reads

OUR DESIGN: after verifying the actor, overlap the existing active-membership read and the existing user-scoped workspace RPC. Keep both checks; do not sign or return any workspace until both have completed successfully and membership actor matches. Workspace RPC retains its own actor/project-membership checks. Commands keep their existing serial authorization and write behavior.

The outer membership check cannot be removed: `active_memberships` also requires an active organization, while the workspace legacy helper checks active membership. Concurrent RPC failure must not mask a null/mismatched membership's existing 403. Unverified actor still returns 401 with zero downstream calls. Invalid project ID must never reach the RPC. Signing and project/org/hash selection remain unchanged.

OBSERVED: local deferred-input checks on current code show the workspace RPC does not start while membership is pending. Two new scheduling tests fail; actor-denial and mismatched-actor guards already pass. This removes one serial round trip for successful reads; it does not establish the real all-thumbnails-plus-selected-large-image one-second target.

Parallel preflight: root owns mockup-http.ts/test, this contract and ledger. Independent agents own only unrelated test/artifact repairs. A separate read-only audit traced SQL and client authorization; no shared cloud/paid side effects. Native browser was being changed by the user and the connector reported unavailable, so no session was exported and no live-image timing claim is made. Recheck the live browser when available.

Acceptance: deferred read overlap, no early signing/response, membership denial takes precedence over concurrent RPC rejection, actor denial does zero work, unchanged SSR preload and image fallback/browser fixtures, types/lint/build. Actual database isolation and real latency are separate existing gates.
