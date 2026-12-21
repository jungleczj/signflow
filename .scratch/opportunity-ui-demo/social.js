import { companyMailbox } from './mailbox.js';

// Fictional channel-marked history for the shared conversation view only.
// No channel selector, composer, account connection, sending, or scheduling.
const companyWhatsApp = '+1 (512) 555-0199';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function getSocialMessages(lead, marketKey) {
  if (lead.id !== 'a2') return [];
  return [
    { id: `${marketKey}:a2:whatsapp:incoming`, channel: 'whatsapp', direction: 'in', body: 'Hi Avery, could you share what site details you need?', at: '2026-12-02T09:40:00', fromName: lead.contact.name, address: lead.contact.phone, demo: true },
    { id: `${marketKey}:a2:whatsapp:outgoing`, channel: 'whatsapp', direction: 'out', authoredBy: 'human', body: 'We can start with the site address and storefront photos.', at: '2026-12-02T09:45:00', fromName: companyMailbox.senderName, address: lead.contact.phone, demo: true },
  ];
}

export function renderSocialMessage(c, m, open = false) {
  const incoming = m.direction === 'in';
  const company = `${companyMailbox.senderName} · ${companyWhatsApp}`;
  const contact = `${c.lead.contact.name} · ${m.address || c.lead.contact.phone || 'Number not provided'}`;
  const fields = [
    ['From', `${incoming ? contact : company} · Fictional demo`],
    ['To', `${incoming ? company : contact} · Fictional demo`],
    ['Account', `${companyMailbox.organizationName} · ${companyWhatsApp} · Demo only; not connected`],
    ['Sent', `${String(m.at || '').slice(0, 16).replace('T', ' ')}${c.zone ? ` · ${c.zone}` : ''} · Demo history`],
  ];
  return `<article class="mail-message ${incoming ? 'incoming' : 'outgoing'}"><header><strong>${esc(m.fromName || (incoming ? c.lead.contact.name : companyMailbox.senderName))}</strong><span class="message-channel">WhatsApp · Demo</span><small>${esc(String(m.at).slice(0,16).replace('T',' '))}</small></header><details class="mail-envelope" data-message-envelope="${esc(m.id)}" ${open ? 'open' : ''}><summary>WhatsApp · Details</summary><dl class="message-addresses">${fields.map(([label, value]) => `<dt>${label}</dt><dd>${esc(value)}</dd>`).join('')}</dl></details><p>${esc(m.body)}</p></article>`;
}

export function renderContactChannels(lead) {
  return `<details class="conversation-contact-details"><summary>Contact details</summary><dl class="message-addresses"><dt>Email</dt><dd>${esc(lead.contact.email || 'Not provided in this demo')}</dd>${lead.id === 'a2' ? `<dt>WhatsApp</dt><dd>${esc(lead.contact.phone || 'Not provided in this demo')}</dd>` : ''}</dl><p class="muted">Fictional demo contacts; no account connected.</p></details>`;
}
