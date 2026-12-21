# Simple follow-ups — 2026-12-02

OUR DESIGN / 我们的设计. The user rejected the crowded scheduler and manual simulation controls, and requested research into mature products before redesign. This remains a disposable demo with fictional data, no real mailbox/AI/sending/production changes.

## Evidence and decision

- Close's official Inbox guide organizes current actionable items, Future and Done; context can be shown on hover or by opening a lead. The official sidebar and email-row screenshots were actually inspected. Source: https://help.close.com/feature-guide/inbox
- Apollo's official People guide describes checking prospects then taking actions from the action bar; automatic sending windows are configured in Settings. Sources: https://knowledge.apollo.io/hc/en-us/articles/4412658716941-Search-for-People and https://knowledge.apollo.io/hc/en-us/articles/4409477927309-Configure-a-Sequence-Sending-Schedule
- Postiz's official Calendar guide makes the calendar the home view and provides Day/Week/Month/List. It does not establish list-first as a universal practice. Source: https://docs.postiz.com/general/calendar/overview
- The Shovels map screenshot in its official release article was inspected; geography, map/list switching and click-for-detail match the user's supplied reference. Source: https://www.shovels.ai/blog/welcome-to-shovels-online/

These observed/documented patterns support a SignFlow-specific choice: a concise work list for follow-ups, with calendar as a secondary view; its seven internal states are grouped into Upcoming / Needs you / Finished. This grouping and open-ended reply-based scheduling are OUR DESIGN, not a claim about the reference products' AI abilities.

## UI contract

Default follow-up view: one short heading, running/paused indicator and pause control; three grouped tabs; three columns Business / Next step / When. No seven-state toolbar, mode badges, rule text, inline source/intent/reason, simulator select, manual clock advancement or Run-next-step button. Those details and controls are removed from the main flow. Calendar is a compact secondary view.

Click a row to see the conversation, one next-action card, and a pause control. Reply/draft editing and timing overrides are collapsed secondary controls. Batch outreach remains a short recipient list plus one editable email with a single Start follow-up demo action. It does not require adding contacts to the calendar.

## Automatic demo contract

On first entering Follow-ups, the demo loads clearly fictional prior-email examples and their already scheduled next actions. A bounded memory-only demo mailbox emits canned incoming and timeout events automatically. A worker reacts using the existing deterministic conversation state transitions and updates the visible list/calendar without clicks. It never sends real email, calls a model or stores data. The page says “Live demo · simulated mailbox”; virtual time/event compression is disclosed compactly. Global and per-contact pauses actually block simulated actions; human-review and stopped contacts are never sent by the worker. Leaving the page must not create duplicate workers; refresh resets all state.

## Ownership and validation

- Fixture agent owns new `autopilot.js` only: examples, bounded timer source, pause-safe worker.
- Style agent owns `demo.css` only: concise list, two-pane/single-contact dialog, responsive layout.
- Main agent owns schedule/assistant/app integration, packaging and browser checks.

Independent files, no cloud/shared side effects; integrate after the interfaces match. Verify prefilled schedule, visible automatic reply reschedule and timeout response without simulation buttons, global/per-contact pause, no human/closed sends, single current action per contact, row detail/draft editing, exports and existing map flow. Five viewports, keyboard, reduced motion, zero horizontal overflow and console errors. Current acceptance IN_REVIEW with Product Owner.

## 2026-12-03 — company mailbox and unified communication

OUR DESIGN / 我们的设计, implementing the user's explicit revisions. The Seller company owns mailbox configuration once: Settings → Company mailbox; mobile More opens the same company settings. It is not per conversation, contact or selected market. The read-only Northline Signs demo sender is shared everywhere. Provider selection is memory-only and does not authorize or connect anything.

The user enters one contact conversation, without first choosing a channel. Message labels identify Email or WhatsApp. Contact details inside the conversation reveals actual fictional channel addresses on demand. Alder Coffee House includes two earlier WhatsApp examples in its full history, followed by the existing email flow. These are layout examples, not a real social inbox, identity-resolution service or social scheduler. Production should match events to verified channel identities and select the reply adapter from the relevant inbound message; missing/ambiguous identities require a person. That adapter is future work.

Email messages expand From, To, Cc, sent time, subject, and the sender's own Bcc when present. Incoming messages never expose Bcc. Email editing has read-only company From, editable To, Reply / Reply all, optional Cc/Bcc, subject and body. Reply all includes visible inbound recipients, excludes the company sender, and never inherits Bcc. Changed recipients mark the draft unapproved and hold automatic simulation until approval. Sent envelope arrays are frozen snapshots, so later edits cannot alter history. Human takeover provides a blank manual reply with explicit simulated send; stopped conversations remain blocked and requested-date limits remain enforced.

