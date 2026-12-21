# Independent UI prototype verification — 2026-12-02

OUR DESIGN / independent review preview, not a production release or stage approval.

## Browser verification

Command: `node .scratch/opportunity-ui-demo/check.mjs`

Exit status: **0**. Ten grouped checks passed. Runtime errors: **0**; console errors: **0**; unexpected external requests: **0**. The allowed external requests are visible OpenStreetMap basemap image tiles only. All business records, coverage scenarios, contact verification labels and prewritten email drafts are fictional.

Checks include filtering/empty states, saved opportunities, quality-sized markers, clusters, map/list selection, contacts, missing email, draft editing/version retention, evidence-update preview, all four coverage states, keyboard focus/Escape, reduced motion, reload reset, and rejection of write endpoints.

Viewports: **1440×900, 1280×720, 768×1024, 390×844, 360×800**. Each checked for horizontal document overflow in opportunities, contacts and the detail drawer. All returned zero overflow. Mobile map/list switching was exercised at 390 and 360 pixels.

Machine-readable result: [verification.json](./verification.json). Viewport screenshots and contact/email screenshots are in this directory. Screenshots captured during interaction flows can include transient toasts and current scroll positions; use the running preview to assess fixed navigation.

## Review regressions

Command: `node .scratch/opportunity-ui-demo/regressions.mjs`

Exit status: **0**. Six checks passed after reproducing the initial failures:

- Drawer focus is retained after rerendering draft controls.
- Mobile map works after switching to the desktop list view.
- Edited contact draft status refreshes when returning to the table.
- Contact table scrolling is contained at 768 pixels.
- Partial-coverage illustration remains anchored to geographic coordinates while panning.
- Area search preserves the selected map viewport.

The geographic-boundary test was corrected to drag within the actual visible map area; the earlier pointer coordinates fell below the viewport after the partial-coverage banner expanded.

## Isolation and visual review

- Only files within `.scratch/opportunity-ui-demo/` were authored for this request. Existing application changes in the shared checkout belong to separate work and were not staged, reverted or overwritten.
- No package dependency, production route, database, cloud resource, environment value, model call, message sending or Project creation was added.
- The local server listens on `127.0.0.1:3107`, independently of the existing application.
- The copied SignFlow mark matches the canonical source byte-for-byte (`cmp`, exit 0).
- JavaScript syntax checks and targeted whitespace checks exited 0.
- Reviewed the Vuely shell contact sheet `01-page-001.jpg` and the supplied Shovels map reference. Borrowed interaction patterns and circle/halo treatment; no third-party branding or proprietary application source was copied.
- Read-only review found interaction issues above; each was fixed and verified locally. Final acceptance of the design remains with the Product Owner.

No task-ledger entry or local commit was created: this is an unnumbered request for a disposable standalone prototype.

## Dynamic preview and outreach interactions — latest verification

OBSERVED / 已观察: the user was opening `file://…/index.html`; the earlier entry used a module script. INFERRED / 实现推断: the local-file module-loading boundary explains why the shell appeared without functioning interactions. OUR DESIGN / 我们的设计: package the demo's five existing modules with separate scopes as a classic script, and provide a fully inline `preview.html` for local-file use. No dependency, production module or service was added.

Commands on the current files:

- `node .scratch/opportunity-ui-demo/build-preview.mjs` — exit **0**. Generated `demo.bundle.js` and `preview.html` from this directory only.
- `node --check .scratch/opportunity-ui-demo/demo.bundle.js`, `node --check .scratch/opportunity-ui-demo/build-preview.mjs`, `node --check .scratch/opportunity-ui-demo/server.mjs` — exit **0**.
- Node `vm.Script` compilation and HTML inspection — exit **0**. The standalone artifact contains one classic inline script, zero module scripts, zero external scripts and zero external stylesheets.
- `node .scratch/opportunity-ui-demo/enhancements.mjs --file` — exit **0**, **10 grouped checks PASS** against the actual local-file `preview.html`; [enhancements-file.json](./enhancements-file.json).
- `node .scratch/opportunity-ui-demo/enhancements.mjs` — exit **0**, **10 grouped checks PASS** against `http://127.0.0.1:3107/`; [enhancements.json](./enhancements.json).
- `node .scratch/opportunity-ui-demo/check.mjs` — exit **0**, all **10** original grouped checks still pass after packaging.
- `node .scratch/opportunity-ui-demo/regressions.mjs` — exit **0**, all **6** regression checks still pass after packaging.

