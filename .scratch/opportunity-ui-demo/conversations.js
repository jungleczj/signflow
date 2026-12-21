import { ensureEmailDraft, validateEmailDraft, messageEnvelope, replyChannel } from './email.js';
import { ensureDraftMedia, snapshotMedia, seedMessageMedia } from './media.js';

// OUR DESIGN: fictional, deterministic conversation simulator. No AI, mailbox,
// sending, timers, persistence, or production dependencies.
const stores = new Map();
const TODAY = '2026-12-02';
const DAY = 86400000;
export const replyScenarios = [
  { id: 'interested', label: 'Interested in a conversation' },
  { id: 'question', label: 'Asks a signage question' },
  { id: 'later', label: 'Get back in touch later' },
  { id: 'quote', label: 'Requests a firm quote' },
  { id: 'optout', label: 'Asks not to be contacted' },
  { id: 'rejected', label: 'Declines the conversation' },
  { id: 'bounce', label: 'Email address bounces' },
  { id: 'out_of_office', label: 'Out of office' },
];
const replySummaries = {
  interested: 'Interested in discussing the storefront; asks for a next step.',
  question: 'Asks about site information and sign permission checks.',
  later: 'Requests another conversation on January 12, 2027.',
  quote: 'Requests a firm price and an opening-date commitment; needs human review.',
  optout: 'Requests removal from outreach and no further contact.',
  rejected: 'Declines further conversation.',
  bounce: 'Delivery failed; the fictional address cannot accept email.',
  out_of_office: 'Away for about two weeks; defer the next check-in.',
};
const iso = date => date.toISOString().slice(0, 10);
const dateValue = value => Date.parse(`${value}T12:00:00Z`);
const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && Number.isFinite(dateValue(value)) && iso(new Date(dateValue(value))) === value;
const plusDays = (value, days) => iso(new Date(dateValue(value) + days * DAY));
const elapsed = (start, end) => Math.round((dateValue(end) - dateValue(start)) / DAY);
function workDays(value, days) {
  let result = value;
  for (let count = 0; count < days;) {
    result = plusDays(result, 1);
    if (![0, 6].includes(new Date(dateValue(result)).getUTCDay())) count++;
  }
  return result;
}
const workDate = value => [0, 6].includes(new Date(dateValue(value)).getUTCDay()) ? workDays(value, 1) : value;
const outcome = (ok, message) => ({ ok, message });
const nextId = (c, kind) => `${c.marketKey}:${c.id}:${kind}:${++c._serial}`;
const stamp = c => `${c.clockDate}T${c.clockTime || '10:00'}:00`;
function event(c, text) { c.events.push({ id: nextId(c, 'event'), text, at: stamp(c) }); }
function message(c, direction, body, draft = null) {
  const channel=replyChannel(draft);
  const item = { id: nextId(c, 'message'), direction, channel, body, at: stamp(c), envelope:channel==='email'?messageEnvelope(c, direction, draft):null, authoredBy:direction==='in'?'customer':draft?.manual||c.control==='human'?'human':'ai', media:snapshotMedia(draft||{media:seedMessageMedia(c,direction)}), replyTo:draft?.replyToMessage?Object.freeze({...draft.replyToMessage}):null };
  if(channel==='whatsapp'){item.address=c.lead.contact.phone;item.fromName='Avery · Northline Signs';}
  c.messages.push(item);
  if (direction === 'in') { c._lastInboundDate = c.clockDate; c._silenceAnchorDate = c.clockDate; }
  else { c._firstOutboundDate ||= c.clockDate; c._silenceAnchorDate ||= c.clockDate; c._lastOutboundDate = c.clockDate; }
  return item;
}
function archive(c, why) {
  const action = c.nextAction;
  if (action?.draft) c.archivedDrafts.push({ id: nextId(c, 'archive'), actionId: action.id, label: action.label, reason: why, at: stamp(c), basisMessageId: action.basisMessageId, draft: { ...action.draft, recipientInputs:{...action.draft.recipientInputs}, recipientEditing:action.draft.recipientEditing?{...action.draft.recipientEditing}:null, replyToMessage:action.draft.replyToMessage?{...action.draft.replyToMessage}:null, media:snapshotMedia(action.draft) } });
}
function draft(subject, body) { return { subject, body, edited: false, reviewed: false }; }
function makeAction(c, kind, label, reason, body = null, date = c.clockDate, basisMessageId = null) {
  ensureEmailDraft(c, body);
  if(body){ensureDraftMedia(body);if(c.control==='human'){body.manual=true;body.editing=true;}}
  const source = {
    initial: 'First-contact draft',
    reassess: 'Email sent · waiting-interval rule',
    reply: 'Reply received · response rule',
    wake_up: 'Reply received · requested-date rule',
    handoff: 'Reply received · human-review rule',
    check_in: 'Waiting period elapsed · no-reply rule',
    manual_reply: 'Human reply · draft review',
  }[kind];
  c.nextAction = { id: nextId(c, 'action'), kind, label, date, time: date === c.clockDate ? (c.clockTime || '10:00') : '10:00', reason, source, draft: body, basisMessageId };
  c.reason = reason;
  return c.nextAction;
}
function stop(c, reason, intent) {
  archive(c, reason);
  c.status = 'stopped'; c.reason = reason; c.intent = intent; c.nextAction = null;
  event(c, reason);
}
function initialFor(lead) {
  return draft(`${lead.business} — storefront signage planning`, `Hi ${lead.contact.name.split(' ')[0]},\n\nI’m Avery with Northline Signs, the fictional sign shop in this demo. If signage is part of your storefront plans, would a short conversation about timing and site requirements be useful?\n\nBest,\nAvery · fictional demo`);
}
function ensureDraft(value, lead) {
  const current = value && typeof value.subject === 'string' && typeof value.body === 'string' ? value : initialFor(lead);
  if (typeof current.edited !== 'boolean') current.edited = false;
  if (typeof current.reviewed !== 'boolean') current.reviewed = false;
  return current;
}