Parallel preflight: root owns email/assistant/app/build/tests/docs; fixture agent owns new mailbox.js and social.js; style agent owns only appended demo.css rules; review agent read-only. No shared cloud effects. Existing app routes, production UI, database and real messaging integrations are untouched. Acceptance remains IN_REVIEW for Product Owner.

## 2026-12-03 — editable recipient chips and message media

OUR DESIGN / 我们的设计. Continue the same authorized disposable preview. Core action: click Reply, edit addressing/subject/body and add/remove illustrative inline images or file cards; move an address between To/Cc/Bcc by dragging or the keyboard/mobile Move control; inspect the resulting immutable simulated message. The screenshot supplied by the user is historical message metadata, so it remains read-only; Reply opens editable next-message fields. Company From remains the global Seller identity.

Before change: addressing is plain comma-separated text, no draggable tokens, no image/attachment area, and no media snapshot. Expected failing checks: no .recipient-chip/.recipient-token-box and no .draft-media controls. Keep drafts and input edits in memory across paint/close/reopen; changed recipients/media cancel approval and block worker execution while editing. Do not propagate incoming media to a reply. Sent/archive media must be independent snapshots. Only preset fictional image/PDF-card examples are added; no upload, email, AI or external storage/API. File-card previews do not claim to download a real PDF.

Parallel preflight: root owns recipient module, assistant/domain integration, packaging/tests/docs; fixture agent owns new media.js and an original SVG demo thumbnail only; style agent owns appended CSS only; review agent is read-only. No database, paid call or shared cloud state. Integrate module APIs then verify drag across fields, edit/remove/deduplication, pending text retention, Bcc privacy, media add/edit/remove/preview/history snapshots, five viewports, keyboard/focus/reduced motion and existing mailbox/follow-up behavior. Status IN_REVIEW pending Product Owner review; this unnumbered request adds no task ledger entry or commit.

## 2026-12-03 — manual control, quoted replies and a channel-aware composer

The user refined this same preview: takeover exposes one continuous composer below the shared history. Default addressing follows the referenced message; a person can explicitly choose Email or WhatsApp. Email has collapsible From/To/Cc/Bcc/Subject details; WhatsApp shows the fictional account/number. Quote reply on any message selects a stable message id, shows a removable excerpt and matches its channel. Quote metadata is preserved with the simulated outgoing message; it does not imply real provider-thread integration.

Take over is available on active and paused conversations. Execution ownership is separate from reply state: human ownership blocks the worker until Return to AI. The old personal pause is preserved on return. New inbound messages preserve an unsent human draft rather than replacing its text, recipients or media. Outgoing messages snapshot authoredBy=human/ai for Seller-only badges; this marker is never inserted into the subject, message body, sender name or signature. No AI model or actual messaging channel was connected.

A human composer remains after a manual send. Sender details remain company-scoped. Address chips can be added/edited/deleted, dragged among To/Cc/Bcc, or moved with an accessible select control; uncommitted input lives with the draft and is flushed before approval. Images/attachments can be chosen locally, renamed, captioned or removed. PNG/JPEG/WEBP/GIF images use memory-only previews; attachment selection retains file metadata only. Up to 8 MB per file and 10 items per draft; no upload or persistent storage. File reading holds send/approval until complete. History/archives own independent media/envelope snapshots. A preset image and PDF card illustrate incoming media without pretending an actual PDF was downloaded.

Email automation is the only simulated automatic adapter. WhatsApp manual messages are explicitly previews. Returning to AI while WhatsApp remains selected is held; explicitly choosing Email allows return without requiring an extra manual email. Empty human drafts are released according to meaningful content/address/media state, not an old edited flag; nonempty drafts remain held for review. Existing stopped, requested-date, verified-contact and immutable-history guards remain.

## 2026-12-03 — quoted message determines the reply channel

Latest user revision supersedes the earlier manual-channel selector: remove Reply via entirely. The composer shows a read-only Email/WhatsApp badge. Quoting a message selects its channel automatically and is the way to change reply context; Email retains expandable addressing fields. Draft rendering, approval, simulated sending, history and AI-return guards resolve the same channel from the reference before any retained default, so stale draft.channel cannot send a quoted WhatsApp reply as Email.

Parallel preflight: the small code/test/doc change is coupled and root-owned; independent reviewer checks the removed-selection flow and stale Choose Email hints read-only. No CSS, production UI, shared cloud state or real side effect changes. Validate both channel quotations, no channel selector, draft/media retention, correct sent channel, five viewports and existing composer interactions. This remains OUR DESIGN / IN_REVIEW.