Both enhanced runs exercise recipient selection, shared first-email edits, separate follow-up edits, business-mailbox guide, week/queue navigation, date/time changes, review synchronization, pause/resume, simulated-reply stop, per-market plans, adding selected contacts to all three demo steps, refresh reset and absence of sending requests. Five viewport checks cover **1440×900, 1280×720, 768×1024, 390×844 and 360×800**. Document/dialog horizontal overflow, runtime errors, console errors and unexpected requests: **0**. Native dialogs have explicit Tab boundaries and focus returns to the remounted opener.

The preceding enhancement script failure was a test precondition: it attempted to click the hidden “Clear selection” button after market switching had already cleared the selection. The test now clears only when that action is visible; selection preservation remains separately asserted. Earlier stale UI review states, detached opener focus and missing selected-contact plan steps were also repaired and verified by the checks above.

Visual artifacts: [assistant desktop](./assistant-desktop.png), [assistant mobile](./assistant-mobile.png), [week calendar](./schedule-week-desktop.png), [mobile task editor](./schedule-task-mobile.png), [business-mailbox guide](./mailbox-guide.png). These are fictional interactive design scenarios. Product Owner acceptance remains **IN_REVIEW**; owner: Product Owner; next action: review the running prototype and decide whether the flow meets the intended outreach workflow.

## Reply-driven redesign and exports — current acceptance

The user replaced the fixed sequence with a conversation that continues according to customer replies, requested opportunity/contact exports, and specified a fixed set of main business states. This section supersedes the previous sequence behavior; earlier screenshots/checks remain historical evidence.

OUR DESIGN / 我们的设计: seven main states — **Not contacted, Waiting for reply, AI following up, Contact later, Needs you, Paused, Closed**. Reply summary and intent are separate from workflow state and next action. Interested replies and questions continue; first contact and review mode require approval; later requests wait until the requested date; commitments require a person; rejection/opt-out/bounce close the conversation. Each conversation has one current action. The week calendar shows this action only. Outgoing emails do not reset the silence cutoff, while a customer-requested later check-in starts a new waiting period when reached. Planned execution times are reflected in simulated history.

Current commands and observed outcomes:

- `node .scratch/opportunity-ui-demo/build-preview.mjs` — exit **0**; own modules packaged into the classic bundle and standalone HTML.
- `node .scratch/opportunity-ui-demo/conversation-check.mjs` — exit **0**, **12 grouped browser checks PASS**, [HTTP result](./reply-driven.json).
- `node .scratch/opportunity-ui-demo/conversation-check.mjs --file` — exit **0**, **12 grouped browser checks PASS**, [direct-file result](./reply-driven-file.json).
- `node .scratch/opportunity-ui-demo/check.mjs` — exit **0**, all **10** discovery/contact/draft checks still pass.
- `node .scratch/opportunity-ui-demo/regressions.mjs` — exit **0**, all **6** existing regressions still pass.
- Targeted Node assertions — exit **0** for planned-time history, customer intent retained after outbound response, and requested contact date rejecting an earlier reschedule. JavaScript syntax and bundle compilation also passed. The root package's Node module-type warning was left outside this isolated scope.

The new browser checks exercise a seven-outgoing/five-incoming ongoing conversation, silence reassessment, edited draft preservation after a newer reply, customer-requested date and not-before enforcement, review mode, pause/resume, manual handoff, opt-out closure, configurable inactivity, seven fixed state filters with counts, one action per contact, week navigation, action time editing, market isolation, mailbox guide and reset-on-refresh. Customer intent remains intact after a response is simulated.

Both CSV types were actually downloaded by the browser: opportunity export matched its industry-filtered list; contact export contained the two selected contacts even when one was hidden by search; clearing selection exported all twelve fixture contacts with missing email values preserved. UTF-8 BOM, linked business fields and fictional-record labels were checked. The first CSV assertion expected an unverified email row, but the current fixtures contain verified addresses and unavailable addresses only; the assertion was corrected to these observed fixture states without changing fixture data or export behavior.

Five viewports: **1440×900, 1280×720, 768×1024, 390×844, 360×800**. Both HTTP and file runs reported document/dialog horizontal overflow **0**, runtime errors **0**, console errors **0**, unexpected/write requests **0**. Keyboard modal boundaries and focus return, mobile calendar containment, and reduced motion were checked. Current visuals: [fixed-state queue](./reply-driven-queue.png), [week view](./reply-driven-week.png), [desktop conversation](./reply-driven-1440.png), [mobile conversation](./reply-driven-390.png), [closed conversation](./conversation-closed.png).