export function getConversation({ marketKey = 'austin', lead, initialDraft } = {}) {
  if (!lead?.id || !lead.contact) throw new TypeError('A fictional lead with id and contact is required.');
  if (!stores.has(marketKey)) stores.set(marketKey, new Map());
  const market = stores.get(marketKey);
  if (market.has(lead.id)) {
    const existing = market.get(lead.id);
    existing.lead = lead;
    if (initialDraft && existing.nextAction?.kind === 'initial') existing.nextAction.draft = ensureDraft(initialDraft, lead);
    return existing;
  }
  const c = {
    id: lead.id, lead, marketKey, status: 'not_started', mode: 'autopilot',
    intent: 'No customer reply yet', reason: 'Review the fictional first-contact email before simulating it.', replySummary: '',
    zone: marketKey === 'seattle' || marketKey === 'sf' ? 'America/Los_Angeles' : marketKey === 'miami' ? 'America/New_York' : 'America/Chicago',
    clockDate: TODAY, clockTime: '10:00', messages: [], events: [], archivedDrafts: [],
    policy: { silenceGapDays: 5, inactivityDays: 30 }, nextAction: null,
    _serial: 0, _firstOutboundDate: null, _lastInboundDate: null, _lastOutboundDate: null, _silenceAnchorDate: null, _pausedStatus: null,
  };
  makeAction(c, 'initial', 'Review first-contact email', c.reason, ensureDraft(initialDraft, lead));
  market.set(lead.id, c);
  return c;
}

export function listConversations(marketKey = 'austin') { return [...(stores.get(marketKey)?.values() || [])]; }

