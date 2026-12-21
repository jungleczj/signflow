# Opportunity discovery — isolated UI demo

OUR DESIGN / 我们的设计。A throwaway, user-authorized browser prototype for reviewing opportunity discovery, map/list navigation, evidence, contact selection, and outreach drafts. It is separate from the SignFlow application and does not demonstrate a functioning discovery service or production workflow.

## Run

From the repository root:

```sh
node .scratch/opportunity-ui-demo/server.mjs
```

Open <http://localhost:3107/>. The server builds this demo's own scripts before listening; no installation is required. Stop the local server with Ctrl+C.

For direct local-file review, open [preview.html](./preview.html). It contains the UI, styles, canonical logo and interactive code in one file. To regenerate it after editing demo sources, run `node .scratch/opportunity-ui-demo/build-preview.mjs`. The served `/` entry uses the same generated classic script bundle; the single-file entry avoids the ES-module restrictions that made the earlier `file://` preview inert. Map imagery still needs an Internet connection; the remaining UI uses only the packaged fixtures.

## Demo contract

- All 12 businesses, people, addresses, evidence, scores, verification states, coverage states, and drafts are fictional. Coordinates place illustrative markers around Austin; they do not locate real businesses. Email uses reserved `example.com` subdomains and phone numbers use the reserved 555-0100–0199 range.
- Planning dates are evaluated deterministically as of December 2, 2026. For rebrands and renovations, the displayed opening date means the planned relaunch/reopening. Evidence explicitly identifies two dates as planning assumptions.
- Eight records score at least 55. The default priority filter also requires `Early procurement`, leaving seven records. Lower-quality records exercise uncertain evidence, missing email, and possible existing supplier involvement. Two nearby points exercise map clustering.
- The four city coverage states are illustrative UI states, not a statement of real SignFlow coverage. The fixture module contains Austin records only. Any city-translated preview must remain explicitly labeled as fictional.
- The demo has no production reads or writes. Selection, filters, draft edits, and other explicitly simulated actions may change browser memory and reset on reload. They do not send email, create a project, verify a contact, persist data, or call an AI model.
- `makeDraft(lead, variant)` generates deterministic, editable sample drafts: an initial email, a shorter alternative and an updated-evidence version. Avery and Northline Signs are fictional; demo status is prominently labeled outside the email text. Drafts do not assert that a vendor has not been chosen, offer specific pricing, or guarantee outcomes.
- Follow-ups opens with fictional existing conversations already scheduled. A simulated mailbox emits bounded reply/timeout events at 6, 11 and 16 seconds of active demo time. A memory-only worker reacts every 1.5 seconds and updates the list/calendar without manual simulation buttons. Global pause freezes both source events and execution; personal pause, human decisions and contact stops block execution. This is a working in-browser simulation, not a production mailbox or durable worker.
- The main list shows Business / Next step / When and Automatic / Needs you / Finished. Seven underlying states remain. Click a row for the conversation and its next action; full history and preserved drafts remain accessible. Advanced response mode, no-reply interval, inactivity cutoff and time override are under Details. The company-wide mailbox guide is in Settings → Company mailbox (mobile: More). Simple presentation does not remove those capabilities.
- Replies supersede the pending action and preserve earlier drafts. Interested replies/questions continue; requested later contact defers to that date; pricing commitments require a person; decline/opt-out/bounce stop. There is no fixed message cap. Requested contact dates cannot be advanced. Ordinary outbound emails do not reset the inactivity cutoff.
- Review-before-sending persists after approval. The worker accepts only an approved draft in review mode; editing locks a draft until approval without changing the user's chosen mode. First-contact sending remains an explicit start action, never a worker-created approval.
- Batch outreach shows selected recipients and editable messages; one Start follow-up demo action simulates approved first emails and their automatic next plan. A single-contact view uses that contact only and does not alter an external bulk/export selection.
- Opportunity map/list, quality dots, clustering, filters/saved results, contact details and first-email versions/evidence updates remain available. Export uses the current filtered opportunities, or selected/current filtered contacts, as UTF-8 BOM CSV with linked business fields and fictional-data labels.
- Seller mailbox settings belong to Northline Signs globally, across contacts and markets. All simulated outgoing email uses the same read-only company sender; no conversation-level Mailbox setup remains.
- The shared conversation labels Email and fictional WhatsApp history without channel tabs. Contact details exposes the exact fictional email/WhatsApp number on demand; individual messages expand their own addressing details. Alder Coffee House demonstrates mixed history. Real social connection, matching, reply routing and scheduling are future implementation. Manual WhatsApp sending is an in-memory layout preview; the worker automatically simulates email only.
- Email drafts expose read-only company From, editable draggable To/Cc/Bcc address chips, Reply / Reply all and validation. Keyboard/mobile Move controls are available alongside dragging. Recipient changes require approval. Sent messages retain their own immutable recipient snapshot; Bcc is never copied into Reply all. Take over opens a persistent manual composer, with an explicit Send demo reply action. It holds automatic sending for the conversation until Return to AI; an earlier personal pause is restored on return. Quote reply selects a message reference and automatically fixes its reply channel; no Reply via selector is shown. Email messages use Email; WhatsApp messages use the WhatsApp layout preview. Email fields are collapsible. Seller-only AI/Human badges are separate from message content.
- The business-mailbox guide describes Google Workspace, Microsoft 365 and other providers. It collects no email address, password, token, consent or server setting, and never opens a real authorization flow. Production OAuth, SMTP/IMAP, token protection, sending and reply monitoring remain future design work.