Only `.scratch/opportunity-ui-demo/` was changed for this design request. No production UI, routes, database, credentials, messaging API, paid model or project command was connected. The conversation classifier and response content are deterministic fictional scenarios; actual reply understanding and automatic sending remain outside this demo. Product Owner acceptance remains **IN_REVIEW**; owner: Product Owner; next action: inspect the interactive prototype, especially state names and next-action decisions.

## Event-driven automatic scheduling — latest clarification

The user clarified that the program must populate the schedule automatically from conversation events, without manually adding contacts to a calendar. OUR DESIGN / 我们的设计: remove the enrollment API/state and the “Track selected conversations” behavior. “View automatic schedule” now navigates only, is available even with no contacts selected, and creates no schedule entries. Viewing, selecting or reviewing a contact does not enroll it. Conversations with sent/received message activity automatically appear in the queue/calendar; `makeAction` produces the one current plan directly after email/timeout events.

Automatic rule sources are shown with each action: first-contact draft, email sent / waiting-interval rule, reply received / response rule, reply received / requested-date rule, reply received / human-review rule, and waiting-period elapsed / no-reply rule. The main “Following up” status no longer assumes AI is required. Program rules control state, timing and stop behavior; optional AI reply understanding remains represented by prewritten scenarios in this prototype. Date edits are overrides of the automatic plan.

Current browser evidence:

- `node .scratch/opportunity-ui-demo/conversation-check.mjs` — exit **0**, **13 grouped checks PASS**, including first email immediately appearing as a dated waiting action with no add step; merely selected contacts absent from the calendar; new replies and timeouts replacing the plan with their rule sources; fixed states, CSV, keyboard and five viewports.
- `node .scratch/opportunity-ui-demo/conversation-check.mjs --file` — exit **0**, **13 grouped checks PASS** for the standalone package.
- `node .scratch/opportunity-ui-demo/check.mjs` — exit **0**, **10 grouped checks PASS** for existing discovery/map/contact/draft behavior.
- Build and JavaScript syntax checks — exit **0**. Current app/assistant/scheduler/store contain no enrollment API or “Track selected” behavior.

The initial automatic-schedule browser run reached an already mounted calendar behind the native dialog before its asynchronous close handler repainted the new snapshot. The assertion now waits for the actual three event-generated rows and current status, then checks exact counts; expected behavior was not weakened. A second selector correction scoped the empty-state assertion to the calendar panel, excluding hidden content retained in the closed dialog. Final HTTP and file runs also verify that canceling every contact selection leaves schedule navigation enabled and creates no entries. The current HTTP/file result JSONs and updated queue/conversation screenshots in this directory are the evidence source.

All events remain explicit simulations. No real mailbox listener, scheduled worker, AI API or email sender has been connected. Design review remains **IN_REVIEW** with the Product Owner; next action: inspect the event → automatic plan → queue/week flow.

## Complete functionality with a simpler workflow — current candidate

The user clarified that simplicity means recognizable tasks and clear next steps, not removing features. The current candidate replaces the manual scenario workbench with a small list and a working, bounded in-browser mailbox/worker simulation. Earlier `enhancements` and `conversation-check` results are historical acceptance for the superseded interaction, not current UI acceptance.

Reference work: [eight-product comparison](../research/product-comparison.md) records Close, Front, Missive, Attio, Apollo, HubSpot, Postiz and Shovels, official links, observed/documented mechanisms, evidence limitations and deliberate adoption/rejection. [Task-flow and capability audit](../research/task-flows.md) maps each retained feature to its entry. These are usability references; the Vuely-first shell and canonical SignFlow mark remain.

Current behavior:

- Default Follow-ups has three groups and Business / Next step / When. It immediately shows scheduled fictional conversations. The global prototype label and simulated-mailbox label remain visible.
- A demo source emits a later-contact reply at 6 seconds, a no-response timeout at 11 seconds, and another customer question at 16 seconds of active demo time. A 1.5-second worker applies the deterministic rules, updates the visible plan and simulates allowed outgoing messages. No manual event/clock/Run control is required. The third event takes a conversation beyond three emails.
- Global pause freezes source and worker; individual pause retains its pending event; stopped/human-review contacts cannot be sent by the worker. The event source is bounded and no general calendar clock advances indefinitely.
- Row detail opens one conversation. Draft editing, full conversation history, previous drafts, persistent response-review mode, silence/inactivity settings, time override and mailbox guide are preserved under clear secondary controls. Calendar remains available for dated automatic work; human/finished groups stay usable as lists.
- Single-person start cannot include existing bulk selection, and viewing a person does not change CSV selection. Editing locks its draft; approval does not reset review mode. A review-mode worker accepts approved drafts and holds the next unapproved response.