export function simulateReply(c, scenarioId) {
  if (!replyScenarios.some(item => item.id === scenarioId)) return outcome(false, 'Choose a supported fictional reply scenario.');
  if (c.status === 'stopped') return outcome(false, 'This conversation has stopped and cannot be reactivated.');
  const wasPaused = c.status === 'paused';
  const humanDraft=c.control==='human'&&c.nextAction?.draft?.manual?c.nextAction.draft:null;
  const humanNotBefore=c.nextAction?.notBeforeDate;
  if (!c.messages.length) {
    const previous = c.nextAction?.draft || initialFor(c.lead);
    message(c, 'out', previous.body, previous);
    event(c, 'Simulated a prior first email to establish reply context. No email was sent.');
  }
  archive(c, 'Superseded by a newer simulated customer reply.');
  const incoming = {
    interested: 'Thanks for reaching out. We are interested in discussing the storefront. What would be a useful next step?',
    question: 'Could you explain what site information you would need and how sign permissions are checked?',
    later: 'We are not ready yet. Please get back in touch on January 12, 2027.',
    quote: 'Please send a firm price and confirm that you can meet our opening date.',
    optout: 'Please remove me from your outreach and do not contact me again.',
    rejected: 'Thanks, but we are not interested in continuing this conversation.',
    bounce: 'Demo delivery notice: this fictional email address could not accept the message.',
    out_of_office: 'I am away from the office. Please check in again after I return in about two weeks.',
  };
  const reply = message(c, 'in', incoming[scenarioId]);
  c.intent = replyScenarios.find(item => item.id === scenarioId).label;
  c.replySummary = replySummaries[scenarioId];
  event(c, `Received simulated reply: ${c.intent}. The previous next action was superseded.`);
  // The prior draft has already been archived, including any manual edits.
  c.nextAction = null;
  if (['optout', 'rejected', 'bounce'].includes(scenarioId)) {
    stop(c, scenarioId === 'optout' ? 'Customer requested no further contact. The demo conversation is permanently stopped.' : scenarioId === 'bounce' ? 'Delivery failed. The demo conversation is stopped; no further outreach is planned.' : 'Customer declined. The demo conversation is stopped.', c.intent);
    return outcome(true, c.reason);
  }
  const first = c.lead.contact.name.split(' ')[0];
  const subject = `Re: ${c.lead.business} — storefront signage planning`;
  if (scenarioId === 'quote') {
    c.status = 'needs_human';
    makeAction(c, 'handoff', 'Human review required', 'A firm price or opening-date commitment requires a person to verify scope, measurements, approvals, and capacity.', null, null, reply.id);
  } else if (scenarioId === 'later' || scenarioId === 'out_of_office') {
    c.status = 'snoozed';
    const date = scenarioId === 'later' ? (c.clockDate < '2027-01-12' ? '2027-01-12' : workDays(c.clockDate, 1)) : workDays(c.clockDate, 10);
    const reason = scenarioId === 'later' ? 'Respect the customer’s requested later contact date.' : 'Wait until after the illustrative absence before checking in.';
    makeAction(c, 'wake_up', 'Check in after requested pause', reason, draft(subject, `Hi ${first},\n\nYou asked us to get back in touch later, so this is a fictional check-in about the storefront plans for ${c.lead.business}. Is this a useful time to discuss your requirements, or would another time suit you better?\n\nBest,\nAvery · Northline Signs · fictional demo`), date, reply.id);
    c.nextAction.notBeforeDate = date;
  } else {
    c.status = 'active';
    const reason = scenarioId === 'interested' ? 'The customer is interested. Continue the conversation and ask for a convenient next step.' : 'Answer the customer’s question without assuming site facts or making approval guarantees.';
    const body = scenarioId === 'interested'
      ? `Hi ${first},\n\nThanks for your interest. A useful next step would be a short conversation about the storefront, your goals, and the timing you have in mind. Are there a couple of times that would suit you? We would confirm the site details before discussing any scope or estimate.\n\nBest,\nAvery · Northline Signs · fictional demo`
      : `Hi ${first},\n\nWe would start with the site address, storefront photos, any available measurements, your artwork, and the proposed sign type. Applicable permissions depend on the site and local requirements, so those would need to be checked before confirming a scope. We cannot assume an approval or quote from the information in this demo.\n\nIs there a particular part of the storefront you would like us to discuss?\n\nBest,\nAvery · Northline Signs · fictional demo`;
    makeAction(c, 'reply', 'Continue the conversation', reason, draft(subject, body), workDate(c.clockDate), reply.id);
  }
  if(humanDraft){
    const notBefore=[humanNotBefore,c.nextAction?.notBeforeDate].filter(Boolean).sort().at(-1);
    makeAction(c,'manual_reply','Review your reply','New customer message received. Your unsent reply is preserved.',humanDraft,notBefore||c.clockDate,reply.id);
    if(notBefore)c.nextAction.notBeforeDate=notBefore;
  }
  if (wasPaused) { c._pausedStatus = c.status; c.status = 'paused'; event(c, 'New reply was assessed, but the plan remains paused.'); }
  return outcome(true, c.reason);
}

