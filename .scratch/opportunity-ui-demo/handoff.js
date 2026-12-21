import { replyChannel } from './email.js';

// Execution ownership is internal metadata. Customer-facing message content and
// the pending action's identity, schedule, and envelope are never rewritten.
export function takeOverConversation(c) {
  if (c.status === 'stopped') return { ok: false, message: 'A closed conversation cannot be taken over or reactivated.' };
  if (c.control === 'human') return { ok: true, message: 'You already control this conversation.' };
  c.control = 'human';
  c.handoffAcknowledged = true;
  c._pausedBeforeTakeover = c.status === 'paused';
  if (c._pausedBeforeTakeover) {
    c.status = c._pausedStatus || 'awaiting_reply';
    c._pausedStatus = null;
  }
  const draft = c.nextAction?.draft;
  if (draft) { draft.manual = true; draft.editing = true; draft.reviewed = false; }
  return { ok: true, message: 'You control this conversation. AI follow-ups are held while you handle it.' };
}

export function returnConversationToAI(c) {
  if (c.status === 'stopped') return { ok: false, message: 'A closed conversation cannot return to AI or reactivate.' };
  const channel=c.nextAction?.draft?replyChannel(c.nextAction.draft):c.activeChannel||'email';
  if(channel==='whatsapp')return {ok:false,message:'WhatsApp automation is not connected in this demo. Quote an email message to return email follow-ups to AI.'};
  c.activeChannel=channel;
  c.control = 'ai';
  if (c._pausedBeforeTakeover && c.status !== 'paused') {
    c._pausedStatus = c.status;
    c.status = 'paused';
  }
  c._pausedBeforeTakeover = false;
  c.handoffAcknowledged = false;
  return { ok: true, message: c.status === 'paused' ? 'Returned to AI with the previous pause preserved. Draft approval is unchanged.' : 'Returned to AI. Any draft still being edited remains held for review.' };
}
