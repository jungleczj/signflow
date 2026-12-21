import { companyMailbox } from './mailbox.js';

// OUR DESIGN: in-memory demo email envelopes, never an email transport.
const addresses = value => [...new Map(String(value || '').split(/[,;]/).map(s => s.trim()).filter(Boolean).map(s => [s.toLowerCase(), s])).values()];
const own = address => address.toLowerCase() === companyMailbox.address.toLowerCase();
export const replyChannel = draft => draft?.replyToMessage?.channel || draft?.channel || 'email';

export function replyRecipients(c, mode = 'reply') {
  const incoming = c.messages.filter(m => m.direction === 'in').at(-1)?.envelope;
  const to = incoming?.replyTo || incoming?.from.address || c.lead.contact.email;
  const cc = mode === 'reply_all' && incoming
    ? addresses([...incoming.to, ...incoming.cc].filter(a => !own(a) && a.toLowerCase() !== to.toLowerCase()).join(', ')).join(', ')
    : '';
  return { to, cc, bcc: '', replyMode: mode };
}

export function ensureEmailDraft(c, draft) {
  if (draft && typeof draft.to !== 'string') Object.assign(draft, replyRecipients(c));
  return draft;
}

export function validateEmailDraft(c, draft) {
  ensureEmailDraft(c, draft);
  if(draft?.pendingMediaCount)return {ok:false,message:'Wait for the selected image to finish preparing.'};
  const to = addresses(draft?.to), cc = addresses(draft?.cc), bcc = addresses(draft?.bcc);
  if (!to.length) return { ok: false, message: 'Add at least one To address.' };
  if ([...to, ...cc, ...bcc].some(a => !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(a))) return { ok: false, message: 'Use email addresses separated by commas. Check To, Cc and Bcc.' };
  if ([...to, ...cc, ...bcc].some(own)) return { ok: false, message: 'The company sender cannot also be a recipient.' };
  if (!draft?.subject?.trim() || !draft?.body?.trim()) return { ok: false, message: 'Add a subject and a message before approving.' };
  return { ok: true, message: '', to, cc, bcc };
}

export function messageEnvelope(c, direction, draft) {
  const outgoing = direction === 'out';
  ensureEmailDraft(c, draft);
  const envelope = outgoing
    ? { from: { name: companyMailbox.senderName, address: companyMailbox.address }, to: addresses(draft?.to || c.lead.contact.email), cc: addresses(draft?.cc), bcc: addresses(draft?.bcc) }
    : { from: { name: c.lead.contact.name, address: c.lead.contact.email }, to: [companyMailbox.address], cc: [...(c.lead.demoReplyCc || [])], bcc: [] };
  envelope.subject = draft?.subject || `Re: ${c.lead.business} — storefront signage planning`;
  // Sent history owns a snapshot; later draft edits never rewrite recipients.
  return Object.freeze({ ...envelope, from: Object.freeze(envelope.from), to: Object.freeze(envelope.to), cc: Object.freeze(envelope.cc), bcc: Object.freeze(envelope.bcc) });
}