export function runNextAction(c, expectedActionId) {
  const action = c.nextAction;
  if (!action || action.id !== expectedActionId) return outcome(false, 'This action is stale. Review the current next action.');
  if (c.status === 'stopped' || c.status === 'paused') return outcome(false, 'A stopped or paused plan cannot simulate outreach.');
  if (action.kind === 'handoff') return outcome(false, 'Human review is required; the demo cannot make a price or delivery commitment.');
  if (action.kind === 'reassess') return outcome(false, 'Advance the demo clock to reassess silence. This action does not send an email.');
  if (!c.lead.contact?.verified || !c.lead.contact.email) return outcome(false, 'A verified fictional email is required before simulating outreach.');
  if (!action.draft) return outcome(false, 'There is no email draft for this action.');
  const channel=replyChannel(action.draft);
  if(!['email','whatsapp'].includes(channel))return outcome(false,'Choose a supported demo channel.');
  if(channel==='whatsapp'&&(!action.draft.manual||c.control!=='human'||!c.lead.contact.phone))return outcome(false,'WhatsApp is a manual layout preview and requires the fictional contact number.');
  const envelope = channel==='email'?validateEmailDraft(c, action.draft):{ok:Boolean(action.draft.body?.trim()),message:'Write a message before sending the demo.'};
  if (!envelope.ok) return outcome(false, envelope.message);
  if (action.draft.recipientEdited && !action.draft.reviewed) return outcome(false, 'Approve the changed recipients before simulating this email.');
  if ((action.kind === 'initial' || c.mode === 'review') && !action.draft.reviewed) return outcome(false, 'Review the current draft before simulating this email.');
  if (action.notBeforeDate && c.clockDate < action.notBeforeDate) return outcome(false, `Respect the customer’s requested date: ${action.notBeforeDate}.`);
  if (action.date && action.date > c.clockDate) return outcome(false, `This action is planned for ${action.date}. Advance the demo clock before simulating it.`);
  if (action.time && action.time > c.clockTime) c.clockTime = action.time;
  archive(c, 'Simulated outgoing email; preserved for conversation history.');
  const outgoing = message(c, 'out', action.draft.body, action.draft);
  c.activeChannel=channel;
  if (action.kind === 'wake_up') c._silenceAnchorDate = c.clockDate;
  c.status = 'awaiting_reply';
  makeAction(c, 'reassess', 'Reassess if no reply', `Wait ${c.policy.silenceGapDays} business days before considering a check-in.`, null, workDays(c.clockDate, c.policy.silenceGapDays), outgoing.id);
  event(c, `Simulated outgoing email: ${action.label}. No email was sent.`);
  return outcome(true, 'Demo email simulated. Waiting for a customer reply; nothing was sent.');
}

export function advanceSilence(c, days = 7) {
  if (!Number.isInteger(days) || days < 0 || days > 3650) return outcome(false, 'Advance the demo clock by a whole number of days between 0 and 3650.');
  if (c.status === 'stopped' || c.status === 'paused') return outcome(false, 'The clock cannot advance a stopped or paused plan.');
  c.clockDate = plusDays(c.clockDate, days);
  if (days > 0) c.clockTime = '10:00';
  event(c, `Advanced the virtual demo clock by ${days} calendar days to ${c.clockDate}.`);
  if (!c._firstOutboundDate) return outcome(true, 'The first-contact draft still needs review and simulation.');
  if (c.status === 'needs_human') return outcome(true, 'This conversation still requires human review. No outreach was generated.');
  if (c.nextAction?.kind === 'wake_up') return outcome(true, c.clockDate < c.nextAction.date ? `Waiting until the requested date, ${c.nextAction.date}.` : 'The requested pause has ended. Review or simulate the current check-in.');
  const anchor = c._silenceAnchorDate || c._lastInboundDate || c._firstOutboundDate;
  if (elapsed(anchor, c.clockDate) > c.policy.inactivityDays) {
    stop(c, `Stopped after more than ${c.policy.inactivityDays} calendar days without a customer reply. Outgoing emails do not reset this limit.`, c.intent);
    return outcome(true, c.reason);
  }
  if (c.nextAction?.draft) return outcome(true, 'The current draft is still pending. No additional action was created.');
  if (c.nextAction?.date && c.clockDate < c.nextAction.date) return outcome(true, `Still waiting. The next silence assessment is ${c.nextAction.date}.`);
  const first = c.lead.contact.name.split(' ')[0];
  const reason = `No reply after the ${c.policy.silenceGapDays}-business-day interval. A brief check-in is appropriate within the inactivity limit.`;
  c.status = 'active';
  makeAction(c, 'check_in', 'Check in after silence', reason, draft(`Re: ${c.lead.business} — storefront signage planning`, `Hi ${first},\n\nA brief fictional check-in about the storefront plans for ${c.lead.business}. If signage is still on your planning list, would a short conversation be useful? If now is not a good time, you can let us know when to follow up or ask us to stop.\n\nBest,\nAvery · Northline Signs · fictional demo`), workDate(c.clockDate), c.messages.at(-1)?.id || null);
  event(c, 'Reassessed silence and created one new check-in draft. No email was sent.');
  return outcome(true, 'A single check-in draft is ready to inspect. No email was sent.');
}

export function createManualReply(c) {
  if (['paused', 'stopped'].includes(c.status)) return outcome(false, 'Resume an active conversation before replying. Closed conversations cannot be contacted.');
  if (c.nextAction?.draft) {
    c.nextAction.draft.editing = true;
    c.nextAction.draft.reviewed = false;
    c.nextAction.draft.manual = true;
    return outcome(true, 'The current email is ready to edit.');
  }
  archive(c, 'A person is preparing a reply.');
  const body = draft(`Re: ${c.lead.business} — storefront signage planning`, '');
  body.editing = true;
  makeAction(c, 'manual_reply', 'Review your reply', 'A person is preparing this email. It will not send until approved.', body, c.clockDate, c.messages.at(-1)?.id);
  return outcome(true, 'Write your reply and check the recipients.');
}

