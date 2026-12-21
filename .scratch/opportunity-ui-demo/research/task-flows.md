# Ease of use without removing capability

2026-12-02, OUR DESIGN. User clarified that “simple” means self-explanatory operation with complete functionality, not fewer capabilities. The following is the current prototype's capability/entry audit, not a claim of production readiness or unmoderated user-study success.

## How mature-product mechanisms inform this flow

Apollo documents selecting records before its action bar, Attio keeps record previews in the current list context, Front keeps frequent work in focused sections and expands secondary context, and Missive shows the planned send inside the conversation and can cancel it upon a reply. These mechanisms are documented in [the source comparison](./product-comparison.md). We borrow their contextual presentation; we do not infer that all their automations work like this prototype.

## First-time and repeat-use paths

- Discover: choose a covered market → inspect a storefront/evidence → open its contact. Map/list, filters and exports remain available.
- Start outreach: select one or more contacts → review/edit the personal email → Start follow-up demo. The label is an action, not an internal AI concept. The program creates the next plan.
- Ongoing follow-up: see Business / Next step / When; use Automatic / Needs you / Finished to distinguish system work from human intervention. Seven underlying states still exist.
- Handle a customer: open the row → read the conversation → approve an edited response or take the human handoff. The next planned action stays in view.
- Adjust exceptions: Details → Change time or Follow-up settings. Those entries preserve time override, response-review mode, no-reply interval and inactivity cutoff. Customer not-before dates and contact stops remain enforced.

## Capability audit

| Capability | Entry in the simplified UI | Verification |
| --- | --- | --- |
| Covered/partial/delayed/uncovered markets | Market selector + coverage | Existing check.mjs |
| Opportunity map/list, quality dots, clustering, filtering, saved results | Discover | Existing check.mjs + regressions.mjs |
| Contacts, role, verified/missing addresses and opportunity linkage | Contacts and contact detail | Existing check.mjs |
| Bulk personalized first outreach | Contact selection → Start follow-up → recipient/email review | simple-check.mjs |
| Editable subject/body and first-email versions/evidence updates | Outreach draft; individual contact/email drawer | simple-check.mjs + check.mjs |
| Entire conversation history | Conversation; Show full conversation appears when needed | Explicit control retained |
| Preserved/superseded drafts | Details → Previous drafts | Explicit disclosure retained |
| Automatic vs review-before-sending | Details → Follow-up settings | Domain mode still gates worker |
| Silence interval and inactivity cutoff | Details → Follow-up settings | Same deterministic policy functions |
| Automatic next action, reply-driven replan, no-response follow-up | Automatic list/calendar | Timed mailbox/worker browser verification |
| Human handoff, pause/resume, opt-out/closed | Needs you; row pause; Finished | simple-check.mjs |
| Manual time override | Details → Change time | Customer not-before constraint still enforced |
| Calendar | Calendar icon on Follow-ups | simple-check.mjs |
| Business mailbox connection guide | Details → Mailbox setup | No real OAuth/credentials collected |
| Opportunity/contact CSV export | Relevant list's Export action, selection-aware | simple-check.mjs |

Scenario selectors, manual clock advancement and Run-next-step were developer simulation controls, not customer business capabilities. Automatic mailbox events now demonstrate the same branches without those controls. The simulator's other scenario/state functions remain for domain verification. No data source, AI API, sending account or background production service is connected.

Acceptance requires visible next steps and preserved capability; “no training needed” still requires Product Owner/user observation and is not asserted solely from fewer controls or passing browser checks. Status IN_REVIEW.