## Current review scope

OBSERVED / 已观察: the reference shows a light geographic basemap with teal dots and translucent halos; the repository's Vuely evidence supplies the application-shell language. OUR DESIGN / 我们的设计: quality-sized dots, opportunity/contact linkage, coverage scenarios, batch draft review and follow-up management. The calendar uses a queue/week interaction pattern discussed with the Product Owner; it does not use Postiz code or connect to Postiz.

The core review path is opportunity → contact → review/start outreach → automatically scheduled next action; return only to review a customer decision or adjust a plan. Opportunity/contact CSV exports remain available. The only shared write surface between the independent work packages was this demo directory: the main agent owns app/assistant integration and checks, the fixture agent owns the conversation simulator and bounded demo worker, and the export agent owns CSV generation, and the style agent owns CSS. Integration and browser verification happen after these ownership boundaries merge. Design acceptance is **IN_REVIEW**, owned by the Product Owner; release or real outreach is outside this prototype.

## Isolation and visual decisions

All demo files and dependencies remain in this directory. The local server serves only the prototype; production modules, services, environment variables, credentials, database connections, and application routes are not imported or changed. There are no new package dependencies.

The demo copies the exact canonical SignFlow mark as a local asset. It does not redesign the accepted landing page or reuse production application code. The only external requests are visible basemap image tiles from OpenStreetMap, with visible attribution. Tiles are requested on demand for the current view; no offline archive or prefetch is provided. The server's CSP blocks all connect/API requests. Coordinates and business pins are fictional even when the underlying basemap is real.

OpenStreetMap is used only for this local design preview under its [tile usage policy](https://operations.osmfoundation.org/policies/tiles/). Motivation: geographically recognizable map interaction without paid keys, package installation or application integration. Alternatives: the current single-place Google Embed does not support this multi-point demo; a full map SDK is unnecessary for the throwaway preview. Cost: no paid service, no bulk retrieval; privacy: no contact or business data is sent to the tile host. Browser caching and attribution are retained. This is not an adoption decision for the production system.

Acceptance checks cover both draft variants, deterministic date arithmetic, fixture shape, priority counts, missing-contact states, and isolation. Browser verification covers the relevant interactions and responsive states; this prototype does not satisfy production acceptance gates. This unnumbered request does not create a production task-ledger item or a task commit.

Browser checks: `node .scratch/opportunity-ui-demo/check.mjs`, `node .scratch/opportunity-ui-demo/regressions.mjs`, `node .scratch/opportunity-ui-demo/simple-check.mjs` and `node .scratch/opportunity-ui-demo/simple-check.mjs --file`. See [verification evidence](./evidence/verification.md) for commands, outcomes and screenshots.

The earlier `enhancements.mjs` (fixed sequence) and `conversation-check.mjs` (manual scenario workbench) and their evidence are historical, superseded by the user’s request for a self-explanatory complete workflow. Current references: [simplified design](./simple-followups-design.md), [eight-product comparison](./research/product-comparison.md), [capability and task-flow audit](./research/task-flows.md), [future phased implementation plan](../../docs/superpowers/plans/2026-12-02-opportunity-outreach-phased-plan.md).

- Images and attachments have editable draft areas and read-only history cards. Local image selection previews PNG/JPEG/WEBP/GIF in browser memory; attachment selection stores metadata only. No file is uploaded or sent. Per-file limit 8 MB, 10 items per draft; pending image reads block sending. Caption/name edits, removal and recipient changes invalidate approval. Sent/archived media own independent frozen snapshots.
- Current incremental checks: `node .scratch/opportunity-ui-demo/editor-check.mjs` (or `--file`) covers takeover, quotes/channels, local selections, drag/move/edit, pending-input retention, file-read locks, immutable history, internal-only authorship, return-to-AI recovery and five viewports. See evidence/editor.json and evidence/editor-file.json.