export function releaseEmptyManualReply(c) {
  const d=c.nextAction?.draft;
  if(!d?.manual||d.body.trim()||d.recipientEdited||d.media?.length||d.pendingMediaCount||c.status==='needs_human')return;
  const last=c.messages.at(-1);if(!last)return;
  if(last.direction==='out')makeAction(c,'reassess','Reassess if no reply',`Wait ${c.policy.silenceGapDays} business days before considering a check-in.`,null,workDays(c._lastOutboundDate||c.clockDate,c.policy.silenceGapDays),last.id);
  else {
    const notBefore=c.nextAction.notBeforeDate;
    makeAction(c,'reply','Continue the conversation','AI may prepare the next email after human control is returned.',draft(`Re: ${c.lead.business} — storefront signage planning`,`Hi ${c.lead.contact.name.split(' ')[0]},\n\nThanks for your message. Could you share the site details and the timing you have in mind so we can discuss a useful next step?\n\nBest,\nAvery · Northline Signs · fictional demo`),notBefore||c.clockDate,last.id);
    if(notBefore)c.nextAction.notBeforeDate=notBefore;
  }
}

export function pauseConversation(c) {
  if (c.status === 'stopped') return outcome(false, 'A stopped conversation cannot be paused or reactivated.');
  if (c.status === 'paused') return outcome(false, 'This conversation is already paused.');
  c._pausedStatus = c.status; c.status = 'paused';
  event(c, 'Paused the demo conversation; its current action and draft were retained.');
  return outcome(true, 'Demo plan paused. Its pending action is preserved.');
}

export function resumeConversation(c) {
  if (c.status !== 'paused') return outcome(false, 'Only a paused conversation can resume. Stopped conversations cannot reactivate.');
  c.status = c._pausedStatus || 'not_started'; c._pausedStatus = null;
  event(c, 'Resumed the paused demo conversation. Nothing is scheduled to send.');
  return outcome(true, 'Demo plan resumed with its previous pending action.');
}

export function setConversationMode(c, mode) {
  if (!['autopilot', 'review'].includes(mode)) return outcome(false, 'Choose autopilot or review mode.');
  if (c.status === 'stopped') return outcome(false, 'A stopped conversation cannot reactivate.');
  c.mode = mode; event(c, `Changed demo mode to ${mode}. First contact always requires review.`);
  return outcome(true, `Demo ${mode} mode selected. No email is scheduled to send.`);
}

export function rescheduleAction(c, date, time) {
  if (c.status === 'stopped' || !c.nextAction?.date) return outcome(false, 'There is no dated active action to reschedule.');
  if (!validDate(date) || date < c.clockDate || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time || '')) return outcome(false, 'Use a valid date on or after the demo clock and a valid local time.');
  if (date === c.clockDate && time < c.clockTime) return outcome(false, 'Choose a time at or after the current demo clock.');
  if (c.nextAction.notBeforeDate && date < c.nextAction.notBeforeDate) return outcome(false, `The customer asked for contact no earlier than ${c.nextAction.notBeforeDate}. Choose that date or later.`);
  c.nextAction.date = date; c.nextAction.time = time;
  event(c, `Changed the current demo action to ${date} at ${time} (${c.zone}).`);
  return outcome(true, 'Demo action time saved. Nothing is scheduled to send.');
}

export function setConversationPolicy(c, { silenceGapDays, inactivityDays } = {}) {
  const gap = silenceGapDays ?? c.policy.silenceGapDays;
  const inactive = inactivityDays ?? c.policy.inactivityDays;
  if (![gap, inactive].every(value => Number.isInteger(value) && value >= 1 && value <= 3650)) return outcome(false, 'Silence interval and inactivity duration must be whole days from 1 to 3650.');
  if (c.status === 'stopped') return outcome(false, 'A stopped conversation cannot reactivate.');
  c.policy = { silenceGapDays: gap, inactivityDays: inactive };
  if (c.nextAction?.kind === 'reassess' && c._lastOutboundDate) c.nextAction.date = workDays(c._lastOutboundDate, gap);
  event(c, `Demo policy: reassess after ${gap} business days; stop after more than ${inactive} calendar days without a customer reply.`);
  return outcome(true, 'Demo silence policy updated; the pending email draft was preserved.');
}