Commands observed on this candidate:

- `node .scratch/opportunity-ui-demo/build-preview.mjs` and current source/bundle syntax checks — exit **0**.
- `node .scratch/opportunity-ui-demo/simple-check.mjs` — exit **0**, **14 grouped browser checks PASS**, [HTTP result](./simple.json).
- `node .scratch/opportunity-ui-demo/simple-check.mjs --file` — exit **0**, **14 grouped browser checks PASS**, [file result](./simple-file.json).
- `node .scratch/opportunity-ui-demo/check.mjs` — exit **0**, all **10** existing discovery/contact/version checks PASS.
- `node .scratch/opportunity-ui-demo/regressions.mjs` — exit **0**, all **6** existing regressions PASS after the initial simplified integration. Later changes were isolated to conversation controls, domain-mode guards and labels; those are covered by the current simple checks.

The browser observed real timer-driven changes without clicking simulation controls: an automatic response, reply-driven Jan 12 reschedule, and a blocked personal-timeout event that executes only after resume. It also exercised advanced policies, complete five-message history, preserved drafts, single/bulk isolation, CSV downloads, calendar, keyboard focus, Reduced Motion and five viewports (1440×900, 1280×720, 768×1024, 390×844, 360×800). HTTP and file runs report runtime/console/unexpected/write requests **0**, with no document/dialog horizontal overflow.

Read-only review found persistent-review, hidden bulk-selection and undated-calendar defects; each was corrected before current acceptance checks. A settings test initially toggled a disclosure inherited from a previous modal instance; opening a new conversation now resets presentation disclosures while preserving business state and drafts. New text contrast was checked at 8.02:1 for primary text and 5.03:1 for secondary text on white; the existing map/contact styles were retained.

Current visual evidence: [desktop](./simple-1440x900.png), [mobile](./simple-390x844.png), [mobile detail](./simple-detail-mobile.png), [automatic update](./simple-automatically-updated.png). The separate [phased implementation proposal](../../../docs/superpowers/plans/2026-12-02-opportunity-outreach-phased-plan.md) records real source/contact/mailbox/rules/AI dependencies. Existing production MVP restrictions and UI acceptance gates are unchanged. “No training needed” remains a Product Owner/user-observation goal; passing scripts and fewer controls alone do not prove it. Status **IN_REVIEW**.

## 2026-12-03 — Seller mailbox, email envelopes and one conversation entry

OUR DESIGN / 我们的设计. The user's latest revisions are implemented in the isolated demo: company mailbox settings belong to the Seller globally; conversations share a read-only fictional sender. Desktop Settings and mobile More open Company mailbox even in an unsupported market. Provider choice remains in memory only; no credentials or authorization are collected. The conversation no longer contains Mailbox setup.

One conversation entry and one mixed timeline are retained. Messages identify Email or WhatsApp; Contact details inside the dialog reveals the fictional address/number on demand, and each message expands its own sender/recipient/account/time. No channel tabs or channel-selection step were added. Alder Coffee House includes two earlier fictional WhatsApp messages. These demonstrate presentation only; real social identity matching, inbox synchronization, replies and social scheduling are not connected. Existing automatic simulation remains email-only.

Email editing now provides company From, editable To, Reply / Reply all, optional Cc/Bcc, subject and body. Invalid/empty addresses or message content block approval/simulation. Recipient changes cancel approval and hold automatic execution. Reply all excludes the company identity and never inherits Bcc. Sent envelopes hold frozen address snapshots, so later draft changes cannot rewrite history. Incoming messages do not disclose Bcc. Human takeover and ordinary Reply both provide explicit Send demo reply; requested-date and individual-pause/closed rules remain enforced.

Observed validation on this revision:

