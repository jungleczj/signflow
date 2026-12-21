# Automatic merchant contact matching — implementation contract

This is the already authorized first-stage continuation. The user's last instruction authorizes per-opportunity automatic matching under the existing free/public-first scope. Existing design is merchant → website → public role/contact with provenance; no repeated per-record clarification. This plan is not a numbered user task ledger; no task commit for this unnumbered request.

Core output: exact current source site/merchant evidence → unique matching public business/website → first-party identity check → role-specific contact or an explicit unresolved state, visible without per-row manual lookup. Main owns shared types, source orchestration, safe HTTP, API/UI integration and verification. Independent matcher and website-parser packages may implement only their own new files after the shared type file is created. Existing source selectors, raw snapshots, project conversion, unrelated shell/Artwork/Pricing changes and cloud state remain untouched.

Approaches/constraints are in ADR-0012. Native execution with TDD is selected by the current implementation request; no new stage, account, paid API, cloud migration or outbound action. Google Places free quota is not assumed. Every data absence/failure is honest, and every purported merchant/role has source evidence.

- Define common input/site/OSM/website/result contracts; baseline existing contacts and write failing matching, parser, safety and orchestration checks.
- In parallel: pure exact merchant/site matching and first-party factual website parser. Main implements public-IP pinned HTTPS/robots/page bounds and approved fixed-source/OSM orchestration; ownership never overlaps.
- Integrate read-only bounded endpoint and automatic Contacts worker/current-view status; preserve existing role-specific permit contacts, suppression, association and exports. No silent fake persistence or complete-background claim.
- Merge gate: source-positive pipeline with no PII logs, then wrong-site and private-target rejection, real UI result/status, five viewports/keyboard, appropriate full tests/type/lint/build, diff review and documentation. Stop at IN_REVIEW if site coverage or buyer evidence is insufficient; never use a person title as proof of this procurement's authority.
