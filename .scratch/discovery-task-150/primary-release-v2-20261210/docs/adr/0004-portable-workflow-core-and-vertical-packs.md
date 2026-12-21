# ADR-0004: Portable Workflow Core with vertical packs

- Status: Proposed — Product Owner approved; Tech Lead sign-off pending
- Date: 2026-08-31
- Decision owners: Product Owner, Tech Lead
- Related: CR-002, WBS 0.10, WBS 1.10

## Context

SignFlow's first market is signage, but site evidence→measured concept→quote→proposal→bilateral signature→handoff also applies to later design verticals such as pickleball courts. Embedding sign types, channel-letter measurements or sign renderers in the common workflow would make later reuse a rewrite. Building a fully generic platform before proving SignFlow would create a different scope risk.

## Decision

Use a small scene-independent Workflow Core and explicit Vertical Pack adapters.

### Workflow Core owns

- organization/actor/idempotency context;
- project origin, lifecycle and stage orchestration;
- clients, contacts, project sites and evidence/assets;
- version/snapshot/hash primitives;
- measurement and scene-graph primitives that do not name a vertical object;
- quote/proposal versioning, bilateral signature ceremony, audit/outbox/jobs and handoff manifests;
- capability registry contracts and deterministic validation interfaces.

### `vertical-signage` owns

- sign types and sign-specific vocabulary;
- survey checklists and measurement schemas;
- artwork/sign scene nodes, protected-line rules and sign renderers;
- sign price components/policies;
- sign proposal sections, labels and production outputs;
- signage lead signals and opportunity mapping.

### Dependency and UI rules

- A vertical pack may import Core public contracts; Core may not import a vertical pack.
- Cross-module writes use public application services/events, never another module's tables.
- SignFlow fixes `verticalKey=SIGNAGE` server-side for the MVP. Users do not see a vertical picker.
- Generic shells render stages/fields/actions from a registered capability definition. Generic code may not branch on `if vertical === SIGNAGE`.
- Only abstractions needed by both the signage implementation and portability fixture enter Core. A future production pickleball product remains out of MVP scope.

## Portability fixture

`vertical-pickleball-fixture` is test-only. It provides deterministic court site evidence, dimensions, a concept renderer stub, pricing rules, proposal sections and handoff output. It must complete:

`create → survey → concept → quote → proposal → seller sign → client sign → handoff`

It does not need AI image generation, production UI polish or customer deployment.

## Acceptance gates

- dependency graph reports zero Core→vertical edges;
- generic Core source contains zero banned sign-domain types (`SignType`, `ChannelLetter`, `Raceway`, `SignLocation`);
- both vertical fixtures pass the same workflow contract suite at 100%;
- replacing the registered pack requires no Core source change;
- every persisted vertical payload carries `vertical_key` and `schema_version` and is validated before use;
- all generic tenant data keeps `organization_id`, RLS and cross-tenant rejection tests.

## Consequences

SignFlow pays a small adapter/contract cost now, while avoiding premature productization of another vertical. The portability fixture is a release gate, not a second customer-facing product.