- `node .scratch/opportunity-ui-demo/build-preview.mjs` — exit **0**, external bundle and inline standalone file rebuilt.
- Source/bundle `node --check` — exit **0** for mailbox, email, social, conversation, assistant, app and bundle modules; assistant/conversation/bundle checked again after the final branch fix.
- `node .scratch/opportunity-ui-demo/simple-check.mjs` — exit **0**, **14** grouped checks PASS; `--file` — exit **0**, **14** PASS. Includes automatic incoming/timeout events, pauses, current plan replacement, draft retention, full history, exports, keyboard and five viewports.
- `node .scratch/opportunity-ui-demo/check.mjs` — exit **0**, **10** grouped existing discovery/map/contact/version checks PASS.
- `node .scratch/opportunity-ui-demo/mailbox-check.mjs` — exit **0**, **8** grouped checks PASS, [HTTP result](./mailbox.json). `--file` — exit **0**, **8** PASS on the final package, [standalone result](./mailbox-file.json).

The new checks cover company scope/provider retention/unsupported market/mobile entry/focus return, no per-conversation setup, on-demand Email/WhatsApp details with no channel tabs, complete email headers, Reply all, To/Cc/Bcc edits and validation, preserved drafts, frozen history, human takeover, and explicit manual reply from an existing suggested draft while the worker remains globally paused. Five viewports **1440×900, 1280×720, 768×1024, 390×844, 360×800** report no document/dialog horizontal overflow. Runtime/console/unexpected/write requests are **0**; Reduced Motion and focus boundaries were exercised.

Verification refinements: the full-history assertion now waits for the third timed email event (seven combined messages: five emails plus two WhatsApp examples); the initial old count was premature because social history makes the full-history control available sooner. Recipient mode changes correctly move unapproved drafts to Needs you, so the test now explicitly approves before expecting an automatic row. Focusing a provider does not select it; the settings test now clicks before checking preference persistence. Read-only review found that ordinary Reply reused an automatic draft without a manual-send control; this was fixed with a manual-edit flag, preserving the original action/date/stop guards, then covered by the new eighth browser check. A final scoped color correction keeps primary manual/approval buttons readable.

Visuals inspected: [unified conversation](./unified-conversation.png), [recipient editor](./email-recipients-desktop.png), [mobile recipient editor](./email-recipients-mobile.png), [company mailbox](./company-mailbox.png). The user can inspect Alder Coffee House in Follow-ups, expand Contact details, and open full conversation to see the channel examples.

No production page, route, database, real mailbox, social account, AI API or Project command was changed. The staged proposal records company ownership and future channel-adapter boundaries. Product Owner acceptance remains **IN_REVIEW**; owner: Product Owner; next action: review this standalone interaction and approve or revise the visible flow. This unnumbered scope clarification does not create a numbered-task ledger entry or a Git commit.

## 2026-12-03 — manual channel composer, quoted replies, address dragging and media

OUR DESIGN / 我们的设计. This iteration implements the user's next refinements in the same isolated prototype. A persistent composer opens below the conversation after Take over. Quote reply selects a particular message and matches Email/WhatsApp; a person can choose the channel explicitly. Email has an expandable recipient/subject section and draggable address chips, with edit/remove and keyboard/mobile Move controls. Company From stays read-only. Local image/attachment selection, names/captions and removal are available; thumbnails and file cards have positions in message history. The sticky footer keeps manual Send visible on phones.

Takeover ownership holds the worker independently of reply status; previously paused conversations can be handled manually and retain their old pause when returned to AI. New incoming messages preserve an unsent human draft. Internal authoredBy metadata renders AI or Human · Avery on Seller-side outgoing message cards; subject/body/sender/signature are not rewritten with those labels. Manual references and frozen media/address snapshots survive subsequent drafts. Actual AI models, mailbox/social providers, uploads and message sending remain disconnected.

Observed checks:

- `node .scratch/opportunity-ui-demo/build-preview.mjs` — exit **0**; final classic bundle and standalone preview rebuilt, including the local original SVG thumbnail.
- `node --check` on recipients/media/handoff/conversations/autopilot/assistant/bundle — exit **0**.
- `node .scratch/opportunity-ui-demo/editor-check.mjs` — exit **0**, **9** grouped checks PASS, [HTTP](./editor.json).
- `node .scratch/opportunity-ui-demo/editor-check.mjs --file` — exit **0**, **9** grouped checks PASS on the final standalone package, [file](./editor-file.json).
- `node .scratch/opportunity-ui-demo/simple-check.mjs` — exit **0**, **14** grouped automatic-follow-up/discovery-selection/export/responsive checks PASS after chip/header integration.
- `node .scratch/opportunity-ui-demo/mailbox-check.mjs` — exit **0**, **8** grouped company-mailbox/envelope/manual-send checks PASS after recipient assertions were updated to tokens.
- `node .scratch/opportunity-ui-demo/check.mjs` — exit **0**, **10** existing discovery/map/contact/draft-version checks PASS.

