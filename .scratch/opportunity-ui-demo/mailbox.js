export const companyMailbox = Object.freeze({
  organizationName: 'Northline Signs',
  senderName: 'Avery · Northline Signs',
  address: 'sales@northlinesigns.example.com',
  demo: true,
});

// Company-level demo identity and provider preference; refresh clears the choice.
let selectedProvider = '';
const instances = new WeakMap();
const providers = [
  ['google', 'Google Workspace', 'Business Gmail · OAuth'],
  ['microsoft', 'Microsoft 365', 'Outlook / Exchange Online · OAuth'],
  ['other', 'Other business email', 'Provider API or SMTP + inbound access'],
];
const explanations = {
  google: 'Sign in on Google’s official page → choose your business account → approve sending access. Reply monitoring needs separate read access. Your Workspace administrator may need to approve the app.',
  microsoft: 'Sign in on Microsoft’s official page → choose your work account → approve access. Your tenant administrator may need to approve the app. Shared mailboxes also require permission to send as that mailbox.',
  other: 'First check whether your provider offers OAuth or a sending API. Otherwise, use its approved SMTP settings and an app-specific credential; IMAP or another supported inbound connection is also needed to monitor replies. Compatibility depends on the provider.',
};

export function createCompanyMailboxSettings() {
  const dialog = document.querySelector('#mailboxDialog');
  if (!dialog) throw new Error('Company mailbox settings require #mailboxDialog.');
  if (instances.has(dialog)) return instances.get(dialog);
  let opener = null;

  function render() {
    const focusedProvider = dialog.contains(document.activeElement) ? document.activeElement.dataset.provider : null;
    dialog.innerHTML = `<div class="dialog-header"><div><span class="section-label">Settings · Company-wide</span><h2 id="mailboxTitle">Company mailbox</h2></div><button type="button" class="icon-button" id="closeMailbox" aria-label="Close company mailbox settings">×</button></div>
      <p class="muted">This mailbox belongs to the Seller, ${companyMailbox.organizationName}. The same simulated sender is shared by all company conversations, across every contact and market.</p>
      <section class="company-mailbox-identity" aria-label="Read-only demo sender"><span class="section-label">Demo sender · Read-only</span><dl><div><dt>Seller</dt><dd>${companyMailbox.organizationName}</dd></div><div><dt>Sender name</dt><dd>${companyMailbox.senderName}</dd></div><div><dt>Company email</dt><dd>${companyMailbox.address}</dd></div><div><dt>Connection</dt><dd>Demo only · Not connected to a real mailbox</dd></div></dl></section>
      <p class="muted">Provider connection guide. Signing in to SignFlow does not authorize a mailbox. A custom company address may use Google, Microsoft, or another provider.</p>
      <div class="mailbox-provider-grid" role="group" aria-label="Preview provider authorization steps">${providers.map(([id, title, subtitle]) => `<button type="button" class="mailbox-provider ${selectedProvider === id ? 'active' : ''}" data-provider="${id}" aria-pressed="${selectedProvider === id}"><strong>${title}</strong><span>${subtitle}</span></button>`).join('')}</div>
      <div class="mailbox-note" role="status">${selectedProvider ? `Illustrative steps only · No sign-in starts here. ${explanations[selectedProvider]}` : 'Select a provider to preview its connection steps. This choice does not connect or change the demo sender.'}</div>
      <p class="muted">No real connection, authorization, or email sending occurs. No email address, password, or token is collected. Your provider selection stays in this demo’s memory until refresh.</p>`;
    if (focusedProvider) dialog.querySelector(`[data-provider="${focusedProvider}"]`)?.focus();
  }

  dialog.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || !dialog.contains(button)) return;
    if (button.id === 'closeMailbox') { dialog.close(); return; }
    if (providers.some(([id]) => id === button.dataset.provider)) {
      selectedProvider = button.dataset.provider;
      render();
    }
  });
  dialog.addEventListener('close', () => {
    const target = opener?.isConnected ? opener : document.querySelector('[data-nav="Settings"]');
    target?.focus();
    opener = null;
  });

  const settings = {
    open() {
      if (!dialog.open) opener = document.activeElement;
      render();
      if (!dialog.open) dialog.showModal();
      dialog.querySelector('#closeMailbox').focus();
    },
  };
  instances.set(dialog, settings);
  return settings;
}
