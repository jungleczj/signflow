# Reply-driven follow-up prototype — 2026-12-02

OUR DESIGN / 我们的设计. Disposable prototype in this directory only. User explicitly requested replacing the fixed three-email plan with AI follow-up based on customer replies, plus exports for opportunities and contacts. No real AI, mailbox, sending, database, Project or production change.

## Contract

Primary path: select a contact → simulate a first sent email or an incoming reply → the program automatically creates the next schedule entry → inspect the conversation and plan → simulate the next event. There is no manual enrollment or add-to-calendar step. Browsing, checking a contact or approving a draft does not itself schedule outreach. Each sent/reply/timeout event determines the one current action; newer inbound events supersede stale actions and preserve edited old drafts in history. There is no fixed total message count. A no-reply inactivity policy is distinct from an active conversation's length.

The seven fixed main states are **Not contacted / Waiting for reply / Following up / Contact later / Needs you / Paused / Closed**. Reply summary, customer intent, action, origin event and reason are displayed separately; sending a response must not overwrite customer intent. The old review/ready badges belong to individual draft approval, not this main status list. Timing and eligibility are deterministic program rules; AI is optional for interpreting replies and writing a response.

The assistant replaces three numbered steps with conversation history, a reply-scenario selector, and a single next-action inspector. Modes are `autopilot` (demo) and `review`. First contact still requires explicit review. Positive replies and ordinary questions continue; later requests reschedule; price/contract decisions hand off; opt-out/rejection/bounce stop. Pausing retains the pending action. A stop caused by opt-out cannot be resumed. Every exchange and execution is simulated and labeled as such.

The follow-up page is a monitor for automatic scheduling with Conversations/Queue and Week views, current state, action, origin, reason and time. Week view shows only dated current actions, not invented future email sequences. Undated waiting/handoff/stopped conversations remain in the queue. Date editing is a manual override of an automatically planned action and cannot advance a customer-requested not-before date. Planned local times are preserved in the simulated history. Silence interval and inactivity duration are user controls. The virtual clock advances only through an explicit demo action; actual mailbox and background jobs remain outside the prototype.

Exports: UTF-8 BOM CSV, current filtered opportunities; current filtered contacts or selected contacts if present. Use reserved fixture contact data only, preserve linked business fields and a fictional-data column. No network or persistence. Filename indicates demo, market and export type.

## Considered approaches

- Longer fixed sequences: rejected because customer replies cannot determine the next step.
- Open-ended conversation with an action chosen after each event: selected for this prototype; it shows the intended ongoing AI behavior while keeping dates and stop rules understandable.
- A general visual workflow builder: deferred because configuration machinery would obscure the storefront outreach flow being reviewed.

## Parallel ownership and merge gate

- Fixture agent: `conversations.js` only, deterministic state transitions and prewritten scenario responses.
- Style agent: `demo.css` only, appended styles for the agreed conversation DOM.
- Export agent: `exports.js` only, CSV/download helper.
- Main agent: assistant/schedule UI, app/index integration, packaging, browser checks and evidence.

No shared database, paid calls, dependencies or cloud effects. Main integration follows the store interface; CSS and CSV are independent. Acceptance: no fixed-step UI; five-plus conversation turns continue; newer replies cancel stale actions; review mode, handoff, stop, pause, silence and date changes behave as labeled; both CSV variants and selection scope download correctly; existing discovery/map/draft flows still work; five viewports, keyboard/reduced motion, no document overflow or console errors; HTTP and direct-file package both interactive. Product Owner design acceptance remains IN_REVIEW.