The focused checks exercise native drag-and-drop between Cc/Bcc, Move fallback, address add/edit/remove, invalid/pending/empty-To rejection, To recovery without falling back to a default, local image selection, local attachment metadata, rename/caption/removal/close-reopen retention, quoted channel matching, collapsible Email fields, immutable sent media and references, internal-only authorship, persistent composer, paused takeover/return, and five viewports **1440×900, 1280×720, 768×1024, 390×844, 360×800**. HTTP/file runs report runtime/console/unexpected/write requests **0**, document/dialog overflow **0**; focus boundaries and Reduced Motion were checked. Image reads were deliberately delayed and sending remained locked until completion.

Read-only review found and closed three issues before final focused verification: image selection could finish after a send; a WhatsApp send prevented return even after explicit Email selection; historical edited=true could trap an empty manual draft. Pending-media locks now cover UI/approval/worker, channel return uses the explicit draft route, and empty drafts restore the appropriate next action by actual content. Domain assertions also cover a new incoming message retaining the current human draft, and preserve recipient/media/history snapshots. The older selector `#responseEditor summary` was narrowed to its direct summary after adding nested Email details; expected behavior was not weakened.

Local media limits: **8 MB each, 10 items per draft**. Image content remains in browser memory; attachment selection retains metadata only and is labelled Not uploaded. No PDF content is previewed or falsely downloaded. WhatsApp is a manual in-memory preview; selecting WhatsApp does not enable automatic social outreach. Returning to Email is explicit. No live credentials, AI/network API, production UI, route, database or Project mutation was introduced.

Visuals inspected: [manual takeover](./manual-takeover-desktop.png), [phone composer](./editor-390x844.png); five editor viewport screenshots are saved alongside the JSON evidence. Repository Vuely shell/frame evidence was reread and its referenced local settings/form contact sheet inspected; shell, tokens and global navigation are retained. New media/communication behaviors are labelled OUR DESIGN, not observed Vuely capabilities. Product Owner review remains **IN_REVIEW**; next action: inspect Take over → Quote reply → channel/email-details → local file → Send demo reply. No numbered task or commit is created for these unnumbered requests.

## 2026-12-03 — reply channel follows the quotation

OUR DESIGN / 我们的设计. Latest correction removes Reply via and all manual channel selection from the composer. A read-only Email/WhatsApp badge reflects the quoted message. Quote an Email message to get expandable Email fields; quote WhatsApp to get its account/number. The current draft content/media remains. The shared replyChannel resolver gives the reference priority over any stale draft default in rendering, approval, simulated message creation and AI-return checks. The old Choose Email hint now instructs the user to quote an email, without restoring a selector.

Preflight: code, packaging, tests and design-doc changes are coupled/root-owned; an independent reviewer checks the removed-selector path read-only. No layout/style redesign, production files, account connections or side effects. Repo shell and communication evidence remains the baseline; the channel rule is OUR DESIGN. The unnumbered correction creates no ledger entry or commit.

Observed: final build/source/bundle syntax commands exit **0**; `node .scratch/opportunity-ui-demo/editor-check.mjs` exits **0**, **9 grouped checks PASS**. Browser checks explicitly assert no #manualChannel, quoted WhatsApp badge/account, quoted Email badge/expandable headers, no draft/media loss, existing drag/file/manual-control interactions, five viewports, focus and Reduced Motion. Domain assertions include a stale Email default with a WhatsApp reference and confirm the simulated outgoing channel is WhatsApp. Runtime/console/unexpected/write request counts and overflow are **0**. Current [HTTP evidence](./editor.json) and refreshed editor screenshots capture the candidate. Product Owner acceptance remains **IN_REVIEW**.

The standalone command `node .scratch/opportunity-ui-demo/editor-check.mjs --file` also exits **0**, **9 grouped checks PASS** on this final candidate: [file evidence](./editor-file.json). Independent read-only review reports no channel-contract blocker; removal of the quote preserves the already matched channel, and Reply/Reply all plus To/Cc/Bcc remain. No further production capability is implied.
